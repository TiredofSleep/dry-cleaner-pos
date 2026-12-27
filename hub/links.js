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
/* @card @money @fold — is a link still good, and what it may pay (src/links/02-prepay.js) */
  /* @money @card @switch — is a prepay link out of date */
  function prepayOutOfDate(rec){ try { return typeof prepayStale !== 'function' || prepayStale(rec) !== false; } catch (e) { console.log('  ⚠ paylink: the prepay guard threw (' + ((e && e.message) || e) + ') — refusing the link'); onFault('the prepay link guard (every prepay link is refused until it runs)', e); return true; } }
  /* @money @card @portal — why a pay link cannot be paid now */
  function paylinkProblem(rec){
    if (!rec) return 'This link is not valid.';
    if (rec.status==='paid') return rec.prepay ? ((rec.snap||[]).length > 1 ? 'These orders are already prepaid — thank you!' : 'This order is already prepaid — thank you!') : 'This balance is already paid — thank you!';
    if (rec.status==='superseded' || rec.status==='cancelled') return 'This link was replaced by a newer one. Please use the most recent link we sent, or call us.';
    if (rec.status==='shop') return 'This link was turned off because a card was run for this at the shop. Nothing was charged here. If you still need to pay, please call us and we\'ll send a new link.';
    if (rec.status==='locked') return LINK_LOCKED;
    if (Date.now() > (rec.exp||0)) return 'This link has expired. Please call us and we\'ll send a new one.';
    if (rec.inflight && Date.now() - rec.inflight < 120000) return 'Your payment is already going through — please wait a moment.';
    if (typeof readerBusyFor === 'function' && readerBusyFor(rec.cid, rec.orderIds || [])) return 'This is being paid at the shop right now, so this link can\'t be used. Nothing was charged.';
    if (rec.prepay) { if (rec.status==='stale' || prepayOutOfDate(rec)) { if (rec.status!=='stale') { rec.status='stale'; rec.staleAt=Date.now(); savePaylinks(); } return 'This link is out of date — please call us. Nothing was charged.'; } return ''; }
    if (rec.status==='stale' || paylinkStale(rec)) { if (rec.status!=='stale') { rec.status='stale'; savePaylinks(); } return 'Your balance changed since this link was sent, so it can\'t be paid here. Nothing was charged — please call us and we\'ll send an updated link.'; }
    return '';
  }
  if (u.indexOf('/api/paylink/info') === 0 && req.method === 'GET') {
    if (!trackRateOk(req)) { send(res, 429, { ok:false, error:'Too many requests - please wait a minute.' }); return; }
    var pq; try { pq = new URL(u, 'http://h').searchParams; } catch(e){ pq = null; }
    var prec = PAYLINKS.filter(function(x){ return x.k === (pq ? String(pq.get('k')||'') : ''); })[0];
    var pbad = paylinkProblem(prec);
    if (pbad) { send(res, 200, { ok:false, error:pbad, paid:!!(prec && prec.status==='paid') }); return; }
    var phost = cpHostOf(cpForStore(prec.store));
    var pcss = 'body{margin:0;font-family:-apple-system,Segoe UI,Arial,sans-serif}input{width:100%;box-sizing:border-box;font-size:17px;padding:13px;border:1px solid #cfd8e3;border-radius:10px;margin:4px 0;-webkit-appearance:none}';
    var pout = { ok:true, name: prec.name||'', amount: prec.amount, fee: prec.fee||0, desc: prec.desc||'', tokenizer: 'https://'+phost+'/itoke/ajax-tokenizer.html?usecvv=true&cardnumbernumericonly=true&formatinput=true&enhancedresponse=true&tokenizewheninactive=true&inactivityto=800&css='+encodeURIComponent(pcss) };
    if (prec.prepay) { pout.prepay = true; pout.orders = (prec.snap||[]).map(function(s){ return String(s.number || ''); }); }
    send(res, 200, pout);
    return;
  }
  if (u === '/api/paylink/submit' && req.method === 'POST') {
    if (!trackRateOk(req)) { send(res, 429, { ok:false, error:'Too many requests - please wait a minute.' }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => {
      let p={}; try { p = JSON.parse(body||'{}'); } catch(e){}
      const rec = PAYLINKS.filter(function(x){ return x.k === String(p.k||''); })[0];
      const token=String(p.token||'').slice(0,120), expiry=String(p.expiry||'').replace(/\D/g,'').slice(0,4), postal=String(p.postal||'').replace(/\D/g,'').slice(0,5);
      const bad = paylinkProblem(rec);
      if (bad) { send(res, 200, { ok:false, error:bad, paid:!!(rec && rec.status==='paid') }); return; }
      if (!token) { send(res, 200, { ok:false, error:'No card was entered.' }); return; }
      if (looksLikePan(token)) { send(res, 200, { ok:false, error:NOT_A_TOKEN }); return; }
      if (expiry.length !== 4) { send(res, 200, { ok:false, error:'Please enter the expiration as MM/YY.' }); return; }
      if (!p.consent) { send(res, 200, { ok:false, error:'Please check the box to authorize this payment.' }); return; }
      if (rec.inflight && Date.now() - rec.inflight < 120000) { send(res, 200, { ok:false, error:'Your payment is already going through — please wait a moment.' }); return; }
      rec.inflight = Date.now(); rec.attempts = (rec.attempts||0) + 1; savePaylinks();
      const opts = { store: rec.store, expiry: expiry, ecomind: 'E', idem: 'paylink|' + rec.k, cid: rec.cid };
      if (postal.length === 5) opts.postal = postal;
      cpAuthCapture(token, rec.amount, opts).then(function(r){
        rec.inflight = 0;
        cardLog('paylink', 'pay link', { store: rec.store }, r, { amount: rec.amount, cid: rec.cid, via: 'link' });
        if (r && r.status === 'approved') {
          rec.status='paid'; rec.paidAt=Date.now(); rec.ref=String(r.ref||r.retref||''); rec.auth=String(r.auth||''); rec.last4=String(r.last4||cpLast4(token)); rec.brand=String(r.brand||'Card'); rec.consentAt=Date.now();
          savePaylinks();
          let booked = null;
          if (rec.prepay && typeof onPaid === 'function') { try { booked = onPaid(rec) || null; } catch (e) { console.log('  💳🚨 paylink: a paid prepay link could not be booked by the hub (' + ((e && e.message) || e) + ') — ref ' + rec.ref); onFault('booking a paid prepay link (ref ' + String(rec.ref || '?').slice(0, 40) + ') — the money was taken', e); } }    
          const ans = { ok:true, amount: rec.amount, last4: rec.last4 }; if (rec.prepay) ans.booked = booked || 'pending';
          send(res, 200, ans); return;
        }
        if (r && (r.status === 'declined' || r.short)) { rec.declines = (rec.declines||0) + 1; if (rec.declines >= LINK_DECLINES_MAX) { rec.status = 'locked'; rec.lockedAt = Date.now(); } }
        savePaylinks();
        const unclear = !!(r && (r.status === 'unknown' || r.idempotentRefusal)), held = !!(r && r.cardHeld);
        send(res, 200, { ok:false, error: unclear ? 'We could not confirm whether your card was charged. Please do NOT pay again — call the shop and we will check it for you.' : held ? 'We could not take this payment just now — a recent payment on your account is still being confirmed. Nothing was charged. Please call the shop.' : (r && r.status === 'declined') ? (rec.status === 'locked' ? 'Your card was declined. ' + LINK_LOCKED : 'Your card was declined. Nothing was charged — you can try another card.') : (r && r.safeRetry && !r.short) ? 'Your card was not charged. You can try again, or call the shop.'
          : ((r && r.message) || 'We could not reach the card processor. Nothing was charged — please try again in a minute.') + ((r && r.short && rec.status === 'locked') ? ' ' + LINK_LOCKED : '') });
      }).catch(function(){ rec.inflight = 0; savePaylinks(); send(res, 200, { ok:false, error:'We could not confirm whether your card was charged. Please do NOT pay again — call the shop and we will check it for you.' }); });
    });
    return;
  }
  if (u === '/api/paylink/pending' && req.method === 'GET') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    send(res, 200, { ok:true, paid: PAYLINKS.filter(function(r){ return r.status==='paid' && !r.resolved && !r.prepay; }).slice(-100).map(function(r){ return { k:r.k, cid:r.cid, amount:r.amount, fee:r.fee||0, ref:r.ref, auth:r.auth, last4:r.last4, brand:r.brand, store:r.store, paidAt:r.paidAt, desc:r.desc||'', orderIds:r.orderIds||null, other:!!r.other }; }) });
    return;
  }
  if (u === '/api/paylink/resolve' && req.method === 'POST') {
    if (!reqKeyOk(req)) { send(res, 401, { ok:false, error:keyErr() }); return; }
    let body=''; req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => { let p={}; try { p = JSON.parse(body||'{}'); } catch(e){} const r=PAYLINKS.filter(function(x){ return x.k===p.k; })[0]; if (r) { r.resolved=true; r.resolvedAt=Date.now(); savePaylinks(); } send(res, 200, { ok:true }); });
    return;
  }

    return false;
  }
  return { LINK_DECLINES_MAX: LINK_DECLINES_MAX, linkRoute: linkRoute, cardLinkEmailHtml: cardLinkEmailHtml, payLinkEmailHtml: payLinkEmailHtml, CARDLINK_BASE: CARDLINK_BASE, links: function () { return { card: CARDLINKS, pay: PAYLINKS }; }, saveCardlinks: saveCardlinks, savePaylinks: savePaylinks };
}
const SHOP = require('../core/shop');
const STORES = require('../core/stores');
const nodeFs = require('fs'), nodePath = require('path'), nodeCrypto = require('crypto');
const PAYLINK_LEASE_MS = 120000;
/* @card @portal — o */
function linksFor(o) {
  const send = o.send, now = o.now || Date.now, orderIds = Object.create(null), lease = Object.create(null);
  const deviceOf = function (req) { const t = String((req.headers && (req.headers['x-dcpos-token'] || req.headers['x-dcpos-key'])) || ''); return t && o.hub.allowedDevice ? o.hub.allowedDevice(t) : null; };
  let k = null;
  /* @card @money @error */
  const fault = function (where, e, money) { if (typeof o.onFault !== 'function') return; try { o.onFault(where, e, money !== false); } catch (_) {} };
  /* @card @storage */
  const writeAtomic = function (file, text) { try { writeAtomic0(file, text); } catch (e) { fault('saving ' + nodePath.basename(String(file)) + ' (the card and pay links\' own file)', e, true); throw e; } };
  /* @card @storage — the write itself */
  const writeAtomic0 = function (file, text) {
    let t = text;
    if (k && /card-links\.json$/.test(file)) { vaultLinks(); t = JSON.stringify(k.links().card); }
    if (k && /pay-links\.json$/.test(file)) { k.links().pay.forEach(function (r) { if (r.status === 'paid' && !r.orderid && orderIds[r.k]) r.orderid = orderIds[r.k]; }); t = JSON.stringify(k.links().pay); }
    nodeFs.mkdirSync(nodePath.dirname(file), { recursive: true });
    const tmp = file + '.tmp'; nodeFs.writeFileSync(tmp, t, { mode: 0o600 }); nodeFs.renameSync(tmp, file);
  };
  /* @card — every completed card link whose token is still in memory */
  function vaultLinks() {
    let n = 0;
    (k.links().card || []).forEach(function (r) {
      if (!r || !r.token) return; n++;
      if (r.resolved) { delete r.token; return; }
      const id = String(r.k || '').replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 64); if (!id) { delete r.token; return; }
      if (!o.vault.has(id) && !o.vault.put(id, { token: r.token, exp: r.exp2 || '', custId: r.cid || '', store: r.store == null ? '' : r.store })) {
        r.vaultFailed = true; delete r.token; if (o.notify) o.notify({ kind: 'card-link-lost', note: 'a card a customer added by link could not be kept (the vault did not write) — ask them for a new link' }); return; }
      r.cardId = id; delete r.token;
      const cf = o.cardsFold(); if (cf.byId.has(id)) return;
      const e4 = String(r.exp2 || '').replace(/\D/g, ''), p = { custId: String(r.cid || '').slice(0, 64), cardId: id, brand: String(r.brand || 'Card').slice(0, 20), last4: String(r.last4 || '').replace(/\D/g, '').slice(-4),
        exp: e4.length === 4 ? e4.slice(0, 2) + '/' + e4.slice(2) : '', addedBy: 'customer (by link)', addedAt: r.completedAt || now(), verifiedAt: r.completedAt || now(), consentAt: r.consentAt || now(), default: !((cf.byCust[r.cid] || []).length), via: 'link' };
      if (r.store != null && r.store !== '') p.store = String(r.store).slice(0, 8);
      try { o.record('card.added', p.custId, p); } catch (e) { if (o.notify) o.notify({ kind: 'card-link', note: 'a card added by link is in the vault but its record was refused: ' + e.message }); }
    });
    return n;
  }
  /* @money @collections */
  const readDB = function () {
    const money = aggNow('money'), till = aggNow('till'), orders = aggNow('orders').orders;
    const preCharges = new Set(); (k ? k.links().pay : []).forEach(function (r) { if (r && r.prepay && r.booked === 'prepaid') preCharges.add(cpOrderOf(r)); });
    const pays = money.payments.filter(function (p) { return !(p.cp && p.cp.orderid && preCharges.has(String(p.cp.orderid))); }).map(function (p) { return { customerId: p.custId, orderId: p.orderId || null, amount: p.cents / 100, date: p.at, ref: (p.cp && p.cp.retref) || '' }; })
      .concat((till.rows || []).map(function (r) { return { customerId: r.custId || '', orderId: r.orderId || null, amount: (r.cents || 0) / 100, date: r.at || 0, ref: r.ref || '' }; }));
    return { db: { orders: orders.map(function (x) { return { id: x.id, customerId: x.custId }; }), payments: pays }, __meta: { rev: 0 } };
  };
  const prepayM = require('../core/prepay'), moneyM = require('../aggregates/money');
  const unheld = Object.create(null), told = Object.create(null), later = Object.create(null), whyNot = Object.create(null);    
  let busy = false, sweptAt = null, laterTimer = null, foldMemo = null;
  const LINK_WATCH_MS = 45 * 24 * 3600 * 1000;
  /* @hub @fold — the hub's facts for a reader */
  function hubFacts() { return typeof o.hub.facts === 'function' ? o.hub.facts() : o.hub.master; }
  /* @hub @fold — one aggregate as the hub holds it now */
  function aggNow(agg) { return o.hub.view ? o.hub.view(agg) : require('../aggregates/' + agg).fold(hubFacts()); }
  /* @card @money */
  function cpOrderOf(r) { return String((r && (r.orderid || orderIds[r.k])) || ('PL' + (r && r.k))).slice(0, 24); }
  /* @money @card @fold — what the card link reads */
  function linkFolds() {
    if (o.hub.view) { const m = o.hub.view('money'), ov = o.hub.view('orders'), b = o.hub.view('pricebook'); if (!(foldMemo && foldMemo.m === m && foldMemo.ov === ov && foldMemo.b === b)) foldMemo = { m: m, ov: ov, b: b, F: { money: m, orders: ov.orders, book: b } }; return foldMemo.F; }
    const h = o.hub.head; if (h != null && foldMemo && foldMemo.head === h) return foldMemo.F;
    const ev = hubFacts(), F = { money: moneyM.fold(ev), orders: require('../aggregates/orders').fold(ev).orders, book: require('../aggregates/pricebook').fold(ev) }; foldMemo = h != null ? { head: h, F: F } : null; return F;
  }
  /* @money @card @pickup — the card link's plan for these orders on what the hub holds now */
  function prepayPlan(cid, ids, F) { F = F || linkFolds(); const by = Object.create(null); F.orders.forEach(function (x) { by[x.id] = x; }); return prepayM.linkPlan(String(cid || ''), (ids || []).map(function (id) { return by[id] || null; }), F.money, F.orders, F.book.cardFee); }
  /* @money @card @split — the link's plan worked out NOW on its orders as the link made them, each followed into the bags assembly carved off it since */
  function prepayNow(rec, F) { F = F || linkFolds(); return prepayM.linkNow(String(rec.cid || ''), rec.snap || [], F.money, F.orders, F.book.cardFee); }
  /* @money @card — '' when the plan worked out now */
  function prepayMoved(rec, N) {
    const pl = N && N.plan; if (!pl || pl.refused) return (pl && pl.refused) || 'the plan could not be worked out';
    const s0 = rec.snap || []; if (!s0.length || s0.length !== pl.snap.length) return 'the orders on the link changed';
    let tolAll = 0;
    for (let i = 0; i < s0.length; i++) { const a = s0[i], b = pl.snap[i], n = String(b.number || b.id), tol = 2 * ((N.bags && N.bags[i]) || 0); tolAll += tol;
      if (a.id !== b.id) return 'the orders on the link changed';
      if (Math.abs((a.total || 0) - (b.total || 0)) > tol) return 'order ' + n + ' was re-priced';
      if (Math.abs((a.open || 0) - (b.open || 0)) > tol) return 'what order ' + n + ' owes changed';
      if (Math.abs((a.credit || 0) - (b.credit || 0)) > tol) return 'the store credit on order ' + n + ' changed'; }
    const off = Math.abs(pl.total - (Number(rec.amount) || 0));
    if (tolAll ? off > tolAll + 1 : (off !== 0 || pl.fee !== (rec.fee || 0))) return 'it works out at $' + (pl.total / 100).toFixed(2) + ' now, not the link\'s $' + ((Number(rec.amount) || 0) / 100).toFixed(2);
    return '';
  }
  /* @money @card @switch — the guard before any charge */
  function prepayStale(rec) {
    try { const why = prepayMoved(rec, prepayNow(rec)); if (why) console.log('  ⚠ paylink ' + rec.k + ' is out of date: ' + why + ' — nothing charged'); return !!why; }
    catch (e) { console.log('  ⚠ paylink ' + rec.k + ': the guard could not run (' + ((e && e.message) || e) + ') — refused, nothing charged'); fault('the prepay link guard (the link is refused until it runs)', e, true); return true; }
  }
/* @money @card @hub — a paid link goes on the books, once (src/links/03-booking.js) */
  /* @money @fact */
  function badFact(facts) { const reg = require('../core/registry'); for (let i = 0; i < facts.length; i++) { const f = facts[i], d = reg.typeDef(f.type), bad = !d ? 'no such record' : (d.validate ? d.validate(f.payload || {}) : null); if (bad) return 'a ' + f.type + ' would be refused: ' + bad; } return ''; }
  /* @money @fact @hub — every fact in ONE commit of the hub's own station */
  function recordAll(facts, evs) { if (typeof o.recordBatch === 'function') return o.recordBatch(facts, evs); let n = 0; facts.forEach(function (f) { const e = o.record(f.type, f.key, f.payload); if (evs) evs.push(e); n++; }); return n; }
  /* @hub @storage */
  function storeBad() { if (o.hub.persistError && typeof o.hub.retrySave === 'function') { try { o.hub.retrySave(); } catch (e) {} } return !!(o.hub.persistError || o.hub.storeUnreadable || o.hub.readError); }
  /* @hub @storage */
  function allHeld(evs) { if (typeof o.held !== 'function') return true; return (evs || []).length > 0 && evs.every(function (e) { return o.held(e); }); }
  /* @money @card @hub — a paid link the hub has booked */
  function bookedAs(rec, how) { delete whyNot[rec.k]; rec.resolved = true; rec.resolvedAt = now(); rec.bookedByHub = true; rec.booked = how; k.savePaylinks(); }
  /* @money @card @error — a paid prepay link the hub could not book yet */
  function unbooked(rec, why) {
    console.log('  💳🚨 paylink ' + rec.k + ' paid but not booked yet: ' + why);
    whyNot[rec.k] = String(why || '').slice(0, 200);
    if (told[rec.k]) return; told[rec.k] = 1;
    if (o.notify) o.notify({ key: 'paylink-unbooked:' + rec.k, kind: 'paylink-unbooked', note: (rec.name || rec.cid) + ' paid a card link (' + money$(rec.amount) + ', ref ' + (rec.ref || '?') + ') but the hub could not book it yet (' + why + '). Until it does the orders read unpaid — do NOT take their money again and do NOT charge the link again; the hub tries again every 2 minutes and at its next start.' });
  }
  /* @money — cents as a person reads them */
  function money$(c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); }
  /* @money @card @credit @fact — the link's facts as it was CHARGED */
  function snapFacts(rec, cid) {
    const out = [];
    (rec.snap || []).forEach(function (s) { if ((s.credit || 0) > 0) out.push({ type: 'credit.earmarked', key: cid, payload: { custId: cid, orderId: String(s.id), cents: s.credit } }); });
    (rec.snap || []).forEach(function (s) { if ((s.open || 0) > 0) out.push({ type: 'payment.taken', key: cid, payload: { custId: cid, cents: s.open, method: 'card', orderId: String(s.id), prepay: true, full: true } }); });
    return out;
  }
  /* @money @card @credit @hub — THE HUB BOOKS A PAID PREPAY LINK, once */
  function bookPrepay(rec) {
    if (!rec || !rec.prepay || rec.status !== 'paid' || rec.resolved) return null;
    const u = unheld[rec.k];
    if (u) {
      if (!allHeld(u.evs) && typeof o.reoffer === 'function' && !storeBad()) { try { o.reoffer(); } catch (e) {} }
      if (!allHeld(u.evs)) return 'pending';
      delete unheld[rec.k]; return booked(rec, u.how, u.why);
    }
    if (storeBad()) { unbooked(rec, 'the hub\'s store refuses writes'); return 'pending'; }
    const cid = String(rec.cid || '').slice(0, 64), cpo = cpOrderOf(rec), st = (rec.store == null || rec.store === '') ? null : String(rec.store).slice(0, 8);
    const cp = { orderid: cpo, retref: String(rec.ref || '').slice(0, 40), last4: String(rec.last4 || '').replace(/\D/g, '').slice(-4) };
    if (rec.brand) cp.brand = String(rec.brand).slice(0, 20); if (rec.auth) cp.auth = String(rec.auth).slice(0, 40); if (st) cp.store = st;
    let F = null, facts = null, why = '';
    try { F = linkFolds(); } catch (e) { why = 'the hub could not read what it holds (' + String((e && e.message) || e).slice(0, 120) + ')'; }
    if (F && F.money.payments.some(function (p) { return p.cp && String(p.cp.orderid) === cpo; })) { bookedAs(rec, 'already'); return 'already'; }
    if (F) {
      try {
        const snap = rec.snap || [], cr = snap.reduce(function (t, s) { return t + (s.credit || 0); }, 0), open = snap.reduce(function (t, s) { return t + (s.open || 0); }, 0);
        why = prepayMoved(rec, prepayNow(rec, F));
        if (!why && open + (rec.fee || 0) !== Math.round(Number(rec.amount) || 0)) why = 'the link\'s own record does not add up';
        if (!why && cr > prepayM.creditFree(cid, F.money, F.orders)) why = 'the store credit it counted on was spent';
        if (!why) {
          facts = snapFacts(rec, cid);
          facts.forEach(function (f) { if (f.type !== 'payment.taken') return; f.payload.cp = Object.assign({}, cp); f.payload.note = 'Prepaid by card link'; if (st) f.payload.store = st; });
          if ((rec.fee || 0) > 0) {
            facts.push({ type: 'charge.posted', key: cid, payload: { custId: cid, cents: rec.fee, what: String((F.book.cardFee && F.book.cardFee.label) || 'Card fee').slice(0, 80) } });
            const fp = { custId: cid, cents: rec.fee, method: 'card', cp: Object.assign({}, cp) }; if (st) fp.store = st; facts.push({ type: 'payment.taken', key: cid, payload: fp });
          }
          facts = moneyM.oneChargeFacts(facts);
          const bad = badFact(facts); if (bad) { why = bad; facts = null; }
        }
      } catch (e) { why = 'the plan could not be worked out (' + String((e && e.message) || e).slice(0, 120) + ')'; facts = null; }
    }
    const loud = !facts, amt = money$(rec.amount);
    if (loud) {
      const pay = { custId: cid, cents: Math.round(Number(rec.amount) || 0), method: 'card', ar: true, note: 'Paid by link — NEEDS ALLOCATION', cp: Object.assign({}, cp) }; if (st) pay.store = st;
      const detail = (rec.name || cid) + ' prepaid ' + amt + ' by card link (ref ' + (rec.ref || '?') + ', CardPointe order ' + cpo + ') for ' + ((rec.snap || []).map(function (s) { return s.number || s.id; }).join(', ') || 'their orders') + ', but ' + why + '. The money is booked on their account; apply it to the right orders by hand — no "prepaid" text was sent.';
      facts = [{ type: 'payment.taken', key: cid, payload: pay }, { type: 'money.logged', key: cid, payload: { title: '⚠ PAID BY LINK — NEEDS ALLOCATION', detail: detail.slice(0, 600), custId: cid, alarm: true } }];
      const bad2 = badFact(facts);
      if (bad2) { unbooked(rec, 'it could not be booked at all (' + bad2 + ') — record it by hand from pay-links.json'); return 'pending'; }
    }
    const how = loud ? 'needs-allocation' : 'prepaid', evs = [];
    try { recordAll(facts, evs); }
    catch (e) { if (evs.length) unheld[rec.k] = { evs: evs, how: how, why: why }; unbooked(rec, 'its records were refused (' + String((e && e.message) || e).slice(0, 120) + ')' + (evs.length ? ' — only ' + evs.length + ' of ' + facts.length + ' were written: a person must check the customer\'s money' : '')); return 'pending'; }
    if (!allHeld(evs)) { unheld[rec.k] = { evs: evs, how: how, why: why }; unbooked(rec, 'the hub\'s store did not take its records'); return 'pending'; }
    return booked(rec, how, why);
  }
  /* @money @card @sms @hub — a prepay link's records HELD by the hub */
  function booked(rec, how, why) {
    bookedAs(rec, how);
    if (told[rec.k] && o.notify) o.notify({ key: 'paylink-unbooked:' + rec.k, kind: 'paylink-unbooked', note: (rec.name || rec.cid) + '\'s card link (' + money$(rec.amount) + ', ref ' + (rec.ref || '?') + ') is booked now (' + how + ') — nothing more to do for it.' });
    if (how === 'needs-allocation') { if (o.notify) o.notify({ key: 'paylink-needs-allocation:' + rec.k, kind: 'paylink-needs-allocation', note: (rec.name || rec.cid) + ' prepaid ' + money$(rec.amount) + ' by card link but ' + why + ' — booked on the account as NEEDS ALLOCATION; no "prepaid" text was sent' }); return how; }
    try { converge([rec]); } catch (e) { console.log('  💳 paylink ' + rec.k + ': the bags could not be carried yet (' + ((e && e.message) || e) + ') — the 2-minute tick tries again'); fault('carrying a card link\'s money onto its bags', e, true); }
    try { prepaidText(rec); } catch (e) { console.log('  📲 paylink ' + rec.k + ': the prepaid text could not go (' + ((e && e.message) || e) + ')'); fault('the "your order has been prepaid" text', e, false); }
    return 'prepaid';
  }
  /* @hub @card — the prepay links the hub booked as the prepay in the last 45 days */
  function recentBooked() { const t = now(); return k.links().pay.filter(function (r) { return r && r.prepay && r.booked === 'prepaid' && t - (r.resolvedAt || 0) < LINK_WATCH_MS; }); }
  /* @money @order — how much is held on an order that has bags to give it to */
  function holds(money, id) { const x = (money.orders || {})[id], em = (money.earmarks || {})[id]; return !!((x && x.deposit > 0) || (em && em.cents - em.drawn > 0)); }
  /* @money @split @card @credit @hub — the hub carries what it booked onto the bags assembly made */
  function converge(recs, opts) {
    opts = opts || {}; if (storeBad()) return 0;
    const list = (recs || recentBooked()).filter(function (r) { return r && r.prepay && r.booked === 'prepaid'; }); if (!list.length) return 0;
    let made = 0, F = null, dirty = false;
    for (let round = 0; round < 4; round++) {
      F = linkFolds(); const by = Object.create(null), facts = [], done = Object.create(null); F.orders.forEach(function (x) { by[x.id] = x; });
      list.forEach(function (rec) { (rec.snap || []).forEach(function (s) {
        const o0 = by[s.id]; if (!o0) return;
        const fam = prepayM.linkFamily(o0, by, s.kids || 0), ids = fam.map(function (x) { return x.id; });
        if (ids.some(function (id) { return (rec.fam || []).indexOf(id) < 0; })) { rec.fam = Array.from(new Set((rec.fam || []).concat(ids))).slice(0, 200); dirty = true; }
        fam.forEach(function (m) {
          if (done[m.id] || m.voided || !holds(F.money, m.id)) return;
          const kidIds = m.id === o0.id ? (m.childOrders || []).slice(s.kids || 0) : (m.childOrders || []); if (!kidIds.length) return;
          const split = m.status === 'split'; if (opts.splitOnly && !split) return;
          const f = prepayM.carryPlan(m, kidIds.map(function (id) { return by[id]; }).filter(Boolean), F.money, split); if (!f.length) return;
          done[m.id] = true; f.forEach(function (x) { facts.push(x); });
        });
      }); });
      if (!facts.length) break;
      const bad = badFact(facts); if (bad) { if (o.notify) o.notify({ key: 'paylink-carry:' + bad.slice(0, 60), kind: 'paylink-carry', note: 'A card link\'s money could not follow its clothes into their bags (' + bad + ') — check the bags of ' + list.map(function (r) { return (r.snap || []).map(function (s) { return s.number || s.id; }).join(', '); }).join('; ') + ' before they are handed over.' }); break; }
      const evs = []; try { recordAll(facts, evs); } catch (e) { console.log('  💳 paylink: the bags could not be carried (' + ((e && e.message) || e) + ')'); fault('carrying a card link\'s money onto its bags', e, true); break; }
      made += facts.length; if (!allHeld(evs)) break;
    }
    try { overpaid(list, made ? linkFolds() : F); } catch (e) { console.log('  💳 paylink: the paid-twice check stopped: ' + ((e && e.message) || e)); fault('the card link paid-twice check', e, true); }
    if (dirty) { try { k.savePaylinks(); } catch (e) {} }
    return made;
  }
  /* @money @ar */
  function billSums(F) { const s = Object.create(null); (F.money.charges || []).forEach(function (c) { if (c && c.orderId && !c.voided) s[c.orderId] = (s[c.orderId] || 0) + c.cents; }); (F.money.adjustments || []).forEach(function (a) { if (a && a.orderId) s[a.orderId] = (s[a.orderId] || 0) - a.cents; }); return s; }
  /* @money @card @ar @audit */
  function billedToo(rec, F, by, sums) {
    const out = []; if (!F || !rec || !rec.prepay) return out; sums = sums || billSums(F);
    (rec.snap || []).forEach(function (s) { const o0 = by[s.id]; if (!o0) return; const fam = prepayM.linkFamily(o0, by, s.kids || 0); if (fam.some(function (x) { return x.voided; }) || !fam.some(function (x) { return x.status === 'pickedup'; })) return;
      let dep = 0, price = 0, ch = 0, got = 0; fam.forEach(function (x) { const m = (F.money.orders || {})[x.id] || {}; ch += sums[x.id] || 0; dep += m.deposit || 0; got += Math.max(0, (m.paid || 0) - (m.deposit || 0)) + (m.drawn || 0); price += x.total || 0; }); if (!(dep > 0)) return;
      const over = Math.min(ch - got, dep, ch + dep - price); if (over > 2 * fam.length) out.push({ id: s.id, number: s.number || s.id, cents: over }); });
    return out; }
  /* @money @card @audit — a booked link's order */
  function overpaid(list, F) {
    if (!F) return; const by = Object.create(null); F.orders.forEach(function (x) { by[x.id] = x; }); let dirty = false;
    const sums = billSums(F); list.forEach(function (rec) { billedToo(rec, F, by, sums).forEach(function (b) { if ((rec.billTold || []).indexOf(b.id) >= 0) return; rec.billTold = (rec.billTold || []).concat([b.id]); rec.billAt = Object.assign({}, rec.billAt || {}); rec.billAt[b.id] = Date.now(); dirty = true;
      if (o.notify) o.notify({ key: 'paylink-billed:' + rec.k + ':' + b.id, kind: 'paylink-billed', note: 'Order ' + b.number + ' (' + (rec.name || rec.cid) + ') was paid by card link (' + money$(rec.amount) + ', ref ' + (rec.ref || '?') + ') and was ALSO put on their account by a tablet that had not caught up, so the account still asks for ' + money$(b.cents) + ' they already paid. Do NOT collect it again. The owner takes ' + money$(b.cents) + ' off the balance (the customer → 💳 Credit account, Type: Adjustment — not "Payment received") and clears it from the chase list if it is there. Software changed nothing.' }); }); });
    list.forEach(function (rec) { (rec.snap || []).forEach(function (s) {
      const o0 = by[s.id]; if (!o0 || (rec.overTold || []).indexOf(s.id) >= 0) return;
      const fam = prepayM.linkFamily(o0, by, s.kids || 0); if (fam.some(function (x) { return x.voided; })) return;
      let held = 0, price = 0; fam.forEach(function (x) { const m = (F.money.orders || {})[x.id] || {}; held += (m.paid || 0) + (m.credit || 0) + (m.forgiven || 0) + (m.roundDown || 0) - (m.roundUp || 0); price += x.total || 0; });
      if (held - price <= 2 * fam.length) return;
      rec.overTold = (rec.overTold || []).concat([s.id]); dirty = true;
      if (o.notify) o.notify({ key: 'paylink-overpaid:' + rec.k + ':' + s.id, kind: 'paylink-overpaid', note: 'Order ' + (s.number || s.id) + ' (' + (rec.name || rec.cid) + ') was prepaid by card link (' + money$(rec.amount) + ', ref ' + (rec.ref || '?') + ') and now holds ' + money$(held) + ' against a price of ' + money$(price) + ' — paid AGAIN at a counter that had not heard of the link, or its price lowered after it was paid. The extra ' + money$(held - price) + ' is theirs: give it back, or keep it as store credit if they say so. Software changed nothing.' });
    }); });
    if (dirty) { try { k.savePaylinks(); } catch (e) {} }
  }
  /* @hub @sync @card — after a tablet's facts land */
  /* @money @split @card @sync — a tablet's facts landed */
  function afterReceive(b, ans) {
    if (!o.cardsOn() || !b || b.station === 'hub-services' || !Array.isArray(b.events)) return false;
    const recent = recentBooked(); if (!recent.length) return false;
    const watch = Object.create(null); recent.forEach(function (r) { (r.snap || []).map(function (s) { return s.id; }).concat(r.fam || []).forEach(function (id) { (watch[id] = watch[id] || []).push(r); }); });
    const ok = Object.create(null); ((ans && ans.eventAcks) || []).forEach(function (a) { if (a && a.ok) ok[a.id] = 1; });
    let hit = false;
    b.events.forEach(function (e) { const p = (e && e.payload) || {}; if (!e || !ok[e.id] || (e.type !== 'order.bagged' && e.type !== 'order.pickedup') || !watch[p.orderId]) return; watch[p.orderId].forEach(function (r) { later[r.k] = 1; hit = true; }); });
    if (hit && !laterTimer) { laterTimer = setTimeout(function () { laterTimer = null; try { lookAgain(); } catch (e) { console.log('  💳 the card link\'s look at its bags stopped: ' + ((e && e.message) || e)); fault('the card link\'s look at its bags', e, true); } }, o.carryDelayMs != null ? o.carryDelayMs : 15000); if (laterTimer.unref) laterTimer.unref(); }
    return hit;
  }
  /* @money @split @card — the links set aside by afterReceive, looked at now */
  function lookAgain() {
    if (busy || !o.cardsOn()) return 0; const recs = recentBooked().filter(function (r) { return later[r.k]; }); recs.forEach(function (r) { delete later[r.k]; });
    if (!recs.length) return 0; busy = true; try { return converge(recs, { splitOnly: true }); } finally { busy = false; }
  }
  /* @card @money @hub — every 2 minutes */
  function tick() {
    if (!o.cardsOn() || busy) return { booked: 0, carried: 0 };
    let n = 0, c = 0;
    k.links().pay.filter(function (r) { return r && r.prepay && r.status === 'paid' && !r.resolved; }).forEach(function (r) { try { const how = bookPrepay(r); if (how && how !== 'pending') n++; } catch (e) { console.log('  💳🚨 paylink ' + r.k + ' could not be booked: ' + ((e && e.message) || e)); fault('booking a paid prepay link (ref ' + String(r.ref || '?').slice(0, 40) + ') — the money was taken', e, true); } });
    c += lookAgain();
    let s = 0;
    if (o.hub.head !== sweptAt) { busy = true; try { c += converge(null, { splitOnly: true }); sweptAt = o.hub.head; s = moneyLeftOnSplit(); } finally { busy = false; } }
    return { booked: n, carried: c, stranded: s };
  }
  /* @money @split @audit @credit — a drop-off that is all bags still holding prepaid money or credit while a recent bag of it owes */
  function moneyLeftOnSplit() {
    const F = linkFolds(), by = Object.create(null), t = now(); let n = 0, young = false; F.orders.forEach(function (x) { by[x.id] = x; });
    F.orders.forEach(function (p) {
      if (p.status !== 'split' || p.voided || !(p.childOrders || []).length || told['split:' + p.id] || !holds(F.money, p.id)) return;
      const kids = p.childOrders.map(function (id) { return by[id]; }).filter(function (x) { return x && !x.voided && x.status !== 'pickedup'; }); if (!kids.length) return;
      const newest = Math.max.apply(null, kids.map(function (x) { return x.assembledAt || 0; }));
      if (!newest || t - newest > 2 * 864e5) return; if (t - newest < 120000) { young = true; return; }
      const owe = kids.filter(function (x) { return prepayM.orderOpen(x, F.money) > 2; }); if (!owe.length) return;
      told['split:' + p.id] = 1; n++;
      const x = (F.money.orders || {})[p.id] || {}, em = (F.money.earmarks || {})[p.id], cr = em ? em.cents - em.drawn : 0;
      if (o.notify) o.notify({ key: 'money-stranded:' + p.id, kind: 'money-stranded', note: 'Order ' + p.number + ' is all bags now, but ' + [x.deposit > 0 ? money$(x.deposit) + ' of prepaid money' : '', cr > 0 ? money$(cr) + ' of store credit' : ''].filter(Boolean).join(' and ') + ' still sit on it while ' + owe.map(function (b) { return b.number + ' owes ' + money$(prepayM.orderOpen(b, F.money)); }).join(', ') + '. That money was taken already — check those bags before they are handed over, and do NOT take it again.' });
    });
    if (young) sweptAt = null;
    return n;
  }
  /* @card @money @hub */
  function lookedUp(lk, r) {
    if (!k || !r || r.status !== 'approved') return false;
    const rec = k.links().pay.filter(function (x) { return x && x.k === String(lk || ''); })[0];
    if (!rec) { if (o.notify) o.notify({ key: 'paylink-found-missing:' + String(lk).slice(0, 40), kind: 'paylink-found', note: 'A pay link payment CardPointe APPROVED (order ' + String(r.orderid || '?') + ', ref ' + String(r.ref || r.retref || '?') + ') has no link on this hub to book it against — the owner records it from the card log. Do NOT charge the customer again.' }); return false; }
    if (rec.status === 'paid') return false;
    rec.status = 'paid'; rec.paidAt = now(); rec.inflight = 0; rec.ref = String(r.ref || r.retref || ''); rec.auth = String(r.auth || ''); rec.last4 = String(r.last4 || rec.last4 || '').replace(/\D/g, '').slice(-4); rec.brand = String(r.brand || rec.brand || 'Card'); rec.consentAt = rec.consentAt || now(); rec.paidLater = true;
    if (r.orderid) { rec.orderid = String(r.orderid).slice(0, 24); orderIds[rec.k] = rec.orderid; }
    try { k.savePaylinks(); } catch (e) {}
    if (rec.prepay) { try { bookPrepay(rec); } catch (e) { console.log('  💳🚨 paylink ' + rec.k + ' found paid later could not be booked: ' + ((e && e.message) || e)); fault('booking a prepay link found paid later (ref ' + String(rec.ref || '?').slice(0, 40) + ') — the money was taken', e, true); } }
    return true;
  }
  /* @card @money */
  function linkNames(lk, q) { const r = k ? k.links().pay.filter(function (x) { return x && x.k === String(lk || ''); })[0] : null; if (!r || !r.prepay || !q) return false;
    const by = Object.create(null); linkFolds().orders.forEach(function (x) { by[x.id] = x; }); const want = (q.shop || []).concat(q.ar || []).map(String);
    return (r.snap && r.snap.length ? r.snap : (r.orderIds || []).map(function (id) { return { id: id }; })).some(function (s) { const o0 = by[s.id]; return want.indexOf(String(s.id)) >= 0 || (!!o0 && prepayM.linkFamily(o0, by, s.kids || 0).some(function (x) { return want.indexOf(x.id) >= 0; })); }); }
/* @card @money @customer — what the customer's page asks the hub (src/links/04-routes.js) */
  /* @card @hub */
  /* @card @money @customer @audit */
  function counterCard(q) {
    if (!k || !q) return {};
    const t = Date.now(), cids = (q.cids || []).map(String), shop = (q.shop || []).map(String), ar = (q.ar || []).map(String), acct = ar.length > 0 || ['arpay', 'arcollect', 'collect'].indexOf(q.door) >= 0;
    const went = function (r) { return r.status === 'sent' || r.status === 'superseded' || r.status === 'stale'; };
    const live = function (r) { return went(r) && !!r.inflight && t - r.inflight < 120000; };
    const lost = function (r) { let s = ''; try { s = typeof o.payState === 'function' ? String(o.payState(r.k) || '') : ''; } catch (e) { fault('asking the card records about a pay link before a counter card charge', e, true); } return ['inflight', 'open', 'unknown', 'approved'].indexOf(s) >= 0; };
    const fresh = function (r) { return t - (r.paidAt || 0) < 15 * 60 * 1000; };
    const near = k.links().pay.filter(function (r) { return r && ((r.status === 'sent' && t <= (r.exp || 0)) || (went(r) && (live(r) || (t - (r.exp || 0) < 7 * 864e5 && lost(r)))) || (r.status === 'paid' && (fresh(r) || (r.prepay && r.booked === 'prepaid' && t - (r.paidAt || 0) < LINK_WATCH_MS)))); });
    if (!near.length) return {};
    let F = null; const by = Object.create(null);
    if (near.some(function (r) { return r.prepay; })) try { F = linkFolds(); F.orders.forEach(function (x) { by[x.id] = x; }); } catch (e) { F = null; fault('reading the tickets of a pay link before a counter card charge', e, true); }
    const mine = function (r) { return cids.indexOf(String(r.cid || '')) >= 0; };
    const family = function (r) { const seen = Object.create(null), had = Object.create(null); (r.snap || []).forEach(function (s) { if (s) had[s.id] = s.kids || 0; });
      const go = function (id, n, from, root) { id = String(id); if (seen[id]) return; seen[id] = root; if (n < 5 && by[id]) (by[id].childOrders || []).slice(from).concat(by[id].splitInto || []).forEach(function (c) { go(c, n + 1, 0, root); }); };
      (r.orderIds || []).forEach(function (id) { go(id, 0, had[id] || 0, String(id)); }); return seen; };
    const names = function (r) { const f = family(r); return shop.concat(ar).some(function (id) { return f[id]; }); };
    const same = function (r) { return r.prepay ? (names(r) || (!q.whole && mine(r))) : (cids[0] === String(r.cid || '') || (acct && mine(r))); };
    const face = function (r) { return { prepay: !!r.prepay, brand: r.brand || '', last4: r.last4 || '', cents: Number(r.amount) || 0, at: r.paidAt || 0, k: r.k }; };
    const paying = near.filter(function (r) { return went(r) && same(r) && (live(r) || lost(r)); })[0]; if (paying) return { paying: Object.assign(face(paying), live(paying) ? {} : { lost: true }) };
    const owes = function (r) { const f0 = family(r); if (ar.some(function (id) { return f0[id]; })) return false;
      if (typeof q.cents === 'number' && q.cents <= 0) return true;     if (!F || !q.whole || !(q.cents > 0)) return false; const own = Object.create(null); let open = 0; shop.forEach(function (id) { if (f0[id]) own[f0[id]] = 0; });
      Object.keys(f0).forEach(function (id) { const x = by[id]; if (!x || x.voided || own[f0[id]] == null) return; const net = (x.total || 0) - prepayM.orderPaid(x, F.money); own[f0[id]] += x.status === 'pickedup' ? Math.min(0, net) : net; });
      shop.forEach(function (id) { if (!f0[id] && by[id]) open += prepayM.orderOpen(by[id], F.money); }); Object.keys(own).forEach(function (id) { open += Math.max(0, own[id]); }); return q.cents <= open + prepayM.cardFeeCents(F.book.cardFee, open + Math.max(0, q.arCents || 0)); };
    let sums = null; const fixed = function (r, b) { return ((F.money && F.money.adjustments) || []).some(function (a) { return a && !a.orderId && a.kind !== 'rounding' && cids.indexOf(String(a.custId)) >= 0 && a.cents >= b.cents && (r.billAt || {})[b.id] && (a.at || 0) > r.billAt[b.id]; }); };
    const twice = function (r) { if (!F || !acct || !r.prepay || r.booked !== 'prepaid') return 0; const nm = names(r); if (!nm && !(mine(r) && (q.door === 'arpay' || ar.indexOf('other') >= 0))) return 0;
      const n = billedToo(r, F, by, sums || (sums = billSums(F))).filter(function (b) { const at = (r.billAt || {})[b.id]; return (!at || t - at < 3 * 864e5) && !fixed(r, b); }).reduce(function (s, b) { return s + b.cents; }, 0); if (!n || nm) return n;
      const acc = (F.money.customers || {})[cids[0]]; return acc && typeof q.gross === 'number' && q.gross <= acc.balance - n ? 0 : n; };
    const settled = function (r) { if (!F || !r.prepay || !q.whole || !(q.cents > 0) || !shop.every(function (id) { return !!by[id]; })) return false; const f = family(r); if (ar.some(function (id) { return f[id]; })) return false; return shop.some(function (id) { return f[id] && !by[id].voided && by[id].status !== 'pickedup'; }) && !owes(r); };
    const paid = near.filter(function (r) { if (r.status !== 'paid') return false; if (twice(r) > 0) return true; if (!fresh(r)) return settled(r);
      if (r.prepay) return (names(r) || (!!q.cut && mine(r))) && !(r.booked && r.booked !== 'needs-allocation' && owes(r));
      return mine(r) && acct && (!r.resolved || t - (r.resolvedAt || 0) < 60000) && (!Array.isArray(r.orderIds) || !ar.length || r.orderIds.some(function (id) { return ar.indexOf(String(id)) >= 0; }) || (!!r.other && ar.indexOf('other') >= 0)); })[0];
    if (paid) { const b = twice(paid); return { paid: Object.assign(face(paid), b > 0 ? { billed: b } : {}, fresh(paid) ? {} : { old: true }) }; }
    if (q.look) return {};
    const off = near.filter(function (r) { return r.status === 'sent' && same(r); }); if (!off.length) return {};
    off.forEach(function (r) { r.status = 'shop'; r.offAt = t; r.offBy = String(q.dev || '').slice(0, 64); }); try { k.savePaylinks(); } catch (e) {}
    off.forEach(function (r) { if (typeof o.logged === 'function') o.logged('Pay link turned off', money$(r.amount) + (r.desc ? ' · ' + r.desc : '') + ' · a card was run at the shop for the same money, so the customer\'s link no longer works (send a new one if they still want to pay online)', { ws: q.dev || null, custId: r.cid || null }); });
    return { off: { n: off.length, cents: off.reduce(function (s, r) { return s + (Number(r.amount) || 0); }, 0) } };
  }
  function payLinkState(lk) { const rec = k ? k.links().pay.filter(function (x) { return x && x.k === String(lk || ''); })[0] : null; return rec ? { paid: rec.status === 'paid', prepay: !!rec.prepay, resolved: !!rec.resolved, why: whyNot[rec.k] || '' } : null; }
  /* @card @hub — the hub stops */
  function stop() { if (laterTimer) { clearTimeout(laterTimer); laterTimer = null; } }
  /* @sms @money @customer — the owner's confirmation */
  function prepaidText(rec) {
    const cid = String(rec.cid || '').slice(0, 64), many = ((rec.snap || []).length || (rec.orderIds || []).length) > 1, amt = money$(rec.amount), to = String(rec.phone || '').replace(/\D/g, '').slice(-10);
    const body = SHOP.NAME+': ' + (rec.name ? rec.name + ', ' : '') + (many ? 'your orders for ' + amt + ' have been prepaid.' : 'your order for ' + amt + ' has been prepaid.') + ' Thank you! Reply STOP to opt out.';
    const ids = (rec.orderIds || []).slice(0, 50).map(function (x) { return String(x).slice(0, 64); });
    const log = function (stt, why, sid) { const p = { custId: cid, kind: 'prepaid', status: stt, body: body, orderIds: ids }; if (to) p.to = to; if (why) p.reason = String(why).slice(0, 300); if (sid) p.sid = String(sid).slice(0, 64);
      try { o.record('text.logged', cid, p); } catch (e) { console.log('  📲 the prepaid text could not be logged: ' + ((e && e.message) || e)); fault('logging the "prepaid" text on the customer\'s messages', e, false); } return stt; };
    if (to.length !== 10) return Promise.resolve(log('not-sent', 'the link carried no 10-digit mobile number'));
    return Promise.resolve().then(function () { return o.textOut(to, body, 'prepaid', cid); })
      .then(function (r) { r = r || {}; const stt = r.queued ? 'queued' : r.ok ? 'sent' : r.blocked ? 'blocked-' + r.blocked : r.off ? 'off' : 'failed'; log(stt, stt === 'sent' ? '' : (r.error || r.refused || 'no answer'), r.sid); followUp(r, { sent: true, to: to, body: body }, cid); return stt; },
        function (e) { return log('failed', String((e && e.message) || e)); });
  }
  /* @sms @customer */
  function followUp(r, d, cid) {
    try {
      require('../core/textfollow').kitFor({ customers: function () { return aggNow('customers').customers; }, texts: function () { return aggNow('texts'); }, inbox: function () { return aggNow('inbox'); },
        record: o.record, toast: function (m) { console.log('  📲 ' + m); }, setTimeout: function (f, ms) { const t = setTimeout(f, ms); if (t && t.unref) t.unref(); return t; } }).followUp(r, d, 'prepaid', cid);
    } catch (e) { console.log('  📲 the follow-up of the prepaid text stopped: ' + ((e && e.message) || e)); fault('the follow-up of the "prepaid" text', e, false); }
  }
  const K = function () { return o.cardKit(); };
  /* @card @money @audit */
  const sendL = function (res, code, obj) {
    if (res && typeof res.__linkMade === 'function' && obj && obj.ok) { const f = res.__linkMade; res.__linkMade = null; try { f(obj); } catch (e) { fault('putting a card link on the Activity log', e, false); } }
    return send(res, code, obj);
  };
  /* @card @audit */
  function linkMade(pay, ws, t0) {
    return function (out) { if (typeof o.logged !== 'function') return;
      const all = pay ? k.links().pay : k.links().card, r = pay ? all.filter(function (x) { return x.k === out.k; })[0] : all.filter(function (x) { return (x.createdAt || 0) >= t0; }).pop();
      if (!r) return;
      const name = pay ? (r.prepay ? 'Prepay link sent' : 'Pay link sent') : 'Card link sent', bits = [];
      if (out.sms) bits.push('text ' + out.sms); if (out.email) bits.push('email ' + out.email);
      o.logged(name, (pay ? '$' + ((Number(r.amount) || 0) / 100).toFixed(2) + (r.fee ? ' (incl. $' + (r.fee / 100).toFixed(2) + ' fee)' : '') + (r.desc ? ' · ' + r.desc : '') + ' · ' : '') + bits.join(' · ') + ' · made at the hub', { ws: ws, custId: r.cid || null, twin: [name] }); };
  }
  k = kit({ fs: nodeFs, path: nodePath, crypto: nodeCrypto, DATADIR: o.dataDir || require('os').tmpdir(), process: { env: { DCPOS_CARD_URL: (o.env && o.env.DCPOS_V2_CARD_URL) || '' } }, send: sendL, writeAtomic: writeAtomic,
    reqKeyOk: function (req) { return !!deviceOf(req); }, keyErr: function () { return 'this device is not enrolled at the hub'; }, trackRateOk: o.trackRateOk,
    cpConfigured: function () { return K().cpConfigured(); }, cpHostOf: function (cp) { return K().cpHostOf(cp); }, cpForStore: function (s) { return K().cpForStore(s); },
    cpVerifyCard: function (t, s, e, x) { return K().cpVerifyCard(t, s, e, x); }, cpLast4: function (m) { return K().cpLast4(m); }, cardLog: function (a, d, c, r, x) { return K().cardLog(a, d, c, r, x); },
    cpAuthCapture: function (tok, amt, opts) { return (o.work ? o.work.during('card', K().cpAuthCapture(tok, amt, opts)) : K().cpAuthCapture(tok, amt, opts)).then(function (r) { const idem = String((opts && opts.idem) || ''); if (r && r.orderid && idem.indexOf('paylink|') === 0) orderIds[idem.slice(8)] = r.orderid; return r; }); },
    smsConfigured: function () { return !!o.smsOn(); }, isOptedOut: function (ph) { return o.optedOut(ph); },
    smsGatedSend: function (ph, body) { return o.textOut(String(ph || '').replace(/\D/g, '').slice(-10), body); },
    textDoor: function (req, cid, ph, dry) { return o.textDoor ? o.textDoor(deviceOf(req), cid, String(ph || '').replace(/\D/g, '').slice(-10), dry) : null; },
    emailDoor: function (req, cid, addr) { return o.emailDoor ? o.emailDoor(deviceOf(req), cid, addr) : null; },    
    emailConfigured: function () { return !!(o.mail && o.mail.on && o.mail.configured()); }, sendEmail: function (m) { return o.mail.send(m); },
    readDB: readDB, rev: 0, prepayPlan: function (cid, ids) { return prepayPlan(cid, ids); }, prepayStale: prepayStale, onPaid: bookPrepay,
    readerBusyFor: function (cid, ids) { try { const ck = K(); return (ck && typeof ck.readerFor === 'function') ? ck.readerFor(cid, ids) : null; } catch (e) { return null; } },
    plantPhone: function () { return STORES.phoneIn((linkFolds().book || {}).stores, STORES.plantId); },
    onFault: function (where, e) { fault(where, e, true); }, looksLikePan: require('../hub/cardvault').looksLikeCardNumber   });
  if (o.cardsOn() && vaultLinks()) { try { k.saveCardlinks(); } catch (e) {} }
  if (o.cardsOn()) k.links().pay.filter(function (r) { return r && r.prepay && r.status === 'paid' && !r.resolved; }).forEach(function (r) { try { bookPrepay(r); } catch (e) { console.log('  💳🚨 paylink ' + r.k + ' paid but not booked at the start: ' + ((e && e.message) || e)); fault('booking a paid prepay link at the start (ref ' + String(r.ref || '?').slice(0, 40) + ') — the money was taken', e, true); } });
  /* @card @portal — the hub's /api/cardlink/* and /api/paylink/* */
  function route(u, req, res) {
    const path0 = String(u || '').split('?')[0];
    if (!/^\/api\/(cardlink|paylink)\/(create|info|submit|pending|resolve)$/.test(path0)) return false;
    const pay = /^\/api\/paylink\//.test(path0), pub = /\/(info|submit)$/.test(path0);
    if (!o.cardsOn()) {
      req.resume();
      if (pub) send(res, 200, { ok: false, error: pay ? 'Paying online is not available yet. Nothing was charged — please call us and we will take your payment.' : 'Adding a card online is not available yet. Nothing was saved — please call us.' });
      else send(res, 200, { ok: false, off: true, error: 'Card payments are switched off on the hub — no ' + (pay ? 'pay' : 'card') + ' link was made or sent. Ask the owner to turn them back on.' });
      return true;
    }
    if (path0 === '/api/cardlink/pending' && req.method === 'GET') {
      if (!deviceOf(req)) { send(res, 401, { ok: false, error: 'this device is not enrolled at the hub' }); return true; }
      send(res, 200, { ok: true, cards: [], filedByHub: true }); return true;
    }
    if (path0 === '/api/paylink/pending' && req.method === 'GET') {
      const d = deviceOf(req); if (!d) { send(res, 401, { ok: false, error: 'this device is not enrolled at the hub' }); return true; }
      const t = now(), me = String(d.station || 'device');
      const paid = k.links().pay.filter(function (r) { if (r.status !== 'paid' || r.resolved || r.prepay) return false; const l = lease[r.k]; return !l || l.dev === me || t - l.at > PAYLINK_LEASE_MS; }).slice(-100);
      paid.forEach(function (r) { lease[r.k] = { dev: me, at: t }; });
      send(res, 200, { ok: true, paid: paid.map(function (r) { return { k: r.k, cid: r.cid, amount: r.amount, fee: r.fee || 0, ref: r.ref, auth: r.auth, last4: r.last4, brand: r.brand, store: r.store, paidAt: r.paidAt, desc: r.desc || '', orderIds: Array.isArray(r.orderIds) ? r.orderIds : null, other: !!r.other, orderid: cpOrderOf(r) }; }) });
      return true;
    }
    if (/\/create$/.test(path0) && req.method === 'POST') { const dl = deviceOf(req); if (dl) res.__linkMade = linkMade(pay, String(dl.station || 'device'), Date.now()); }
    return k.linkRoute(String(u), req, res) !== false;
  }
  return { counterCard: counterCard, linkNames: linkNames, route: route, kit: k, links: function () { return k.links(); }, vaultLinks: vaultLinks, bookPrepay: bookPrepay, prepayPlan: function (cid, ids) { return prepayPlan(cid, ids); }, prepayStale: prepayStale, converge: converge, afterReceive: afterReceive, tick: tick, lookAgain: lookAgain, stop: stop, lookedUp: lookedUp, payLinkState: payLinkState  , reads: { linkFolds: linkFolds, readDB: readDB }   };
}
module.exports = { kit: kit, linksFor: linksFor };
