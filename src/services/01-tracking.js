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
