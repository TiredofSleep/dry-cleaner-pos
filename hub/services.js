/* @portal @hub @customer — the customer's tracking page, and texts coming in (src/services/01-tracking.js) */
'use strict';
function kit(env) {
  var TW = env.TW, PUBLIC_URL = env.PUBLIC_URL, DATADIR = env.DATADIR, send = env.send, crypto = env.crypto, http = env.http, https = env.https, fs = env.fs, path = env.path, process = env.process || { env: {} }, __trackHits = env.trackHits || {}, GEO_CACHE = new Map(), GEO_LAST = 0;
/* @sms @hub */
function twSigOk(req, u, body){
  if (!TW.token) return false;
  const sig = String(req.headers['x-twilio-signature'] || '');
  if (!sig) return false;
  let joined = '';
  try { const q = new URLSearchParams(body); joined = Array.from(new Set(Array.from(q.keys()))).sort().map(k => k + q.get(k)).join(''); } catch (e) {}
  const bases = Array.from(new Set([PUBLIC_URL, SHOP.CUSTOMER_URL].filter(Boolean)));
  return bases.some(function(b){
    const expect = crypto.createHmac('sha1', TW.token).update(b + u + joined).digest('base64');
    try { return sig.length === expect.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect)); } catch (e) { return false; }
  });
}
/* @sms */
function twYesish(bodyText){
  const t = String(bodyText || '').toLowerCase().replace(/[^a-zá-ú ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return false;
  if (/^yes\b/.test(t) || /^yessir\b/.test(t)) return true;
  return ['y','yep','yeah','yea','yup','si','sí','sure','absolutely','definitely','of course','will do','we will','i will','sure will'].indexOf(t) >= 0;
}
/* @sms @hub */
function smsForwardCopy(body){
  const target = String(process.env.DCPOS_SMS_FORWARD_URL || '').trim();
  if (!target || !TW.token) return;
  try {
    const m = target.match(/^https?:\/\/([^\/]+)(\/.*)?$/); if (!m) return;
    let joined = '';
    try { const q = new URLSearchParams(body); joined = Array.from(new Set(Array.from(q.keys()))).sort().map(k => k + q.get(k)).join(''); } catch (e) {}
    const sig = crypto.createHmac('sha1', TW.token).update(target + joined).digest('base64');
    const _local = /^127\.0\.0\.1:(\d+)$/.exec(m[1]);
    const rq = (_local ? http : https).request({ host: _local ? '127.0.0.1' : m[1], port: _local ? Number(_local[1]) : undefined, path: m[2] || '/', method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body), 'X-Twilio-Signature': sig } }, resp => { resp.resume();
      if (resp.statusCode >= 300) console.log('  📬 SMS copy: forward target answered HTTP ' + resp.statusCode + ' (our copy is already in; only the old system missed it)'); });
    rq.on('error', e => console.log('  📬 SMS copy: forward failed — ' + e.message + ' (our copy is already in; only the old system missed it)'));
    rq.setTimeout(10000, function(){ rq.destroy(); });
    rq.write(body); rq.end();
  } catch (e) {}
}
/* @sms @hub @error */
function twSigRefuse(res, u){
  console.log('📵🔏 REFUSED a Twilio webhook POST to ' + u + ' — bad or missing X-Twilio-Signature. If this is REAL Twilio traffic, the webhook URL in the Twilio console does not match a host this hub answers on (fix the console URL to ' + PUBLIC_URL + u + ' — there is no switch that turns this check off).');
  send(res, 403, { ok:false, error:'signature' });
}
/* @sms @customer */
function last10(s){ return String(s||'').replace(/\D/g,'').slice(-10); }
/* @portal @hub */
function trackRateOk(req){ var ip=String(req.headers['x-forwarded-for']||(req.socket&&req.socket.remoteAddress)||'?').split(',')[0].trim(); var now=Date.now(); var w=__trackHits[ip]; if(!w||now-w.t>60000){ __trackHits[ip]={t:now,n:1}; return true; } w.n++; return w.n<=20; }
/* @portal @hub */
function botPost(req, res, what){
  var ua = String((req.headers && req.headers['user-agent']) || '');
  var body = req.__botBody || null;
  var why = '';
  if (/bot\b|crawl|spider|slurp|headless|preview|facebookexternalhit|compatible; *Google/i.test(ua)) why = 'crawler user-agent';
  if (why) {
    console.log('  🤖 ' + what + ' submission dropped (' + why + ') · ' + ua.slice(0, 80));
    try { fs.appendFileSync(path.join(DATADIR, 'bot-drops.jsonl'), JSON.stringify({ ts: Date.now(), what: what, why: why, ua: ua.slice(0, 200),
      ip: String((req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?')).split(',')[0].trim() }) + '\n'); } catch (e) {}
    send(res, 200, { ok: true });
    return true;
  }
  return false;
}
/* @portal @hub */
function botBody(req, res, what, p){
  var why = '';
  if (String((p && p.company) || '').trim()) why = 'bait field filled';
  else { var d = String((p && p.phone) || '').replace(/\D/g, ''); if (/^\d{3}555 ?01\d\d$/.test(d) || /555 ?01\d\d$/.test(d)) why = 'reserved 555-01xx phone'; }
  if (!why) return false;
  console.log('  🤖 ' + what + ' submission dropped (' + why + ')');
  try { fs.appendFileSync(path.join(DATADIR, 'bot-drops.jsonl'), JSON.stringify({ ts: Date.now(), what: what, why: why,
    ua: String((req.headers && req.headers['user-agent']) || '').slice(0, 200), name: String((p && p.name) || '').slice(0, 60) }) + '\n'); } catch (e) {}
  send(res, 200, { ok: true });
  return true;
}
/* @portal @order */
function trackStatusLabel(s, atPlant, going){ if(s==='Received'||s==='Detailed') return 'Received - in line'; if(s==='In Process') return 'In process'; if(s==='Assembled') return atPlant?'Cleaned - heading to '+(going||STORES.name(STORES.routeCounter)):'Cleaned - being bagged'; if(s==='Ready'||s==='Racked') return 'Ready for pickup'; if(s==='PickedUp') return 'Picked up'; if(s==='Split') return 'Being bagged'; return s; }
/* @portal @order @customer — the tracker's answer */
function trackAnswer(q, __db){
    var qv = function(k){ return q && typeof q.get === 'function' ? q.get(k) : (q ? q[k] : ''); };
    var raw = { db: __db }; var db = raw ? raw.db : null;
    var w = trackWho(db ? db.customers : [], qv('phone'), qv('name'));
    if (w.ask) { return ({ ok:true, found:false, ask:'first', orders:[] }); }
    var c = w.who[0] || null;
    if (!c) { return ({ ok:true, found:false, orders:[] }); }
    var pN={}, pI={}; (db.prices||[]).forEach(function(p){ pN[p.id]=p.name; pI[p.id]=p; });
    var sN={}, sT={}; ((((db.settings||{}).stores))||[]).forEach(function(s){ sN[s.id]=s.name; sT[s.id]=s.tax||0; });
    var cutoff = Date.now() - 60*86400000;
    var orders = (db.orders||[]).filter(function(o){ if(o.customerId!==c.id) return false; if(o.status==='Void'||o.status==='Split') return false; if(o.status==='PickedUp') return (o.pickedAt||0)>=cutoff; return true; })
      .sort(function(a,b){ return (b.createdAt||0)-(a.createdAt||0); })
      .map(function(o){
        var sub=0; (o.lines||[]).forEach(function(l){ sub+=(l.price||0); (l.upcharges||[]).forEach(function(z){ sub+=(z.amt||z.amount||0); }); });
        var up=0,tu=0; (o.orderUpcharges||[]).forEach(function(z){ var a=(z.basis==='percent')?sub*((z.amt||0)/100):(z.amt||0); up+=a; if(z.taxable!==false) tu+=a; });
        var rate=typeof o.taxRate==='number'?o.taxRate:(sT[o.storeId]||0); var total=(o.cents&&!o.comp)?o.cents.total/100:Math.round((sub+up+(sub+tu)*rate)*100)/100;
        return { number:o.number, statusLabel:trackStatusLabel(o.status,o.asmAtPlant,STORES.familyName(o.storeId)), store:sN[o.storeId]||'', droppedOff:o.createdAt||null, promise:o.promise||'', total:total,
          items:(o.lines||[]).map(function(l){ var st=l.stains||[]; return { item:prefsM.typedName(l,pI[l.priceId])||pN[l.priceId]||'Item', desc:[l.color,l.pattern].filter(Boolean).join(' '), price:(l.price||0), noted:st.length>0, notRemoved:st.some(function(s){ return !!(s&&s.notRemoved); }) }; }) };
      });
    return ({ ok:true, found:true, name:trackGreet(c), orders:orders });
}
/* @route @hub */
function geocodeSearch(q){
  const key = q.toLowerCase();
  const hit = GEO_CACHE.get(key);
  if (hit && (Date.now() - hit.at) < 10 * 60 * 1000) return Promise.resolve(hit.results);
  const wait = Math.max(0, 1100 - (Date.now() - GEO_LAST));
  return new Promise(r => setTimeout(r, wait)).then(() => new Promise(resolve => {
    GEO_LAST = Date.now();
    const host = process.env.DCPOS_GEO_HOST || 'nominatim.openstreetmap.org';
    const lib = /^(127\.|localhost|::1)/.test(host) ? http : https;
    const hp = host.split(':');
    const opts = { method:'GET', host:hp[0], port:(hp[1]?Number(hp[1]):undefined),
      path:'/search?format=jsonv2&addressdetails=1&countrycodes=us&limit=5&q=' + encodeURIComponent(q),
      headers: { 'User-Agent':SHOP.NAME.replace(/[^A-Za-z0-9]/g,'')+'-POS/1.0 (https://'+SHOP.SITE+')', 'Accept-Language':'en', 'Accept':'application/json' } };
    const rq = lib.request(opts, resp => { let buf=''; resp.on('data', d => buf += d); resp.on('end', () => {
      let arr = []; try { arr = JSON.parse(buf); } catch (e) {}
      const results = (Array.isArray(arr) ? arr : []).map(function(p){ const a = p.address || {};
        const street = [a.house_number, a.road].filter(Boolean).join(' ');
        const city = a.city || a.town || a.village || a.hamlet || a.county || '';
        const zip = a.postcode || '';
        const label = [street, city, [a.state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        return { label: label, zip: zip };
      }).filter(function(r){ return r.label && /\d/.test(r.label); });
      GEO_CACHE.set(key, { at: Date.now(), results: results });
      if (GEO_CACHE.size > 500) { const k = GEO_CACHE.keys().next().value; GEO_CACHE.delete(k); }
      resolve(results);
    }); });
    rq.on('error', () => resolve([])); rq.setTimeout(6000, () => { rq.destroy(); resolve([]); }); rq.end();
  }));
}
/* @portal @money @report */
function booksAnswer(db){
        const months = {};
        if (db) {
          for (const pm of (db.payments||[])) {
            if (!(pm.amount > 0) || /^account$/i.test(pm.method||'')) continue;
            const t = +pm.date || Date.parse(pm.date) || 0; if (!t) continue;
            const ym = new Date(t).getFullYear() + '-' + String(new Date(t).getMonth()+1).padStart(2,'0');
            (months[ym] = months[ym] || { collected:0, payments:0, pieces:0 }).collected += pm.amount; months[ym].payments++;
          }
          for (const o of (db.orders||[])) {
            if (o.status !== 'PickedUp' || !o.pickedAt) continue;
            const ym = new Date(o.pickedAt).getFullYear() + '-' + String(new Date(o.pickedAt).getMonth()+1).padStart(2,'0');
            (months[ym] = months[ym] || { collected:0, payments:0, pieces:0 }).pieces += ((o.lines||[]).length || +o.pieceCount || 0);
          }
          for (const ym in months) months[ym].collected = Math.round(months[ym].collected*100)/100;
        }
        let acct = null; try { acct = JSON.parse(fs.readFileSync(path.join(DATADIR, 'books', 'monthly.json'), 'utf8')); } catch(e){}
        return { ok:true, pos: months, accounting: acct, updated: Date.now() };
}
  return { twSigOk: twSigOk, twYesish: twYesish, smsForwardCopy: smsForwardCopy, twSigRefuse: twSigRefuse, last10: last10, trackRateOk: trackRateOk, botPost: botPost, botBody: botBody, trackStatusLabel: trackStatusLabel, trackAnswer: trackAnswer, booksAnswer: booksAnswer, geocodeSearch: geocodeSearch };
}
const TWDS = require('../core/textwords');
const SHOP = require('../core/shop');
const STORES = require('../core/stores');
const nodeCrypto = require('crypto'), nodeHttp = require('http'), nodeHttps = require('https'), nodeFs = require('fs'), nodePath = require('path'), nodeOs = require('os');
const stationM = require('../core/station'), syncM = require('../sync/sync');
const prefsM = require('../core/prefs');
/* @hub @storage — the hub's own station's small journal on disk */
function fileStore(dir) {
  nodeFs.mkdirSync(dir, { recursive: true });
  const jf = nodePath.join(dir, 'journal.jsonl'), af = nodePath.join(dir, 'access.json'), ef = nodePath.join(dir, 'effects.json');
  const readJ = function (f, d) { try { return JSON.parse(nodeFs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  return {
    load: function () { if (!nodeFs.existsSync(jf)) return []; return nodeFs.readFileSync(jf, 'utf8').split('\n').filter(Boolean).map(function (l) { try { return JSON.parse(l); } catch (e) { return { torn: l.slice(0, 40) }; } }); },
    append: function (row) { nodeFs.appendFileSync(jf, JSON.stringify(row) + '\n'); },
    loadAccess: function () { return readJ(af, null); }, saveAccess: function (a) { nodeFs.writeFileSync(af, JSON.stringify(a), { mode: 0o600 }); },
    loadEffects: function () { return readJ(ef, []); }, saveEffects: function (r) { nodeFs.writeFileSync(ef, JSON.stringify(r)); }
  };
}
const TRACK_MIN_LETTERS = 2;
/* @portal @customer — a name as the tracker compares it */
function trackNorm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[‘’ʼ'`.]/g, '').replace(/[\s,\-‐-―_\/]+/g, ' ').trim(); }
/* @portal @customer — a business's first whole word, a leading "the" skipped */
function trackBizWord(biz) { const w = biz.split(' '); return w[0] === 'the' && w.length > 1 ? w[1] : w[0]; }
/* @portal @customer @permission — whether a typed name */
function trackNameFits(c, typed) {
  const first = trackNorm(c.first), last = trackNorm(c.last), L = last.length + 1;
  if (last && typed === last) return true;
  if (last && first && typed.length > L) {
    const fw = first.split(' '), firstOk = function (s) { return s === first || (s.indexOf(' ') < 0 && fw.indexOf(s) >= 0); };
    if (typed.slice(-L) === ' ' + last && firstOk(typed.slice(0, -L))) return true;
    if (typed.slice(0, L) === last + ' ' && firstOk(typed.slice(L))) return true;
  }
  if (c.isBusiness) { const biz = trackNorm(c.business); if (biz && (typed === biz || typed === biz.replace(/^the /, '') || typed === trackBizWord(biz))) return true; }
  return false;
}
/* @portal @customer @permission */
function trackWho(customers, phone, name) {
  const p10 = String(phone == null ? '' : phone).replace(/\D/g, '').slice(-10), typed = trackNorm(String(name == null ? '' : name).slice(0, 120));
  if (p10.length < 7 || typed.replace(/ /g, '').length < TRACK_MIN_LETTERS) return { who: [] };
  const hits = (customers || []).filter(function (c) { const cp = String((c && c.phone) || '').replace(/\D/g, ''); return !!cp && cp.slice(-10) === p10 && trackNameFits(c, typed); });
  return hits.length > 1 ? { who: [], ask: true } : { who: hits };
}
/* @portal @customer — the name the tracker greets with */
function trackGreet(c) { const b = String((c && c.business) || '').trim(); return (c && c.isBusiness && b) ? b : String((c && c.first) || '').trim(); }
const TRACK_PHONE_MISSES = 5, TRACK_IP_ALERT = 10, TRACK_IP_MAX = 20, TRACK_HOUR = 3600000, TRACK_KEEP = 20000;
/* @portal @customer @audit @watchdog — the tracker's guards for one hub */
function trackGuardFor(o) {
  const nowFn = (o && o.now) || Date.now, notify = (o && o.notify) || function () {};
  const misses = new Map(), byIp = new Map(); let prunedAt = 0;
  const live = function (t, at) { return t - at < TRACK_HOUR; }, digits = function (p) { return String(p == null ? '' : p).replace(/\D/g, '').slice(-10); };
  /* @portal @storage — every entry past its hour dropped, at most once a minute */
  function prune(t) {
    if (t - prunedAt < 60000) return; prunedAt = t;
    misses.forEach(function (list, p) { const kept = list.filter(function (at) { return live(t, at); }); if (kept.length) misses.set(p, kept); else misses.delete(p); });
    byIp.forEach(function (w, ip) { w.phones.forEach(function (at, p) { if (!live(t, at)) w.phones.delete(p); }); if (!w.phones.size && !live(t, w.alerted)) byIp.delete(ip); });
  }
  /* @portal @storage — a map held to TRACK_KEEP entries, the oldest going first */
  function cap(m) { while (m.size > TRACK_KEEP) m.delete(m.keys().next().value); }
  /* @portal @customer @audit — one lookup's guards */
  function check(ipRaw, phone) {
    const t = nowFn(), p10 = digits(phone); prune(t);
    if (p10.length < 7) return 'ok';
    const ip = String(ipRaw == null ? '' : ipRaw).replace(/[^0-9a-fA-F:.]/g, '').slice(0, 45) || '?';
    let w = byIp.get(ip); if (!w) { w = { phones: new Map(), alerted: -Infinity }; byIp.set(ip, w); cap(byIp); }
    let fresh = 0; w.phones.forEach(function (at) { if (live(t, at)) fresh++; });
    const tried = w.phones.has(p10) && live(t, w.phones.get(p10));
    if (!tried && fresh >= TRACK_IP_MAX) return 'address';
    w.phones.delete(p10); w.phones.set(p10, t); if (!tried) fresh++;
    if (fresh >= TRACK_IP_ALERT && !live(t, w.alerted)) {
      w.alerted = t;
      try { notify({ key: 'tracker-phones', kind: 'tracker', note: 'One internet address (' + ip + ') looked up ' + fresh + ' different phone numbers on the order-tracking page within an hour — someone may be guessing at customers\' numbers. Nothing is shown without a phone number AND that customer\'s whole last name; each number gets ' + TRACK_PHONE_MISSES + ' wrong names an hour, and after ' + TRACK_IP_MAX + ' numbers this address is told "not found" for any new one. Nothing to do unless it keeps coming back — then tell whoever looks after the hub.' }); } catch (e) {}
    }
    const list = misses.get(p10); let n = 0; if (list) list.forEach(function (at) { if (live(t, at)) n++; });
    return n >= TRACK_PHONE_MISSES ? 'phone' : 'ok';
  }
  /* @portal @customer — a lookup of this phone found nothing */
  function miss(phone) { const p10 = digits(phone); if (p10.length < 7) return; const list = misses.get(p10) || []; list.push(nowFn()); misses.delete(p10); misses.set(p10, list); cap(misses); }
  return { check: check, miss: miss, size: function () { return { phones: misses.size, addresses: byIp.size }; } };
}
/* @portal @fold — the tracking page's data */
function trackDb(events) {
  const ordersM = require('../aggregates/orders'), custM = require('../aggregates/customers'), moneyM = require('../aggregates/money'), pbM = require('../aggregates/pricebook');
  return trackFrom(moneyM.fold(events), pbM.fold(events), custM.fold(events).customers, ordersM.fold(events));
}
/* @portal @fold — the tracking page's data from the folds themselves */
function trackFrom(money, book, customers, of) {
  const routeM = require('../core/route'), textsM = require('../core/texts');
  return { customers: customers.filter(function (c) { return !c.retired; }).map(function (c) { return textsM.v1CustFull(c); }),
    orders: of.working.map(function (o) { const x = routeM.v1Order(o, money);     x.pickedAt = o.pickedAt || null; if (o.status === 'assembled' && String(o.store) !== String(STORES.plantId)) x.asmAtPlant = true; x.lines.forEach(function (l, i) { l.brand = ((o.lines || [])[i] || {}).brand || ''; }); return x; }),
    prices: (book.items || []).map(function (i) { const p = { id: i.itemId, name: i.name }; if (i.askPrice) p.askPrice = true; return p; }),
    settings: { stores: Object.keys(book.stores || {}).map(function (k) { return { id: Number(book.stores[k].storeId), name: book.stores[k].name, tax: book.stores[k].taxRate }; }) } };
}
/* @portal @money @fold — the open-books numbers' data */
function booksDb(events) {
  const ordersM = require('../aggregates/orders'), moneyM = require('../aggregates/money'), tillM = require('../aggregates/till');
  return booksFrom(moneyM.fold(events), ordersM.fold(events), tillM.fold(events));
}
/* @portal @money @fold — the open-books numbers' data from the folds themselves */
function booksFrom(money, of, tillF) {
  const repM = require('../core/reports');
  const os = of.orders.map(function (o) { return repM.v1OrderR(o, money); }), oById = Object.create(null); os.forEach(function (o) { oById[o.id] = o; });
  const byId = function (a, b) { const x = String(a && a.id), y = String(b && b.id); return x < y ? -1 : (x > y ? 1 : 0); };
  const live = new Set(of.working.map(function (o) { return o.id; }));
  return { payments: repM.v1Payments(tillF, money, oById).sort(byId), orders: os.filter(function (o) { return live.has(o.id); }).sort(byId) };
}
const READY_SWEEP_FROM = Date.parse('2026-09-21T05:00:00Z'), ASM_HOLD_CAP_MS = 60 * 60000;
/* @route @sms */
function routeConfirmBodyV1(dateISO, book) {
  var p = String(dateISO || '').split('-'); var mo = +p[1] || 0, d = +p[2] || 0, y = p[0] || '';
  var M = ['', 'Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  var suf = (d % 100 >= 11 && d % 100 <= 13) ? 'th' : (d % 10 === 1 ? 'st' : d % 10 === 2 ? 'nd' : d % 10 === 3 ? 'rd' : 'th');
  const w = TWDS.own(book, 'yes'), on = (M[mo] || '') + ' ' + d + suf + ', ' + y; if (w) return TWDS.fill(w, { date: on });
  return 'We have confirmed your pickup request for ' + on + '.';
}
const JOURNAL_ASIDE = 4 * 1024 * 1024;
/* @hub @fold — every fact at once, for a reader of a hub WITHOUT the read model only */
function readFacts(hub) { return typeof hub.facts === 'function' ? hub.facts() : hub.master; }
/* @hub @fact */
function readingsNow(hub) { return hub.readings || readFacts(hub); }
/* @hub @fold @proof — freeze what the automatic work shares between its jobs */
function deepFreezeSvc(x) { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.keys(x).forEach(function (k) { deepFreezeSvc(x[k]); }); } return x; }
/* @hub @sms @route @archive @storage */
function automationFor(hub, record, sendText, o) {
  o = o || {};
  /* @hub @error */
  const fault = function (where, e) { if (typeof o.onFault !== 'function') return; try { o.onFault(where, e); } catch (_) {} };
  const on = !!o.on, nowMs = o.now || Date.now;
  const need = function (m) { return require('../' + m); };
  /* @hub @switch @bag */
  const shopNow = function () { if (on) return true; try { return !!(o.dataDir && require('fs').existsSync(require('path').join(o.dataDir, 'SWITCHED'))); } catch (e) { return false; } };
  const textsOn = function () { return typeof o.textsOn !== 'function' || !!o.textsOn(); };
  /* @hub @storage */
  function heldByHub(e) { return !!(e && e.id && hub.get([e.id]).length); }
  /* @hub @storage */
  function storeProblem() { if (hub.persistError && hub.retrySave) hub.retrySave(); return hub.storeUnreadable || hub.readError ? 'the hub store cannot be read' : hub.persistError ? 'the hub store refuses writes (' + String(hub.persistError).slice(0, 120) + ')' : null; }
  const yesMemo = Object.create(null), triedMemo = Object.create(null);
  let lateClaim = null;
  /* @hub @fold — the six folds the automatic work reads, over the hub's shared facts */
  function foldsFresh() { const ev = hub.view ? null : readFacts(hub); return { customers: aggFold('customers', ev).customers, orders: aggFold('orders', ev).orders, money: aggFold('money', ev), book: aggFold('pricebook', ev), texts: aggFold('texts', ev), inbox: aggFold('inbox', ev) }; }
  const aggMemo = Object.create(null);
  /* @hub @fold — one aggregate's fold of the hub's shared facts, worked out again only when that aggregate's newest position moved */
  function aggFold(agg, ev) { if (hub.view) return hub.view(agg);
    const k = hub.aggHead ? hub.aggHead(agg) : null, m = aggMemo[agg]; if (k != null && m && m.k === k) return m.v; const v = need('aggregates/' + agg).fold(ev || readFacts(hub)); if (o.freezeFolds) deepFreezeSvc(v); aggMemo[agg] = k != null ? { k: k, v: v } : null; return v; }
/* @sms @hub @route — reminders, follow-ups, and closing the drawer by itself (src/services/02-reminders.js) */
  /* @hub @fold — those folds once per new fact */
  let foldsMemo = null;
  /* @hub @fold — the folds the automatic work reads, worked out again only when a new fact arrived */
  function folds() { const h = hub.head; if (h != null && foldsMemo && foldsMemo.head === h) return foldsMemo.F; const F = foldsFresh(); if (o.freezeFolds) deepFreezeSvc(F); foldsMemo = h != null ? { head: h, F: F } : null; return F; }
  /* @hub @fold — the price book alone */
  let bookMemo = null;
  /* @hub @fold @price — the price book alone, folded again only when the book moved */
  function bookNow() { if (hub.view) return hub.view('pricebook');
    const k = hub.aggHead ? hub.aggHead('pricebook') : hub.head; if (k != null && bookMemo && bookMemo.k === k) return bookMemo.book; const book = need('aggregates/pricebook').fold(readFacts(hub)); bookMemo = k != null ? { k: k, book: book } : null; return book; }
  /* @sms @log — sends one decided text through the hub's sender and records how it went on the customer's text log */
  function textOut(kind, custId, d, orderIds) {
    if (!d.sent) { record('text.logged', custId, { custId: custId, kind: kind, status: 'not-sent', orderIds: (orderIds || []).slice(0, 50), reason: String(d.reason || '').slice(0, 300) }); return Promise.resolve('not-sent'); }
    if (d.toAll && d.toAll.length > 1) {
      return d.toAll.reduce(function (pr, n, i) { return pr.then(function (acc) { return textOut(kind, custId, Object.assign({}, d, { to: n, toAll: null }), orderIds).then(function (st) { return i === 0 ? st : acc; }); }); }, Promise.resolve(null)); }
    return sendText(d.to, d.body, kind, custId, (orderIds || []).slice(0, 50)).then(function (r) {
      const st = r.combined ? 'held' : r.queued ? 'queued' : r.ok ? 'sent' : r.blocked ? 'blocked-' + r.blocked : (r.off ? 'off' : 'failed'), p = { custId: custId, kind: kind, status: st, to: d.to, body: d.body, orderIds: (orderIds || []).slice(0, 50) };
      if (!r.ok) p.reason = String(r.refused || r.error || 'no answer').slice(0, 300); if (r.sid) p.sid = String(r.sid).slice(0, 64);
      if ((r.combined || r.queued) && r.error) p.reason = String(r.error).slice(0, 300);     if ((r.combined || r.queued) && r.heldId) p.heldId = String(r.heldId).slice(0, 40);
      record('text.logged', custId, p); followUp(r, d, kind, custId); return st;
    });
  }
  /* @sms @customer */
  function followUp(r, d, kind, custId) { try { need('core/textfollow').kitFor({ customers: function () { return aggFold('customers').customers; }, texts: function () { return aggFold('texts'); }, inbox: function () { return aggFold('inbox'); },
    record: record, toast: function (m) { console.log('  📲 ' + m); },
    setTimeout: function (f, ms) { const t = setTimeout(f, ms); if (t && t.unref) t.unref(); return t; } }).followUp(r, d, kind, custId); }     catch (e) { console.log('  📲 the follow-up of a text stopped: ' + e.message); fault('the follow-up of a text (a landline or STOP turning texting off)', e); } }
  const pad = function (n) { return String(n).padStart(2, '0'); };
  /* @sms @route @log — the Tuesday route reminder */
  async function reminder(now) {
    const t = new Date(now); if (t.getDay() !== 2 || t.getHours() < 18 || t.getHours() >= 22) return 'not the window';
    const F = folds(); if (!(F.book.sms && F.book.sms.enabled) || !textsOn()) return 'texting is off';
    const rk = need('core/route').kitFor(F.book, F.orders, F.customers, F.money, []), wed = rk.routeWeds(1)[0];
    const pb = need('aggregates/pricebook'), shut = pb.closedDay(F.book, now) || pb.closedDay(F.book, Date.parse(wed + 'T12:00:00')); if (shut) return 'closed for ' + shut + ' — no route reminder'; const rs = STORES.routeStoreId != null && F.book.stores ? F.book.stores[String(STORES.routeStoreId)] : null; if (rs && rs.retired) return rs.name + ' is closed — no route reminder';    
    const late = lateClaim === wed;
    if (F.book.routeRemindFor === wed && !late) return 'already claimed';
    if (F.book.routeRemindFor !== wed) { const claim = record('pricebook.settings.set', 'settings', { routeRemindFor: wed });
      if (!heldByHub(claim)) { lateClaim = wed; return 'the claim did not land (the hub store refused it) — nothing sent'; } }
    lateClaim = null;
    const remindedAt = function (id) { const c = F.customers.filter(function (x) { return x.id === id; })[0]; return (c && c.routeRemindAt) || 0; };
    const run = need('core/texts').routeReminderRunLogged(F.book, F.customers, remindedAt, wed), list = run.list;
    const end = o.work ? o.work.begin('route', '', true) : function () {};
    try { for (let i = 0; i < list.length; i++) { const s = list[i]; record('customer.edited', s.custId, { custId: s.custId, set: { routeRemindAt: now } }); await textOut('routeremind', s.custId, { sent: true, to: s.to, body: s.body }, []); } } finally { end(); }
    routeRunLog(run.log);
    return list.length;
  }
  /* @route @log */
  function routeRunLog(l) { if (l && l.type) record('audit.logged', 'route', { job: 'route', type: String(l.type).slice(0, 60), detail: String(l.detail || '').slice(0, 600) }); }
  /* @route @sms @log */
  function routeYesLog(rk, custId, body, day) { const c = rk.custById[custId] || {}; return { type: 'Route reminder reply → pickup added', detail: (rk.custListLabel(c) + ' replied "' + String(body).slice(0, 40) + '" → on the manifest for ' + day).slice(0, 300) }; }
  /* @sms @route @fold — a YES check skips when nothing arrived since one that found nothing AND no route customer's 42-hour window has closed since */
  let yesIdleAt = null, yesIdleUntil = 0;
  /* @sms @route — the route YES check, skipped when nothing arrived since an empty one and no reply window has closed since */
  async function yesCheck(now) { const h = hub.head; if (h != null && h === yesIdleAt && now < yesIdleUntil) return 0; const n = await yesCheckFresh(now); if (!n && h != null && hub.head === h) { yesIdleAt = h; yesIdleUntil = yesWindowCloses(now); } return n; }
  /* @sms @route — when the next route customer's 42-hour YES window closes */
  function yesWindowCloses(now) { let t = Infinity; folds().customers.forEach(function (c) { if (c.retired || !String(c.route || '').trim()) return; const end = (+c.routeRemindAt || 0) + 42 * 3600000; if (end > now && end < t) t = end; }); return t; }
  /* @sms @route @customer @log */
  async function yesCheckFresh(now) {
    const F = folds(), mk = need('core/messages').kit({}); let tk0 = null, rk0 = null;
    const tkOf = function () { return tk0 || (tk0 = need('core/texts').kitFor(F.book, [], F.customers, null)); };
    const rkOf = function () { return rk0 || (rk0 = need('core/route').kitFor(F.book, F.orders, F.customers, F.money, [])); };
    const live = F.customers.filter(function (c) { return !c.retired && String(c.route || '').trim() && (now - (+c.routeRemindAt || 0)) < 42 * 3600000; });
    if (!live.length) return 0;
    const nums = function (c) { return (c.phones || []).map(function (p) { return String(p.number || '').replace(/\D/g, '').slice(-10); }).filter(function (n) { return n.length === 10; }); };
    let added = 0;
    for (const m of F.inbox.open('message')) {
      if (!m || !m.from || !m.body || m.internal) continue;
      const from = String(m.from).replace(/\D/g, '').slice(-10);
      let cands = live.filter(function (c) { return nums(c).indexOf(from) >= 0 && (+m.ts || 0) > (+c.routeRemindAt || 0); });
      if (cands.length > 1) { const tk = tkOf(), ppl = cands.filter(function (x) { return !tk.custIsBiz(tk.custById[x.id]); }); if (ppl.length === 1) cands = ppl; }
      if (cands.length !== 1) continue;
      const c = cands[0]; if ((+m.ts || 0) <= (+c.routeYesAt || 0)) continue;
      if (yesMemo[m.id || (from + '|' + m.ts)]) continue;
      if (!mk.routeYesPositive(m.body)) continue;
      const rk = rkOf(), day = rk.defaultRouteDay();
      record('customer.edited', c.id, { custId: c.id, set: { needsPickup: true, pickupDate: day, routeYesAt: +m.ts || now }, log: routeYesLog(rk, c.id, m.body, day) }); added++;
      yesMemo[m.id || (from + '|' + m.ts)] = 1;
      await textOut('routeconfirm', c.id, need('core/texts').notifyText('routeconfirm', routeConfirmBodyV1(day, F.book), c.id, F.book, F.orders, F.customers, F.money), []);
    }
    return added;
  }
  /* @sms @rack — the ready-text backstop, 8 AM to 7 PM */
  async function backstop(now) {
    const t = new Date(now); if (t.getHours() < 8 || t.getHours() >= 19) return 'not shop hours';
    const F = folds(), texts = need('core/texts'), tried = Object.create(null), done = Object.create(null); let n = 0;
    F.texts.list.forEach(function (x) { if (x.kind === 'ready') (x.orderIds || []).forEach(function (id) { tried[id] = 1; }); });
    (F.texts.held || []).forEach(function (h) { if (h.kind === 'ready') (h.orderIds || []).forEach(function (id) { tried[id] = 1; }); });
    Object.keys(triedMemo).forEach(function (id) { tried[id] = 1; });
    const tk = texts.kitFor(F.book, F.orders, F.customers, F.money);
    for (const o of F.orders) {
      if (o.voided || o.status !== 'ready' || tried[o.id] || F.texts.told[o.id]) continue;
      if (texts.altNoReadyText(o)) { triedMemo[o.id] = 1; continue; }
      if (!((o.readyAt || 0) >= READY_SWEEP_FROM) || now - (o.readyAt || 0) < 15 * 60000) continue;
      const vo = tk.v1Order(o); if (done[o.custId] || tk.orderIsRoute(vo) || tk.readyHold(vo)) continue;
      if (o.readyTextHeldAt && now - o.readyTextHeldAt < ASM_HOLD_CAP_MS) continue;
      done[o.custId] = 1;
      const d = texts.readyText(o, F.book, F.orders, F.customers, F.money); if (d.held) continue;
      const told = F.orders.filter(function (x) { return x.custId === o.custId && x.status === 'ready' && !x.voided; }).map(function (x) { return x.id; });
      told.concat([o.id]).forEach(function (id) { triedMemo[id] = 1; });
      await textOut('ready', o.custId, d, told); n++;
      if (!d.sent && d.reason === texts.NO_TEXTABLE) { const cr = texts.callRequest(o, F.customers, F.orders, aggFold('inbox'), nowMs()); if (cr) record('inbox.message', cr.id, cr); }
    }
    return n;
  }
  const WAIT_MAX_MS = 12 * 3600000, waitMemo = Object.create(null);
  /* @sms @hub @rack */
  async function waitingTexts(now) {
    if (typeof o.retryText !== 'function') return 'no sender';
    const tv = aggFold('texts'), list = (tv && tv.waiting) || []; if (!list.length) return 0;
    let F = null, n = 0; const Fnow = function () { return F || (F = folds()); }, texts = need('core/texts');
    for (const w of list) {
      if (!w || waitMemo[w.id]) continue; waitMemo[w.id] = 1;
      const key = w.custId || ('ph' + String(w.to || '').replace(/[^0-9]/g, '').slice(-10));
      let to = w.to, body = w.body, ids = (w.orderIds || []).slice(0, 50);
      const put = function (status, reason, x) { const p = { kind: w.kind, status: status, to: to, body: body, orderIds: ids, retryOf: w.id }; if (w.custId) p.custId = w.custId; if (x && x.again) p.again = true;
        if (reason) p.reason = String(reason).slice(0, 300); if (x && x.sid) p.sid = String(x.sid).slice(0, 64); if (x && x.heldId) p.heldId = String(x.heldId).slice(0, 40); record('text.logged', key, p); };
      const mins = Math.max(0, Math.round((now - (+w.at || now)) / 60000)), tooOld = 'Not sent: it waited ' + Math.round(mins / 60) + ' hours for this tablet\'s internet, too long. Text them if it still matters.';
      const answer = function (r) {
        r = r || {};
        const said = r.again ? 'Its first try had reached the hub after all — not sent again.' : 'Sent by the hub once this tablet was back online (it waited ' + mins + ' min).';
        const took = r.again ? 'Its first try had reached the hub after all — not sent again.' : 'Taken by the hub once this tablet was back online (it waited ' + mins + ' min) — not sent yet.';
        if (r.pin) put('failed', 'Not sent: ' + String(r.refused || 'a PIN is needed') + ' Send it again from a tablet.');
        else if (r.combined) put('held', String(r.error || 'Held to combine their ready texts.') + ' ' + took, r);
        else if (r.queued) put('queued', String(r.error || 'Held for quiet hours.') + ' ' + took, r);
        else if (r.ok) put('sent', said, r);
        else if (r.blocked) put('blocked-' + r.blocked, r.error || r.refused || '', r);
        else if (r.off) put('off', r.refused || 'texting is switched off on the hub');
        else put('failed', 'Not sent: ' + String(r.refused || r.error || 'no answer'));
      };
      let k0 = null;
      if (typeof o.retryKept === 'function') { try { k0 = await o.retryKept({ wait: w.wait, station: w.station, to: w.to, hubAt: w.hubAt }); } catch (e) { delete waitMemo[w.id]; fault('a waiting text (its first try\'s answer)', e); continue; } }
      if (k0) { answer(k0); n++; continue; }
      const tr = typeof o.stationTrust === 'function' ? o.stationTrust(w.station, w.hubAt) : null;
      if (tr && (tr.rescueAt || tr.revokedSince || !tr.live)) {
        put('failed', tr.rescueAt ? 'Not sent: it reached the hub while a reconnect code (hand-in only) was open for that tablet. Text them from a connected tablet if it still matters.'
          : tr.revokedSince ? 'Not sent: that tablet\'s access was revoked after it wrote this. Text them from a connected tablet if it still matters.'
          : 'Not sent: that tablet is no longer connected to the hub. Text them from a connected tablet if it still matters.'); n++; continue; }
      if (w.kind === 'reminder') { put('not-sent', 'Not sent: the hub sends the reminders by itself each morning'); n++; continue; }
      const old = now - (+w.at || 0) > WAIT_MAX_MS;
      if (old && !(w.kind === 'ready' && ids.length)) { put('failed', tooOld); n++; continue; }
      if (w.kind === 'ready' && ids.length) {
        const byId = Object.create(null); Fnow().orders.forEach(function (x) { byId[x.id] = x; });
        const told = (tv.told || {}), still = ids.filter(function (id) { const x = byId[id]; return x && !x.voided && x.status === 'ready'; });
        const untold = still.filter(function (id) { return !(told[id] > (+w.at || 0)); });
        if (!still.length) { put('not-sent', 'Not sent: picked up or taken off the rack before this tablet was back online'); n++; continue; }
        if (!untold.length) { put('not-sent', 'Not sent: another ready text told them while this one waited'); n++; continue; }
        if (old) { put('failed', tooOld); n++; continue; }
        if (still.length < ids.length) {
          const o0 = byId[untold[0]], d = texts.readyText(o0, Fnow().book, Fnow().orders, Fnow().customers, Fnow().money);
          if (d.held) { put('not-sent', 'Not sent: another bag of that drop-off is still in production — its last bag\'s ready text tells them'); n++; continue; }
          if (!d.sent) { put('not-sent', 'Not sent: ' + (d.reason || 'the ready text would not go now')); n++; continue; }
          body = d.body; ids = Fnow().orders.filter(function (x) { return x.custId === o0.custId && x.status === 'ready' && !x.voided; }).map(function (x) { return x.id; }).slice(0, 50);
        }
      }
      let r = null; try { r = await o.retryText({ id: w.id, wait: w.wait, at: w.at, hubAt: w.hubAt, station: w.station, to: to, body: body, kind: w.kind, custId: w.custId || null, orderIds: ids }); }
      catch (e) { delete waitMemo[w.id]; fault('a waiting text (the hub sending a text its tablet could not)', e); continue; }
      r = r || {};
      if (r.pin && r.door1093 === 'text-many') { delete waitMemo[w.id]; continue; }
      answer(r);
      if (!r.again) followUp(r, { sent: true, to: to, body: body }, w.kind, w.custId || null);
      n++;
    }
    return n;
  }
  let uncLate = null;
  /* @sms @rack @price @storage @log */
  function remindNow(now, by) {
    const plan = need('core/reminderplan').planFor(folds(), now), who = by ? by.id : null;
    const line = { type: 'audit.logged', key: 'uncollected', payload: { job: 'uncollected', type: plan.log.type, detail: ((by ? 'Run by hand · ' : '') + String(plan.log.detail)).slice(0, 600) }, actor: who };
    if (by && o.recordWhole([line])) return null;
    const landed = Object.create(null), end = o.work ? o.work.begin('uncollected', '', true) : function () {};
    try { plan.facts.forEach(function (f) { const e = record(f.type, f.key, f.payload, who); if (heldByHub(e)) landed[f.payload.orderId] = 1; });
      plan.repriced.forEach(function (r) { record('order.detailed', r.orderId, r.payload, who); }); } catch (e) { end(); throw e; }
    const go = async function () { let sent = 0;
      try { for (let i = 0; i < plan.texts.length; i++) { const x = plan.texts[i];
        if (!x.orderIds.some(function (id) { return landed[id]; })) continue;
        await textOut('reminder', x.custId, { sent: true, to: x.to, body: x.body }, x.orderIds); sent++; } } finally { end(); }
      if (!by) record(line.type, line.key, line.payload);
      plan.problems.forEach(function (p) { console.log('  📦 ' + p); fault('the uncollected reminders', new Error(p)); });
      return sent; };
    return { plan: plan, done: go() };
  }
  /* @sms @price @report @permission */
  function remindersBy(q) {
    const now = nowMs(), staff = hub.view ? hub.view('staff') : null, who = staff && q.actor ? staff.byId.get(String(q.actor)) : null, no = function (w) { return { ok: false, refused: w }; };
    if (!who || who.active === false || !need('core/staff').can(who, 'reports', staff.rolePerms)) return no('Run reminders needs the reports right');
    const B0 = bookNow(), shut = need('aggregates/pricebook').closedDay(B0, now);
    if (!(B0.sms && B0.sms.enabled) || !textsOn() || !q.smsOn) return no('📵 Texting is off, so no reminder went and no storage fee was added');
    if (shut) return no('Closed for ' + shut + ': the reminders go by themselves on the next open day. Nothing was sent.');
    const out = function (p) { return { ok: true, texts: p.texts.length, fees: p.repriced.length, marked: p.facts.length, waiting: p.waiting, said: p.log.detail, problems: p.problems }; };
    if (q.look) return out(need('core/reminderplan').planFor(folds(), now));
    const r = remindNow(now, who); if (!r) return no('The hub could not write that down, so no reminder went and no storage fee was added. Try again.');
    r.done.catch(function (e) { fault('the uncollected reminders', e); }); return out(r.plan);
  }
  /* @sms @rack @price @storage @log — once a day in shop hours */
  async function uncollected(now) {
    const t = new Date(now); if (t.getHours() < 9 || t.getHours() >= 19) return 'not the window';
    const day = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
    const B0 = bookNow(), late = uncLate === day;
    if (B0.uncollectedRunFor === day && !late) return 'already ran today';
    if (!(B0.sms && B0.sms.enabled) || !textsOn()) return 'texting is off';
    const shut = need('aggregates/pricebook').closedDay(B0, now); if (shut) return 'closed for ' + shut + ' — the reminders wait for the next open day';
    if (B0.uncollectedRunFor !== day) { const claim = record('pricebook.settings.set', 'settings', { uncollectedRunFor: day });
      if (!heldByHub(claim)) { uncLate = day; return 'the claim did not land (the hub store refused it) — nothing sent'; } }
    uncLate = null;
    const run = remindNow(now), plan = run.plan, sent = await run.done;
    return { day: day, texts: sent, charges: plan.repriced.length, marked: plan.facts.length, noNumber: plan.noNumber };
  }
  /* @bag @hub @clock — the day's bags close by schedule */
  function autoClose() { const B0 = bookNow(), t = String((B0.autoClose && B0.autoClose.time) || '21:00'), d = new Date(nowMs()), two = function (n) { return String(n).padStart(2, '0'); };
    if (two(d.getHours()) + ':' + two(d.getMinutes()) < t) return 'waiting';
    if (B0.lastAutoClose === d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate())) return 'nothing to close';
    const F = folds(), prodM = need('core/production'), prod = aggFold('production');
    const facts = []; prodM.kitFor({ orders: F.orders, money: F.money, pricebook: F.book }, prod, { autoAllowed: function () { return true; }, empName: function () { return 'the hub (auto-close)'; }, wsName: function () { return 'hub'; },
      onSave: function (fs2) { fs2.forEach(function (f) { facts.push(f); record(f.type, f.key, f.payload); }); } }).autoCloseCheck();
    return facts.length ? facts.length + ' facts' : 'nothing to close'; }
  const archiveJob = need('hub/archive').archiveJobFor({ on: on, record: record, recordBatch: o.recordBatch || null, readFacts: function () { return readingsNow(hub); },
    claims: o.claims || need('hub/hubjobs').claimsFile(o.dataDir || null), now: nowMs, days: o.archiveDays, minCustomers: o.archiveMinCustomers });
  const archiveWatch = need('hub/archive').moneyWatchFor({ readFacts: function () { return readingsNow(hub); }, ordersView: hub.view ? function () { return hub.view('orders'); } : null  , recordBatch: o.recordBatch || function (list) { list.forEach(function (x) { record(x.type, x.key, x.payload); }); return list.length; } });
  let busy = false, lastSweep = 0;
  /* @hub @sms @archive @storage — once a minute */
  async function tick() {
    if (busy || !shopNow()) return null;
    if (o.work && o.work.closing()) return null;
    const sp = storeProblem(); if (sp) return { paused: sp };
    if (o.flushOwed) o.flushOwed();
    busy = true;
    try { if (!on) return { autoClose: autoClose() };
      const now = nowMs(), out = { waiting: await waitingTexts(now)  , reminder: await reminder(now), yes: await yesCheck(now), uncollected: await uncollected(now), backstop: null, autoClose: autoClose() };
      if (now - lastSweep >= 10 * 60000) { lastSweep = now; out.backstop = await backstop(now); }
      try { out.archiveWatch = archiveWatch.check(); } catch (e) { out.archiveWatch = { error: e.message }; console.log('  ⏰ the archive watch stopped: ' + e.message); fault('the archive watch (an archived order that took money back)', e); }
      try { out.archive = await archiveJob.check(now); } catch (e) { out.archive = { error: e.message }; console.log('  ⏰ the archive job stopped: ' + e.message); fault('the monthly archive job', e); }
      return out; }
    catch (e) { console.log('  ⏰ the automatic work stopped this minute: ' + e.message); fault('the automatic work (the evening texts, the route reminder, the day\'s bags)', e); return { error: e.message }; }
    finally { busy = false; }
  }
  return { on: on, shop: shopNow, tick: tick, folds: folds, reminder: reminder, yesCheck: yesCheck, uncollected: uncollected, remindersBy: remindersBy, backstop: backstop, waitingTexts: waitingTexts, autoClose: autoClose, archive: archiveJob, archiveWatch: archiveWatch, followUp: followUp };
}
const STOP = ['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'REVOKE', 'OPTOUT'], START = ['START', 'UNSTOP', 'YES'];
const FORM_DAY_CAP = 50, FORM_OPEN_DAYS = 7, SMS_BODY_MAX = 16 * 1024;
/* @hub @storage @portal — route days, the addresses for tracking, and the journal (src/services/03-routes.js) */
/* @portal @hub */
function formDay(t) { return new Date(t).toLocaleDateString('en-CA', { timeZone: SHOP.TIMEZONE }); }
/* @portal @hub */
function pruned(rateOk, hits) {
  let last = 0;
  return function (req) {
    const now = Date.now();
    if (now - last >= 60000) { last = now; Object.keys(hits).forEach(function (ip) { if (!hits[ip] || now - hits[ip].t > 60000) delete hits[ip]; }); }
    return rateOk(req);
  };
}
/* @hub @sms @portal */
/* @hub @sms @portal @storage */
function servicesFor(hub, opts) {
  const o = opts || {}, envv = o.env || process.env;
  const TW = { sid: envv.DCPOS_V2_TWILIO_SID || '', token: envv.DCPOS_V2_TWILIO_TOKEN || '', from: envv.DCPOS_V2_TWILIO_FROM || '' };
  const on = { texts: !!TW.token, forms: envv.DCPOS_V2_PUBLIC_FORMS === 'on' };
  const dataDir = o.dataDir || null, send = o.send, nowMs = o.now || Date.now;
  const fwdEnv = { env: { DCPOS_SMS_FORWARD_URL: envv.DCPOS_V2_SMS_FORWARD_URL || '', DCPOS_GEO_HOST: envv.DCPOS_V2_GEO_HOST || '' } };
  const trackHits = {};
  const k = kit({ TW: TW, PUBLIC_URL: String(envv.DCPOS_V2_PUBLIC_URL || SHOP.HUB_URL).replace(/\/+$/, ''), DATADIR: dataDir || nodeOs.tmpdir(), send: send,
    crypto: nodeCrypto, http: nodeHttp, https: nodeHttps, fs: nodeFs, path: nodePath, process: fwdEnv, trackHits: trackHits });
  k.trackRateOk = pruned(k.trackRateOk, trackHits);
  let S = null, booksCache = null, trackMemo = null;
  /* @hub @fact — the hub's own station writes its facts STRAIGHT to the hub */
  /* @hub @storage — the hub's own station */
  function record(type, key, payload, who) {
    if (!S) { S = stationM.makeStation({ id: 'hub-services', persist: o.journalDir ? fileStore(o.journalDir) : null, now: o.now }); syncM.attach(S, hub); }
    else if (!S.accessToken) syncM.attach(S, hub);   /* @hub @storage */
    const e = S.record(type, key, payload, o.now || who ? Object.assign(o.now ? { at: o.now() } : {}, who ? { actor: who } : {}) : undefined);     S.commit('hub-services'); return e;    
  }
  /* @hub @storage — THE HUB HOLDS IT */
  function held(e) { return !!(e && e.id && hub.get([e.id]).length); }
  /* @hub @storage */
  function kept(e) { return held(e) || !!(e && o.journalDir && S && S.log && !S.log.dirty); }
  /* @hub @storage — record, then answer whether it is kept */
  function recordKept(type, key, payload) { return kept(record(type, key, payload)); }
  /* @hub @clock — the hub's own station sees a stamp */
  function observe(stamp) { if (!S) { S = stationM.makeStation({ id: 'hub-services', persist: o.journalDir ? fileStore(o.journalDir) : null, now: o.now }); syncM.attach(S, hub); } if (S.clock && stamp) S.clock.observe(stamp); }
  /* @hub @storage */
  function reoffer() { if (!S) { if (!(o.journalDir && nodeFs.existsSync(nodePath.join(o.journalDir, 'journal.jsonl')))) return null; S = stationM.makeStation({ id: 'hub-services', persist: fileStore(o.journalDir), now: o.now }); syncM.attach(S, hub); } else if (!S.accessToken) syncM.attach(S, hub); return S.commit('reoffer'); }
  /* @hub @storage */
  function flushOwed() { if (!S) return null; if (!S.accessToken) syncM.attach(S, hub); if (!S.accessToken) return null; if (!S.log.outbox(S.epoch).some(function (e) { return e.station === 'hub-services'; })) return null; return S.commit('owed'); }
  /* @hub @sms @fact — many facts from the hub's own station, then ONE commit */
  function recordBatch(list, out) {
    if (!list.length) return 0;
    if (!S) { S = stationM.makeStation({ id: 'hub-services', persist: o.journalDir ? fileStore(o.journalDir) : null, now: o.now }); syncM.attach(S, hub); }
    else if (!S.accessToken) syncM.attach(S, hub);
    list.forEach(function (x) { const e = S.record(x.type, x.key, x.payload, o.now ? { defer: true, at: o.now() } : { defer: true }); if (Array.isArray(out)) out.push(e); }); S.commit('hub-services'); return list.length;
  }
  /* @hub @storage @startup */
  function recordWhole(list) {
    if (!S) { S = stationM.makeStation({ id: 'hub-services', persist: o.journalDir ? fileStore(o.journalDir) : null, now: o.now }); syncM.attach(S, hub); } else if (!S.accessToken) syncM.attach(S, hub);
    if (!S.accessToken) { const t = hub.enroll('hub-services', { by: 'setup' }); if (t) S.setAccess(t); }
    if (!S.accessToken) return 'disk';
    const T = stationM.makeStation({ id: 'hub-services', now: o.now });
    let made; try { made = list.map(function (x) { return T.record(x.type, x.key, x.payload, Object.assign({ defer: true }, o.now ? { at: o.now() } : {}, x.actor ? { actor: x.actor } : {})); }); } catch (e) { return String((e && e.message) || e); }
    let r = null; try { r = hub.receive({ station: 'hub-services', token: S.accessToken, events: made }, { whole: true }); } catch (e) { return 'disk'; }
    const acks = (r && r.eventAcks) || [], no = acks.filter(function (a) { return !a.ok && !/^whole:/.test(a.reason); })[0];
    if (no) return /^storage:/.test(no.reason) ? 'disk' : no.reason;
    if (!made.length || acks.length !== made.length || !made.every(held)) return (r && r.refused) || 'disk';
    if (S.clock) S.clock.observe(made[made.length - 1].hlc); return '';
  }
  /* @hub @portal @fold — the tracking page's data, built once per new fact */
  function trackNow() {
    if (hub.view) {
      const m = hub.view('money'), b = hub.view('pricebook'), c = hub.view('customers'), ov = hub.view('orders');
      if (!(trackMemo && trackMemo.m === m && trackMemo.b === b && trackMemo.c === c && trackMemo.ov === ov)) trackMemo = { m: m, b: b, c: c, ov: ov, db: trackFrom(m, b, c.customers, ov) };
      return trackMemo.db;
    }
    const h = hub.head; if (h != null && trackMemo && trackMemo.head === h) return trackMemo.db; const db = trackDb(readFacts(hub)); trackMemo = h != null ? { head: h, db: db } : null; return db; }
  /* @hub @portal @money @fold — the open-books numbers' data now */
  function booksNow() { return hub.view ? booksFrom(hub.view('money'), hub.view('orders'), hub.view('till')) : booksDb(readFacts(hub)); }
  /* @hub @portal */
  function readBody(req, cb, max) { let body = ''; req.on('data', function (c) { body += c; if (body.length > (max || 1e5)) req.destroy(); }); req.on('end', function () { cb(body); }); }
  const uid = function (pre) { return pre + nowMs().toString(36) + Math.random().toString(36).slice(2, 6); };
  const formCapTold = {};
  /* @portal @feedback @audit */
  function formGate(what, phone) {
    if (!hub.view) return 'ok';
    const v = hub.view('inbox'), list = what === 'pickup' ? v.requests : v.feedback, t = nowMs(), today = formDay(t), me = k.last10(phone);
    let n = 0, dup = false;
    for (let i = list.length - 1; i >= 0; i--) {
      const x = list[i], ts = Number(x.ts) || 0; if (t - ts > FORM_OPEN_DAYS * 86400000) break;
      if (x.status !== 'done' && k.last10(x.phone) === me) dup = true;
      if (t - ts < 30 * 3600000 && formDay(ts) === today) n++;
    }
    if (dup) return 'dup';
    if (n >= FORM_DAY_CAP) {
      if (formCapTold[what] !== today) { formCapTold[what] = today;
        try { if (o.notify) o.notify({ key: 'form-cap:' + what + ':' + today, kind: 'website-form-cap', note: 'The website\'s ' + (what === 'pickup' ? 'pickup request' : 'review') + ' form reached ' + FORM_DAY_CAP + ' today — more than any real day brings, so someone may be flooding it. The hub took no more today; the rest were told to call the shop. Nothing to do unless it keeps happening — then tell whoever looks after the hub (the owner can switch the website forms off).' }); } catch (e) {}
        console.log('  🚧 website ' + what + ' form: ' + FORM_DAY_CAP + ' today — no more taken until tomorrow'); }
      return 'cap';
    }
    return 'ok';
  }
  const trackGuard = trackGuardFor({ now: nowMs, notify: o.notify });
  /* @portal @customer @hub — one lookup on the tracker, GET or POST alike */
  function trackLookup(req, phone, name) {
    const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
    const ph = String(phone == null ? '' : phone).slice(0, 40), nm = String(name == null ? '' : name).slice(0, 120);
    if (trackGuard.check(ip, ph) !== 'ok') return { ok: true, found: false, orders: [] };
    const a = k.trackAnswer({ phone: ph, name: nm }, trackNow());
    if (!a.found && !a.ask) trackGuard.miss(ph);
    return a;
  }
  /* @hub @sms @portal @storage */
  function route(u, req, res) {
    if (u === '/api/track' && (req.method === 'POST' || req.method === 'GET')) {
      if (!on.forms) { if (req.method === 'POST') req.resume(); send(res, 503, { ok: false, error: 'the tracking page is switched off on the hub (the website forms switch) — the owner turns it back on' }); return true; }
      if (!k.trackRateOk(req)) { if (req.method === 'POST') req.resume(); send(res, 429, { ok: false, error: 'Too many lookups - please wait a minute.' }); return true; }
      if (req.method === 'GET') {
        let q; try { q = new URL(String(req.url || ''), 'http://h').searchParams; } catch (e) { q = new URLSearchParams(''); }
        send(res, 200, trackLookup(req, q.get('phone'), q.get('name')));
        return true;
      }
      readBody(req, function (body) {
        let p = null; try { p = JSON.parse(body || '{}'); } catch (e) { try { const f = new URLSearchParams(body); p = { phone: f.get('phone'), name: f.get('name') }; } catch (e2) { p = null; } }
        if (!p || typeof p !== 'object') p = {};
        send(res, 200, trackLookup(req, p.phone, p.name));
      }, 4096);
      return true;
    }
    if (req.method === 'GET' && u === '/api/geocode') {
      const tok = String(req.headers['x-dcpos-token'] || ''), dv = tok && hub.allowedDevice ? hub.allowedDevice(tok) : null;
      if (!dv && !k.trackRateOk(req)) { send(res, 429, { ok: false, error: 'too many address lookups — slow down' }); return true; }
      let q = ''; const qs = String(req.url || '').split('?')[1] || '', m = /(?:^|&)q=([^&]*)/.exec(qs); if (m) { try { q = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim(); } catch (e) { q = ''; } }
      if (q.length < 3 || !SHOP.ADDRESS_LOOKUP) { send(res, 200, { ok: true, results: [] }); return true; }
      k.geocodeSearch(q).then(function (results) { send(res, 200, { ok: true, results: results }); }, function () { send(res, 200, { ok: true, results: [] }); });
      return true;
    }
    if (req.method === 'GET' && u === '/api/books') {
      if (!on.forms || !SHOP.PUBLIC_BOOKS) { send(res, 503, { ok: false, error: 'the open-books numbers are switched off on the hub (the website forms switch) — the owner turns them back on' }); return true; }
      if (!k.trackRateOk(req)) { send(res, 429, { ok: false, error: 'Too many requests - please wait a minute.' }); return true; }
      try {
        if (!booksCache || nowMs() - booksCache.at > 600000) booksCache = { at: nowMs(), body: k.booksAnswer(booksNow()) };
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=300' }); res.end(JSON.stringify(booksCache.body));
      } catch (e) { send(res, 200, { ok: false }); }
      return true;
    }
    if (req.method !== 'POST') return false;
    if (u === '/api/sms/inbound') {
      if (!on.texts) { req.resume(); send(res, 503, { ok: false, error: 'texts in are off on the hub (no Twilio key there) — nothing was taken; the owner sets the key' }); return true; }
      readBody(req, function (body) {
        if (!k.twSigOk(req, u, body)) { k.twSigRefuse(res, u); return; }
        const fwd = (function () { try { return String(new URLSearchParams(body).get('Body') || ''); } catch (e) { return ''; } })();
        if (!k.twYesish(fwd)) k.smsForwardCopy(body);
        let lost = 0; const keep = function (t, id, p) { if (!recordKept(t, id, p)) lost++; };   /* @sms @storage */
        try {
          let q = null; try { q = new URLSearchParams(body); } catch (e) {}
          const from = k.last10(q && q.get('From')), msg = String((q && q.get('Body')) || '').trim().toUpperCase(), rawBody = String((q && q.get('Body')) || '').trim(), ts = nowMs();
          if (from) {
            if (STOP.indexOf(msg) >= 0) keep('inbox.optout', from, { phone: from, ts: ts, reason: ('replied ' + msg).slice(0, 120) });
            else {
              if (START.indexOf(msg) >= 0) keep('inbox.optin', from, { phone: from, ts: ts });
              if (rawBody) { const id = uid('in'); keep('inbox.message', id, { id: id, ts: ts, from: from, body: rawBody.slice(0, 600) }); }
            }
          }
        } catch (e) { lost++; console.log('  📵 an inbound text could not be recorded: ' + e.message); }
        if (lost) { console.error('  📵 an inbound text was NOT kept (the hub store refused it) — answered 503'); res.writeHead(503, { 'Content-Type': 'text/xml' }); res.end('<?xml version="1.0" encoding="UTF-8"?><Response></Response>'); return; }
        res.writeHead(200, { 'Content-Type': 'text/xml' }); res.end('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
      });
      return true;
    }
    if (u === '/api/sms/status') {
      if (!on.texts) { req.resume(); send(res, 503, { ok: false, error: 'delivery reports are off on the hub (no Twilio key there) — nothing was taken; the owner sets the key' }); return true; }
      readBody(req, function (body) {
        if (!k.twSigOk(req, u, body)) { k.twSigRefuse(res, u); return; }
        let q = null; try { q = new URLSearchParams(body); } catch (e) {}
        const sid = q ? (q.get('MessageSid') || q.get('SmsSid') || '') : '';
        let dlost = false; if (sid) { try { dlost = !recordKept('inbox.delivery', sid, { sid: String(sid).slice(0, 64), status: String(q.get('MessageStatus') || q.get('SmsStatus') || '').toLowerCase().slice(0, 30) || 'unknown', errorCode: String(q.get('ErrorCode') || '').slice(0, 12), to: String(q.get('To') || '').slice(0, 20), ts: nowMs() }); } catch (e) { dlost = true; } }
        if (dlost) { res.writeHead(503); res.end(); return; }
        res.writeHead(204); res.end();
      });
      return true;
    }
    if (u === '/api/pickup' || u === '/api/feedback') {
      const what = u === '/api/pickup' ? 'pickup' : 'feedback';
      if (!on.forms) { req.resume(); send(res, 503, { ok: false, error: 'the website forms are switched off on the hub — nothing was taken; the owner turns them back on' }); return true; }
      if (!k.trackRateOk(req)) { req.resume(); send(res, 429, { ok: false, error: 'Too many requests — please wait a minute.' }); return true; }
      if (k.botPost(req, res, what)) { req.resume(); return true; }
      readBody(req, function (body) {
        let p = {}; try { p = JSON.parse(body || '{}'); } catch (e) {}
        if (k.botBody(req, res, what, p)) return;
        const name = String(p.name || '').trim().slice(0, 80), phone = String(p.phone || '').replace(/\D/g, '').slice(0, 15);
        /* @portal @feedback */
        const formOk = function () {
          let g = 'ok'; try { g = formGate(what, phone); } catch (e) { g = 'ok'; }
          if (g === 'dup') { console.log('  📥 ' + what + ' from ' + name + ' (' + phone + ') — one is already open for that phone; nothing new recorded'); send(res, 200, { ok: true }); return false; }
          if (g === 'cap') { send(res, 503, { ok: false, error: what === 'pickup' ? 'We have more pickup requests than usual today. Please call the shop and we will set up your pickup. Nothing was sent.' : 'We have more reviews than usual today. Please try again tomorrow, or call the shop. Nothing was sent.' }); return false; }
          return true;
        };
        if (what === 'pickup') {
          if (!name || phone.length < 7) { send(res, 200, { ok: false, error: 'Please enter your name and a valid phone number.' }); return; }
          if (!formOk()) return;
          const id = uid('pk'); try { if (!recordKept('inbox.request', id, { id: id, ts: nowMs(), name: name, phone: phone, address: String(p.address || '').trim().slice(0, 160), day: String(p.day || '').trim().slice(0, 40), notes: String(p.notes || '').trim().slice(0, 400) })) throw new Error('the hub did not keep it'); } catch (e) { send(res, 503, { ok: false, error: 'Please try again in a minute.' }); return; }
          console.log('  📥 pickup request from ' + name + ' (' + phone + ')');
        } else {
          const stars = Math.max(0, Math.min(5, parseInt(p.stars, 10) || 0));
          if (!name || phone.length < 7 || !stars) { send(res, 200, { ok: false, error: 'Please add your name, phone, and a star rating.' }); return; }
          if (!formOk()) return;
          const id = uid('fb'); try { if (!recordKept('inbox.feedback', id, { id: id, ts: nowMs(), name: name, phone: phone, stars: stars, comment: String(p.comment || '').trim().slice(0, 600) })) throw new Error('the hub did not keep it'); } catch (e) { send(res, 503, { ok: false, error: 'Please try again in a minute.' }); return; }
          console.log('  💬 feedback ' + stars + '★ from ' + name + ' (' + phone + ')');
        }
        send(res, 200, { ok: true });
      });
      return true;
    }
    return false;
  }
  try { reoffer(); } catch (e) { console.error('  the hub\'s own station could not re-offer its journal: ' + e.message); }
  /* @hub @storage @audit — the hub's own journal set aside at a start once the hub holds every fact in it under its identity */
  function rotateJournal(setAside, limit) {
    if (!o.journalDir || !S) return null;
    const jf = nodePath.join(o.journalDir, 'journal.jsonl'); let size = 0; try { size = nodeFs.statSync(jf).size; } catch (e) { return null; }
    if (size < (limit > 0 ? limit : JOURNAL_ASIDE)) return { kept: 'small (' + size + ' bytes)' };
    if (S.log.dirty || S.log.pending() || S.readOnly) return { kept: 'its journal has writes waiting' };
    if (S.effectsFailed.length || S.effectsUnknown) return { kept: 'an effect failed or is unknown' };
    const mine = S.log.all(), ep = hub.epoch;
    if (!mine.length || !ep) return { kept: 'nothing to set aside' };
    const owed = mine.filter(function (e) { if (e.pos == null || e.epoch !== ep) return true; const h = hub.get([e.id])[0]; return !h || h.hash !== e.hash; }).length;
    if (owed) return { kept: owed + ' fact(s) the hub does not hold under its identity yet' };
    const last = S.log.lastOf('hub-services'); if (!last) return { kept: 'no fact of its own' };
    let evLine = null, ackLine = null; const R = require('./chain').lineReader(nodeFs, jf);
    try { for (let l = R.next(); l !== null; l = R.next()) { if (l.indexOf(last.id) < 0) continue; let row = null; try { row = JSON.parse(l); } catch (e) { continue; }
      if (row && row.ev && row.ev.id === last.id) evLine = l; else if (row && row.ack && row.ack.id === last.id && row.ack.epoch === ep) ackLine = l; } } finally { R.close(); }
    if (!evLine || !ackLine) return { kept: 'its newest fact\'s lines were not found' };
    const d = new Date(o.now ? o.now() : Date.now()), p2 = function (n) { return String(n).padStart(2, '0'); };
    const base = 'journal-' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()); let name = base + '.jsonl';
    for (let i = 2; nodeFs.existsSync(nodePath.join(o.journalDir, name)); i++) name = base + '-' + i + '.jsonl';
    const r = setAside ? setAside(jf, nodePath.join(o.journalDir, name)) : null;
    if (r === null) nodeFs.renameSync(jf, nodePath.join(o.journalDir, name));
    else if (!r.ok) return { kept: 'the seal would not set it aside: ' + r.why };
    nodeFs.writeFileSync(jf, evLine + '\n' + ackLine + '\n');
    S = stationM.makeStation({ id: 'hub-services', persist: fileStore(o.journalDir), now: o.now }); syncM.attach(S, hub);
    return { asideTo: name, facts: mine.length, bytes: size };
  }
  const automation = automationFor(hub, record, o.sendText || function () { return Promise.resolve({ ok: false, off: true, refused: 'no sender' }); }, { on: envv.DCPOS_V2_AUTOMATION === 'on', recordWhole: recordWhole, now: o.now, flushOwed: flushOwed, onFault: o.onFault, retryText: o.retryText, retryKept: o.retryKept, stationTrust: o.stationTrust  , textsOn: o.textsOn, work: o.work  ,
    dataDir: dataDir, recordBatch: recordBatch, archiveDays: Number(envv.DCPOS_V2_ARCHIVE_DAYS) || 400 });
  return { route: route, on: on, kit: k, automation: automation, record: record, held: held, recordKept: recordKept, observe: observe, reoffer: reoffer, recordBatch: recordBatch, recordWhole: recordWhole, flushOwed: flushOwed, rotateJournal: rotateJournal, station: function () { return S; }, trackHits: function () { return Object.keys(trackHits).length; }, trackGuard: function () { return trackGuard.size(); }, reads: { track: trackNow, books: booksNow }   };
}
module.exports = { kit: kit, servicesFor: servicesFor, pruned: pruned, fileStore: fileStore, trackDb: trackDb, booksDb: booksDb, automationFor: automationFor, routeConfirmBodyV1: routeConfirmBodyV1, STOP: STOP, START: START, readFacts: readFacts, JOURNAL_ASIDE: JOURNAL_ASIDE, trackWho: trackWho, trackNorm: trackNorm, trackGuardFor: trackGuardFor, TRACK: { minLetters: TRACK_MIN_LETTERS, phoneMisses: TRACK_PHONE_MISSES, ipAlert: TRACK_IP_ALERT, ipMax: TRACK_IP_MAX, hour: TRACK_HOUR, keep: TRACK_KEEP }, FORM: { dayCap: FORM_DAY_CAP, openDays: FORM_OPEN_DAYS, smsMax: SMS_BODY_MAX } };
