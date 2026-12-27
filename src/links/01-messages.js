/* @email @card @money — payment and card links: the e-mails, and where they are kept (src/links/01-messages.js) */
'use strict';
function kit(env) {
  var fs = env.fs, path = env.path, crypto = env.crypto, DATADIR = env.DATADIR, process = env.process || { env: {} }, send = env.send, writeAtomic = env.writeAtomic, reqKeyOk = env.reqKeyOk, keyErr = env.keyErr, trackRateOk = env.trackRateOk,
    cpConfigured = env.cpConfigured, cpHostOf = env.cpHostOf, cpForStore = env.cpForStore, cpVerifyCard = env.cpVerifyCard, cpLast4 = env.cpLast4, cpAuthCapture = env.cpAuthCapture, cardLog = env.cardLog,
    smsConfigured = env.smsConfigured, isOptedOut = env.isOptedOut, smsGatedSend = env.smsGatedSend, textDoor = env.textDoor, emailDoor = env.emailDoor, emailConfigured = env.emailConfigured, sendEmail = env.sendEmail, readDB = env.readDB, rev = env.rev || 0,
    prepayPlan = env.prepayPlan, prepayStale = env.prepayStale, onPaid = env.onPaid, readerBusyFor = env.readerBusyFor, onFault = env.onFault || function () {}, looksLikePan = env.looksLikePan || function () { return false; }, plantPhone = env.plantPhone || function () { return STORES.phone(STORES.plantId); };        
const PAYLINKFILE = path.join(DATADIR, 'pay-links.json');
const CARDLINKFILE = path.join(DATADIR, 'card-links.json');
const LINK_DECLINES_MAX = 5;
const LINK_LOCKED = 'This link is locked after too many declined cards. Nothing was charged — please call the store, or ask us to send you a new link.';
const NOT_A_TOKEN = 'Please type your card into the secure card box on this page — nothing was saved or charged.';
const CARD_LOCKED = 'This link is locked after too many cards could not be verified. Nothing was saved or charged — please call the store, or ask us to send you a new link.';
/* @card @sms @email @permission */
function linkDoors(req, cid, wantSms, phone, wantEmail, email) {
  const stop = wantSms && isOptedOut(phone);
  const d = { sms: stop ? 'not sent: that number replied STOP, so it is never texted' : (wantSms && smsConfigured() && textDoor) ? textDoor(req, cid, phone, true) : null, email: (wantEmail && emailConfigured() && emailDoor) ? emailDoor(req, cid, email) : null };
  const no = [d.sms, d.email].filter(Boolean);
  d.refused = (no.length && (!wantSms || d.sms) && (!wantEmail || d.email)) ? no.map(function (w) { return String(w).replace(/^not sent: /, ''); }).join('; ') : null;
  return d;
}
/* @email @portal — text made safe to sit inside the link e-mails' HTML */
function escH(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
/* @card @email — the add-a-card e-mail */
function cardLinkEmailHtml(name, link){
  const L = escH(link);
  return '<div style="font-family:Arial,Helvetica,sans-serif;color:#222;font-size:15px;max-width:560px;margin:0 auto">'
    + '<p>Hello' + (name ? ' ' + escH(name) : '') + ',</p>'
    + '<p>You can securely put a card on file with <b>'+SHOP.FULL_NAME+'</b> using the button below. Your card goes straight into our card processor\'s secure page — <b>we never see or store your card number</b>, and <b>nothing is charged</b>.</p>'
    + '<p style="text-align:center;margin:24px 0"><a href="' + L + '" style="background:#2e7d32;color:#fff;text-decoration:none;padding:12px 22px;border-radius:6px;font-weight:bold;display:inline-block">Add my card on file</a></p>'
    + '<p style="color:#555;font-size:13px">Or paste this into your browser:<br><a href="' + L + '">' + L + '</a></p>'
    + '<p style="color:#555;font-size:13px"><b>This link expires in 2 hours</b> and can only be used once. If you didn\'t ask for this, just ignore this email.</p>'
    + '<p style="color:#555;font-size:12px;text-align:center;margin-top:22px">'+SHOP.FULL_NAME+' &middot; '+escH(plantPhone())+'</p></div>';
}
/* @money @email — the pay-your-balance email */
function payLinkEmailHtml(name, link, amountCents, part, pre){
  const L = escH(link), amt = '$' + (Math.round(Number(amountCents) || 0) / 100).toFixed(2);
  return '<div style="font-family:Arial,Helvetica,sans-serif;color:#222;font-size:15px;max-width:560px;margin:0 auto">'
    + '<p>Hello' + (name ? ' ' + escH(name) : '') + ',</p>'
    + '<p>' + (pre ? 'Here is your link to prepay <b>' + amt + '</b> for your order' + (pre.length === 1 ? ' ' : 's ') + '<b>' + escH(pre.join(', ')) + '</b> with <b>'+SHOP.FULL_NAME+'</b>.' : part ? 'Here is your payment link for <b>' + amt + '</b> toward your account with <b>'+SHOP.FULL_NAME+'</b>.' : 'Your balance with <b>'+SHOP.FULL_NAME+'</b> is <b>' + amt + '</b>.') + ' You can pay it securely with the button below. Your card goes straight into our card processor\'s secure page — <b>we never see or store your card number</b>, and it is charged <b>' + amt + ' once</b>.</p>'
    + '<p style="text-align:center;margin:24px 0"><a href="' + L + '" style="background:#2e7d32;color:#fff;text-decoration:none;padding:12px 22px;border-radius:6px;font-weight:bold;display:inline-block">Pay ' + amt + '</a></p>'
    + '<p style="color:#555;font-size:13px">Or paste this into your browser:<br><a href="' + L + '">' + L + '</a></p>'
    + '<p style="color:#555;font-size:13px"><b>This link expires in 7 days</b> and can only be paid once. If you already paid, just ignore this email.</p>'
    + '<p style="color:#555;font-size:12px;text-align:center;margin-top:22px">'+SHOP.FULL_NAME+' &middot; '+escH(plantPhone())+'</p></div>';
}
let CARDLINKS = [];
try { if (fs.existsSync(CARDLINKFILE)) { const cr = JSON.parse(fs.readFileSync(CARDLINKFILE, 'utf8')); if (Array.isArray(cr)) CARDLINKS = cr; } } catch (e) {}
/* @card @storage — the card-link queue saved whole to card-links.json */
function saveCardlinks(){ try { writeAtomic(CARDLINKFILE, JSON.stringify(CARDLINKS)); } catch (e) {} }
let PAYLINKS = [];
try { if (fs.existsSync(PAYLINKFILE)) { const pr = JSON.parse(fs.readFileSync(PAYLINKFILE, 'utf8')); if (Array.isArray(pr)) PAYLINKS = pr; } } catch (e) {}
/* @money @storage — the pay links saved whole to pay-links.json */
function savePaylinks(){ try { writeAtomic(PAYLINKFILE, JSON.stringify(PAYLINKS)); } catch (e) {} }
const CARDLINK_BASE = (process.env.DCPOS_CARD_URL || SHOP.CUSTOMER_URL).replace(/\/+$/, '');
  function linkRoute(u, req, res) {
  if (u.indexOf('/api/cardlink/create') === 0 && req.method === 'POST') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => {
      let p={}; try { p = JSON.parse(body||'{}'); } catch(e){}
      const cid=String(p.cid||'').slice(0,60), name=String(p.name||'').trim().slice(0,80), phone=String(p.phone||'').replace(/\D/g,'').slice(0,15), store=p.store||'';
      const email=String(p.email||'').trim().slice(0,120);
      const via=String(p.via||'sms').toLowerCase();
      const wantSms=(via==='sms'||via==='both'), wantEmail=(via==='email'||via==='both');
      const emailOk=/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
      if (!cid) { send(res, 200, { ok:false, error:'Need the customer.' }); return; }
      if (wantSms && phone.length < 10) { send(res, 200, { ok:false, error:'Need a valid mobile number.' }); return; }
      if (wantEmail && !emailOk) { send(res, 200, { ok:false, error:'Need a valid email address.' }); return; }
      if (!wantSms && !wantEmail) { send(res, 200, { ok:false, error:'Pick text or email.' }); return; }
      const ld = linkDoors(req, cid, wantSms, phone, wantEmail, email);
      if (ld.refused) { send(res, 200, { ok:false, error:'No card link was made: ' + ld.refused + '.' }); return; }
      const k = 'cl'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
      const rec = { k:k, cid:cid, name:name, phone:phone, email:email, store:store, status:'sent', createdAt:Date.now(), exp:Date.now()+2*3600*1000 };
      CARDLINKS.push(rec); if (CARDLINKS.length > 2000) CARDLINKS = CARDLINKS.slice(-2000); saveCardlinks();
      const link = CARDLINK_BASE + '/card.html?k=' + k;
      const msg = SHOP.NAME+': ' + (name ? name + ', ' : '') + 'securely add your card on file here (expires in 2 hours): ' + link + ' - reply STOP to opt out.';
      const out = { ok:true, link:link }, jobs = [];
      const tdWhy = (wantSms && smsConfigured() && !isOptedOut(phone) && textDoor) ? textDoor(req, cid, phone) : null;
      if (wantSms) {
        if (!smsConfigured())      out.sms = 'simulated';
        else if (isOptedOut(phone)) out.sms = 'optout';
        else if (tdWhy) out.sms = tdWhy;
        else jobs.push(smsGatedSend(phone, msg).then(function(r){ out.sms = (r&&r.ok) ? 'sent' : ((r&&r.error)||'not sent'); }));
      }
      if (wantEmail) {
        if (!emailConfigured()) out.email = 'not-set-up';
        else if (ld.email) out.email = ld.email;
        else jobs.push(sendEmail({ to:[email], subject:'Add your card on file — '+SHOP.NAME, html:cardLinkEmailHtml(name, link) })
          .then(function(r){ out.email = (r&&r.ok) ? 'sent' : ((r&&r.error)||'not sent'); }));
      }
      Promise.all(jobs).then(function(){ send(res, 200, out); });
    });
    return;
  }
  if (u.indexOf('/api/cardlink/info') === 0 && req.method === 'GET') {
    if (!trackRateOk(req)) { send(res, 429, { ok:false, error:'Too many requests - please wait a minute.' }); return; }
    var iq; try { iq = new URL(u, 'http://h').searchParams; } catch(e){ iq = null; }
    var ik = iq ? String(iq.get('k')||'') : '';
    var irec = CARDLINKS.filter(function(x){ return x.k===ik; })[0];
    if (!irec) { send(res, 200, { ok:false, error:'This link is not valid.' }); return; }
    if (irec.status==='completed' || irec.used) { send(res, 200, { ok:false, error:'This link was already used - your card is on file.' }); return; }
    if (irec.status==='locked') { send(res, 200, { ok:false, error:CARD_LOCKED }); return; }
    if (Date.now() > (irec.exp||0)) { send(res, 200, { ok:false, error:'This link has expired. Please ask us to text a new one.' }); return; }
    var host = cpConfigured() ? cpHostOf(cpForStore(irec.store)) : 'fts-uat.cardconnect.com';
    var css = 'body{margin:0;font-family:-apple-system,Segoe UI,Arial,sans-serif}input{width:100%;box-sizing:border-box;font-size:17px;padding:13px;border:1px solid #cfd8e3;border-radius:10px;margin:4px 0;-webkit-appearance:none}';
    send(res, 200, { ok:true, name: irec.name||'', configured: cpConfigured(), tokenizer: 'https://'+host+'/itoke/ajax-tokenizer.html?usecvv=true&cardnumbernumericonly=true&formatinput=true&enhancedresponse=true&tokenizewheninactive=true&inactivityto=800&css='+encodeURIComponent(css) });
    return;
  }
  if (u === '/api/cardlink/submit' && req.method === 'POST') {
    if (!trackRateOk(req)) { send(res, 429, { ok:false, error:'Too many requests - please wait a minute.' }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => {
      let p={}; try { p = JSON.parse(body||'{}'); } catch(e){}
      const sk=String(p.k||''), token=String(p.token||'').slice(0,120), expiry=String(p.expiry||'').replace(/\D/g,'').slice(0,4);
      const rec = CARDLINKS.filter(function(x){ return x.k===sk; })[0];
      if (!rec) { send(res, 200, { ok:false, error:'This link is not valid.' }); return; }
      if (rec.status==='completed' || rec.used) { send(res, 200, { ok:false, error:'This link was already used.' }); return; }
      if (rec.status==='locked') { send(res, 200, { ok:false, error:CARD_LOCKED }); return; }
      if (Date.now() > (rec.exp||0)) { send(res, 200, { ok:false, error:'This link has expired.' }); return; }
      if (!token) { send(res, 200, { ok:false, error:'No card was entered.' }); return; }
      if (looksLikePan(token)) { send(res, 200, { ok:false, error:NOT_A_TOKEN }); return; }
      if (!p.consent) { send(res, 200, { ok:false, error:'Please check the authorization box.' }); return; }
      const finish = function(last4, brand){ rec.status='completed'; rec.used=true; rec.token=token; rec.last4=last4; rec.brand=brand; rec.exp2=expiry; rec.consentAt=Date.now(); rec.completedAt=Date.now(); saveCardlinks(); send(res, 200, { ok:true }); };
      if (!cpConfigured()) { finish(cpLast4(token), 'Card'); return; }
      if (rec.inflight && Date.now() - rec.inflight < 120000) { send(res, 200, { ok:false, error:'Your card is already being checked — please wait a moment.' }); return; }
      rec.inflight = Date.now();
      cpVerifyCard(token, rec.store, expiry, (rec.declines||0) > 0 ? { noFallback: true } : undefined).then(function(r){
        rec.inflight = 0;
        if (r.status !== 'approved') {
          if (r.status === 'declined') { rec.declines = (rec.declines||0) + 1; if (rec.declines >= LINK_DECLINES_MAX) { rec.status = 'locked'; rec.lockedAt = Date.now(); } saveCardlinks(); }
          try { cardLog('cardlink', 'card link', { store: rec.store }, r, { amount: 0, cid: rec.cid, via: 'link' }); } catch (e) {}
          send(res, 200, { ok:false, error: rec.status==='locked' ? CARD_LOCKED : 'Your card could not be verified - please check the details and try again.' }); return; }
        finish((r.last4 || cpLast4(token)), (r.brand || 'Card'));
      }).catch(function(){ rec.inflight = 0; if (!res.headersSent) send(res, 200, { ok:false, error:'Your card could not be verified - please try again in a minute.' }); });
    });
    return;
  }
  if (u === '/api/cardlink/pending' && req.method === 'GET') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    send(res, 200, { ok:true, cards: CARDLINKS.filter(function(r){ return r.status==='completed' && !r.resolved; }).slice(-100).map(function(r){ return { k:r.k, cid:r.cid, token:r.token, last4:r.last4, brand:r.brand, exp:r.exp2||'', store:r.store, consentAt:r.consentAt||0 }; }) });
    return;
  }
  if (u === '/api/cardlink/resolve' && req.method === 'POST') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => { let p={}; try { p = JSON.parse(body||'{}'); } catch(e){} const r=CARDLINKS.filter(function(x){ return x.k===p.k; })[0]; if (r) { r.resolved=true; r.resolvedAt=Date.now(); saveCardlinks(); } send(res, 200, { ok:true }); });
    return;
  }

  if (u === '/api/paylink/create' && req.method === 'POST') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => {
      let p={}; try { p = JSON.parse(body||'{}'); } catch(e){}
      const cid=String(p.cid||'').slice(0,60), name=String(p.name||'').trim().slice(0,80), phone=String(p.phone||'').replace(/\D/g,'').slice(0,15), store=p.store||'';
      const email=String(p.email||'').trim().slice(0,120), desc=String(p.desc||'').slice(0,160);
      const amount=Math.round(Number(p.amountCents)||0);
      const fee=Math.max(0, Math.min(amount, Math.round(Number(p.feeCents)||0)));
      const via=String(p.via||'sms').toLowerCase(), wantSms=(via==='sms'||via==='both'), wantEmail=(via==='email'||via==='both');
      const orderIds = Array.isArray(p.orderIds) ? p.orderIds.slice(0, 300).map(function(x){ return String(x||'').slice(0, 60); }).filter(Boolean) : null;
      const other = !!p.other;
      const prepay = !!p.prepay;
      if (!cid) { send(res, 200, { ok:false, error:'Need the customer.' }); return; }
      if (prepay && !(orderIds && orderIds.length)) { send(res, 200, { ok:false, error:'Pick the orders this card link prepays.' }); return; }
      if (!(amount >= 50 && amount <= 500000)) { send(res, 200, { ok:false, error:'The amount must be between $0.50 and $5,000.' }); return; }
      if (wantSms && phone.length < 10) { send(res, 200, { ok:false, error:'Need a valid mobile number.' }); return; }
      if (wantEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { send(res, 200, { ok:false, error:'Need a valid email address.' }); return; }
      if (!wantSms && !wantEmail) { send(res, 200, { ok:false, error:'Pick text or email.' }); return; }
      if (!cpConfigured()) { send(res, 200, { ok:false, error:'Card payments are not set up on the hub, so a pay link cannot be sent.' }); return; }
      let pre = null;
      if (prepay) {
        try { pre = prepayPlan ? prepayPlan(cid, orderIds) : { refused: 'this hub cannot make a prepay link' }; } catch (e) { pre = { refused: 'the hub could not work the amount out (' + String((e && e.message) || e).slice(0, 120) + ')' }; }
        if (!pre || pre.refused) { send(res, 200, { ok:false, error:'No card link was sent: ' + ((pre && pre.refused) || 'the hub could not work the amount out') + '.' }); return; }
        if (pre.total !== amount || pre.fee !== fee) { send(res, 200, { ok:false, error:'No card link was sent: this tablet asked $' + (amount/100).toFixed(2) + ' but the hub works it out at $' + (pre.total/100).toFixed(2) + (pre.fee ? ' (with the $' + (pre.fee/100).toFixed(2) + ' card fee)' : '') + ' — let the tablet catch up with the hub, then try again.' }); return; }
        if (wantSms && !wantEmail && smsConfigured() && isOptedOut(phone)) { send(res, 200, { ok:false, sms:'optout', error:'No card link was made: that number replied STOP, so it cannot be texted.' }); return; }
      }
      const ld = linkDoors(req, cid, wantSms, phone, wantEmail, email);
      if (ld.refused) { send(res, 200, { ok:false, error:'No ' + (prepay ? 'card' : 'pay') + ' link was made: ' + ld.refused + '.' }); return; }
      const now = Date.now();
      PAYLINKS.forEach(function(x){ if (x.cid===cid && x.status==='sent' && !!x.prepay===prepay) { x.status='superseded'; x.supersededAt=now; } });
      const k = 'pl'+now.toString(36)+crypto.randomBytes(9).toString('hex');
      const nums = prepay ? pre.snap.map(function(s){ return s.number || s.id; }) : null;
      const rec = { k:k, cid:cid, name:name, phone:phone, email:email, store:store, amount:amount, fee:fee, desc:(prepay ? ('Prepays order' + (nums.length===1 ? ' ' : 's ') + nums.join(', ')).slice(0,160) : desc), status:'sent', createdAt:now, exp:now+7*24*3600*1000, attempts:0 };
      if (orderIds) { rec.orderIds = orderIds; rec.other = other; }
      if (prepay) { rec.prepay = true; rec.orderIds = pre.snap.map(function(s){ return s.id; }); rec.snap = pre.snap; delete rec.other; }
      PAYLINKS.push(rec); if (PAYLINKS.length > 3000) PAYLINKS = PAYLINKS.slice(-3000); savePaylinks();
      const link = CARDLINK_BASE + '/pay.html?k=' + k;
      const amt = '$' + (amount/100).toFixed(2);
      const numsTxt = prepay ? (nums.length <= 4 ? nums.join(', ') : nums.slice(0, 3).join(', ') + ' and ' + (nums.length - 3) + ' more') : '';
      const msg = prepay ? SHOP.NAME+': ' + (name ? name + ', ' : '') + 'you can prepay ' + amt + ' for your order' + (nums.length===1 ? ' ' : 's ') + numsTxt + ' securely here (expires in 7 days): ' + link + ' - reply STOP to opt out.'
        : SHOP.NAME+': ' + (name ? name + ', ' : '') + (orderIds ? 'you can pay ' + amt + ' toward your account' : 'your balance is ' + amt) + '. Pay it securely here (expires in 7 days): ' + link + ' - reply STOP to opt out.';
      const out = { ok:true, link:link, k:k }, jobs = [];
      const tdWhy = (wantSms && smsConfigured() && !isOptedOut(phone) && textDoor) ? textDoor(req, cid, phone) : null;
      if (wantSms) {
        if (!smsConfigured())      out.sms = 'simulated';
        else if (isOptedOut(phone)) out.sms = 'optout';
        else if (tdWhy) out.sms = tdWhy;
        else jobs.push(smsGatedSend(phone, msg).then(function(r){ out.sms = (prepay && r && r.queued) ? 'queued' : (r&&r.ok) ? 'sent' : ((r&&r.error)||'not sent'); }));
      }
      if (wantEmail) {
        if (!emailConfigured()) out.email = 'not-set-up';
        else if (ld.email) out.email = ld.email;
        else jobs.push(sendEmail({ to:[email], subject:(prepay ? 'Prepay your order' + (nums.length===1 ? '' : 's') : 'Pay your balance') + ' — '+SHOP.NAME, html:payLinkEmailHtml(name, link, amount, !!orderIds, nums) })
          .then(function(r){ out.email = (r&&r.ok) ? 'sent' : ((r&&r.error)||'not sent'); }));
      }
      Promise.all(jobs).then(function(){ send(res, 200, out); });
    });
    return;
  }
  function readDBCurrent(){
    const raw = readDB();
    return (raw && raw.db && raw.__meta && (raw.__meta.rev || 0) >= rev) ? raw : null;
  }
  function paylinkStale(rec){
    try { const raw = readDBCurrent(); const db = raw && raw.db;
      if (!db) { console.log('  ⚠ paylink: could not read the CURRENT database — refusing the link rather than risk a double charge'); return true; }
      const oids = {}; (db.orders||[]).forEach(function(o){ if (o && o.customerId===rec.cid) oids[o.id]=1; });
      return (db.payments||[]).some(function(pm){ return pm && (Number(pm.amount)||0) > 0 && (+pm.date||0) > rec.createdAt
        && String(pm.ref||pm.txn||'') !== String(rec.ref||'~') && (pm.customerId===rec.cid || (pm.orderId && oids[pm.orderId])); });
    } catch (e) { console.log('  ⚠ paylink: the balance guard could not run (' + ((e && e.message) || e) + ') — refusing the link rather than risk a double charge'); onFault('the pay link balance guard (every pay link is refused until it runs)', e); return true; }    
  }
