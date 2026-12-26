'use strict';
function kit(env) {
  var process = { env: env.ENV || {} }, tls = env.tls || require('tls'), https = env.https || require('https'), send = env.send || function () {};
/* @email @settings */
function normPass(p, user){
  p = String(p == null ? '' : p).replace(/^\s+|\s+$/g, '');
  if (/@(gmail|googlemail)\.com$/i.test(String(user || ''))) p = p.replace(/\s+/g, '');
  return p;
}
const GM = {
  user:     process.env.DCPOS_SMTP_USER || process.env.DCPOS_GMAIL_USER || '',
  pass:     '',
  fromName: process.env.DCPOS_SMTP_FROM || process.env.DCPOS_GMAIL_FROM || SHOP.FULL_NAME,
  replyTo:  process.env.DCPOS_SMTP_REPLYTO || process.env.DCPOS_GMAIL_REPLYTO || '',
  bcc:      process.env.DCPOS_SMTP_BCC || '',
  host:     process.env.DCPOS_SMTP_HOST || '',
  port:     Number(process.env.DCPOS_SMTP_PORT || 465)
};
GM.pass = normPass(process.env.DCPOS_SMTP_PASS || process.env.DCPOS_GMAIL_APP_PW || '', GM.user);
/* @email @settings */
function smtpHost(){
  if (GM.host) return GM.host;
  const dom = (String(GM.user).split('@')[1] || '').trim();
  if (/^(gmail|googlemail)\.com$/i.test(dom)) return 'smtp.gmail.com';
  return dom ? ('mail.' + dom) : 'smtp.gmail.com';
}
/* @email @settings */
function emailConfigured(){ return !!(GM.user && GM.pass); }
/* @email */
function mimeWord(s){ s = String(s == null ? '' : s); return /[^\x20-\x7E]/.test(s) ? ('=?UTF-8?B?' + Buffer.from(s, 'utf8').toString('base64') + '?=') : s; }
/* @email */
function b64wrap(s){ return Buffer.from(String(s || ''), 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n'); }
/* @email */
function htmlToText(h){ return String(h || '').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>(?=)/gi, '\n').replace(/<\/(p|div|tr|h[1-6]|li)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/[ \t]+/g, ' ').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); }
/* @email @print */
function pdfText(s){
  s = String(s == null ? '' : s).replace(/\r\n?/g, '\n')
    .replace(/[‘’‚]/g, "'").replace(/[“”„]/g, '"')
    .replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[•∙]/g, '*').replace(/\t/g, '    ');
  return s.replace(/[^\n\x20-\x7E\xA0-\xFF]/g, '');
}
const PDF_ESC = function(s){ return pdfText(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); };
/* @email @print */
function buildPdf(pageStreams){
  if (!pageStreams.length) pageStreams = ['BT ET'];
  let pdf = Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1');
  const offsets = {};
  const addObj = function(num, body){ offsets[num] = pdf.length; pdf = Buffer.concat([pdf, Buffer.from(num + ' 0 obj\n' + body + '\nendobj\n', 'latin1')]); };
  let nextNum = 7;
  const contentObjs = [], pageObjs = [], pageNums = [];
  pageStreams.forEach(function(cs){
    const cNum = nextNum++, pNum = nextNum++;
    contentObjs.push({ num: cNum, cs: cs }); pageObjs.push({ num: pNum, cNum: cNum }); pageNums.push(pNum);
  });
  addObj(1, '<</Type/Catalog/Pages 2 0 R>>');
  addObj(2, '<</Type/Pages/Kids[' + pageNums.map(n => n + ' 0 R').join(' ') + ']/Count ' + pageNums.length + '>>');
  addObj(3, '<</Type/Font/Subtype/Type1/BaseFont/Courier/Encoding/WinAnsiEncoding>>');
  addObj(4, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>');
  addObj(5, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
  addObj(6, '<</Type/Font/Subtype/Type1/BaseFont/Courier-Bold/Encoding/WinAnsiEncoding>>');
  contentObjs.forEach(function(co){ addObj(co.num, '<</Length ' + Buffer.byteLength(co.cs, 'latin1') + '>>\nstream\n' + co.cs + '\nendstream'); });
  pageObjs.forEach(function(po){ addObj(po.num, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R/F2 4 0 R/F3 5 0 R/F4 6 0 R>>>>/Contents ' + po.cNum + ' 0 R>>'); });
  const total = nextNum, xrefStart = pdf.length;
  let xref = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
  for (let n = 1; n < total; n++) xref += String(offsets[n] || 0).padStart(10, '0') + ' 00000 n \n';
  xref += 'trailer\n<</Size ' + total + '/Root 1 0 R>>\nstartxref\n' + xrefStart + '\n%%EOF';
  return Buffer.concat([pdf, Buffer.from(xref, 'latin1')]);
}
/* @email @receipt @print */
function textPages(text, opts){
  opts = opts || {};
  const size = opts.fontSize || 10, margin = opts.margin || 42, PH = 792;
  const leading = Math.round(size * 1.32 * 100) / 100;
  const perPage = Math.max(1, Math.floor((PH - margin * 2) / leading));
  const all = pdfText(text).split('\n');
  const wide = all.reduce(function(w, ln){ return ln.indexOf('*BIG*') === 0 ? w : Math.max(w, ln.length); }, 0);
  const chunks = [];
  for (let i = 0; i < all.length; i += perPage) chunks.push(all.slice(i, i + perPage));
  if (!chunks.length) chunks.push(['']);
  const startY = PH - margin - size;
  return chunks.map(function(plines){
    let cs = 'BT\n/F1 ' + size + ' Tf\n' + leading + ' TL\n' + margin + ' ' + startY + ' Td\n';
    plines.forEach(function(ln){ if (ln.indexOf('*BIG*') === 0) { const nm = ln.slice(5).trim(), pad = Math.max(0, Math.floor((wide - nm.length) / 2)); cs += '/F4 ' + size + ' Tf (' + PDF_ESC(' '.repeat(pad) + nm) + ') Tj T* /F1 ' + size + ' Tf\n'; } else cs += '(' + PDF_ESC(ln) + ') Tj T*\n'; });
    return cs + 'ET';
  });
}
/* @email @receipt @print */
function textPdf(text, opts){ return buildPdf(textPages(text, opts)); }
/* @ar @email @print */
function stmtPages(S){
  const W = 612, H = 792, M = 54, RIGHT = W - M;
  const out = []; let ops = [], y = H - M;
  const str = function(v){ return String(v == null ? '' : v); };
  const money = function(n){ n = Number(n) || 0; return (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(2); };
  const txt   = function(f, s, x, yy, t, g){ ops.push('BT /' + f + ' ' + s + ' Tf ' + (g != null ? g : 0) + ' g ' + x.toFixed(1) + ' ' + yy.toFixed(1) + ' Td (' + PDF_ESC(str(t)) + ') Tj ET'); };
  const rightT = function(f, s, rx, yy, t, g){ const tt = str(t); txt(f, s, rx - tt.length * s * 0.6, yy, tt, g); };
  const center = function(f, s, yy, t, g){ const tt = str(t); txt(f, s, (W - tt.length * s * 0.55) / 2, yy, tt, g); };
  const hline  = function(x1, x2, yy, th){ ops.push('0 g ' + x1.toFixed(1) + ' ' + yy.toFixed(1) + ' ' + (x2 - x1).toFixed(1) + ' ' + (th || 0.8) + ' re f'); };
  const wrap   = function(t, n){ t = str(t); const words = t.split(/\s+/), lines = []; let cur = '';
    words.forEach(function(w){ if ((cur + ' ' + w).trim().length > n){ if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
    if (cur) lines.push(cur); return lines.length ? lines : ['']; };
  const tableHead = function(){ txt('F3', 9, M, y, 'DATE'); txt('F3', 9, M + 64, y, 'REFERENCE'); txt('F3', 9, M + 176, y, 'DESCRIPTION'); rightT('F4', 9, RIGHT, y, 'AMOUNT'); y -= 5; hline(M, RIGHT, y); y -= 13; };
  const page = function(){ out.push(ops.join('\n')); ops = []; y = H - M; };
  const need = function(h){ if (y - h < M + 30){ page(); tableHead(); } };
  center('F3', 20, y - 8, str(S.title || 'STATEMENT')); y -= 26;
  if (S.periodLabel){ center('F2', 9.5, y, S.periodLabel, 0.4); y -= 16; } else y -= 6;
  const metaPairs = [['Closing Date:', str(S.closing || '')], ['Due Date:', str(S.due || S.closing || '')], ['Account #:', str(S.accountNo || '')]];
  let yL = y, yR = y;
  txt('F3', 10, M, yL, 'Bill To:'); yL -= 13;
  (S.billTo || []).slice(0, 5).forEach(function(ln){ txt('F2', 10.5, M, yL, ln); yL -= 13; });
  metaPairs.forEach(function(pr){ rightT('F1', 9.5, RIGHT - 92, yR, pr[0], 0.4); rightT('F1', 9.5, RIGHT, yR, pr[1]); yR -= 13; });
  y = Math.min(yL, yR) - 4;
  hline(M, RIGHT, y); y -= 13; txt('F3', 9, M, y, 'Remit To:'); txt('F2', 9, M + 52, y, str(S.remit || SHOP.NAME)); y -= 7; hline(M, RIGHT, y); y -= 16;
  tableHead();
  (S.rows || []).slice(0, 400).forEach(function(r){
    if (r.sec){ need(18); txt('F3', 9.5, M, y, r.sec); y -= 14; return; }
    if (r.sub){ need(16); hline(RIGHT - 90, RIGHT, y + 9); rightT('F4', 9.5, RIGHT - 100, y, str(r.sub)); rightT('F4', 9.5, RIGHT, y, money(r.amt)); y -= 15; return; }    
    const lines = wrap(r.desc, 46);
    need(12 * lines.length + 2);
    txt('F1', 9.5, M, y, str(r.date)); txt('F1', 9.5, M + 64, y, str(r.ref).slice(0, 19));     txt('F1', 9.5, M + 176, y, lines[0]); rightT('F1', 9.5, RIGHT, y, money(r.amt)); y -= 12;
    lines.slice(1).forEach(function(ln){ need(12); txt('F1', 9.5, M + 176, y, ln); y -= 12; });
  });
  y -= 2; hline(M + 176, RIGHT, y); y -= 14;
  need(70);
  const sumRows = Array.isArray(S.summary) && S.summary.length ? S.summary.slice(0, 6).map(function (x) { return [str(x && x[0]), Number(x && x[1]) || 0]; })
    : [['Previous Balance:', S.prevBal], ['Total Payments:', -Math.abs(Number(S.totPay) || 0)], ['New Charges:', S.newChg]];
  sumRows.forEach(function(pr){ rightT('F1', 10, RIGHT - 100, y, pr[0], 0.25); rightT('F1', 10, RIGHT, y, money(pr[1])); y -= 14; });
  hline(RIGHT - 210, RIGHT, y + 4, 1.2); y -= 4;
  rightT('F4', 11.5, RIGHT - 100, y, 'BALANCE DUE:'); rightT('F4', 11.5, RIGHT, y, money(S.balDue)); y -= 22;
  if (S.aging){
    need(44);
    hline(M, RIGHT, y + 10, 0.8);
    const stops = [M + 90, M + 190, M + 290, M + 390, RIGHT];
    const heads = ['CURRENT', '30 DAYS', '60 DAYS', '90 DAYS', 'BALANCE DUE'];
    heads.forEach(function(h, i){ rightT('F4', 8.5, stops[i], y, h); }); y -= 5; hline(M, RIGHT, y); y -= 13;
    const vals = [S.aging.current, S.aging.d30, S.aging.d60, S.aging.d90, S.balDue];
    vals.forEach(function(v, i){ rightT('F1', 9.5, stops[i], y, money(v)); }); y -= 20;
  }
  center('F2', 8, Math.max(y, M + 6), str(S.foot || 'Please remit payment to '+SHOP.NAME+'. Thank you for your business!'), 0.35);
  page();
  return out;
}
/* @ar @email @print */
function statementPdf(S){ return buildPdf(stmtPages(S)); }
/* @email */
function buildEmail(o){
  const nl = '\r\n';
  const html = o.html || '', text = o.text || htmlToText(html) || ' ';
  const atts = (o.attachments || []).filter(function(a){ return a && a.bytes && a.bytes.length; });
  const wrapB64 = function(b64){ return String(b64).replace(/(.{76})/g, '$1' + nl); };
  let bodyCtype, bodyContent;
  if (html) {
    const bnd = 'pos_alt_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    bodyCtype = 'multipart/alternative; boundary="' + bnd + '"';
    bodyContent = '--' + bnd + nl + 'Content-Type: text/plain; charset=UTF-8' + nl + 'Content-Transfer-Encoding: base64' + nl + nl + b64wrap(text) + nl + nl
                + '--' + bnd + nl + 'Content-Type: text/html; charset=UTF-8'  + nl + 'Content-Transfer-Encoding: base64' + nl + nl + b64wrap(html) + nl + nl
                + '--' + bnd + '--' + nl;
  } else {
    bodyCtype = 'text/plain; charset=UTF-8';
    bodyContent = null;
  }
  const fromHdr = o.fromName ? (mimeWord(o.fromName) + ' <' + o.user + '>') : o.user;
  const H = [];
  H.push('From: ' + fromHdr);
  H.push('To: ' + (o.to || []).join(', '));
  if ((o.cc || []).length) H.push('Cc: ' + o.cc.join(', '));
  if (o.replyTo) H.push('Reply-To: ' + o.replyTo);
  H.push('Subject: ' + mimeWord(o.subject || '(no subject)'));
  H.push('MIME-Version: 1.0');
  H.push('Date: ' + new Date().toUTCString());
  H.push('Message-ID: <' + Date.now() + '.' + Math.random().toString(36).slice(2) + '@'+SHOP.SITE+'>');
  let msg;
  if (atts.length) {
    const mix = 'pos_mix_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    H.push('Content-Type: multipart/mixed; boundary="' + mix + '"');
    let parts = '';
    if (html) parts += '--' + mix + nl + 'Content-Type: ' + bodyCtype + nl + nl + bodyContent + nl;
    else      parts += '--' + mix + nl + 'Content-Type: ' + bodyCtype + nl + 'Content-Transfer-Encoding: base64' + nl + nl + b64wrap(text) + nl + nl;
    atts.forEach(function(a){
      const fn = String(a.filename || 'attachment').replace(/[\r\n"\\]/g, '').slice(0, 120);
      const ct = String(a.type || 'application/octet-stream').replace(/[\r\n"]/g, '');
      parts += '--' + mix + nl + 'Content-Type: ' + ct + '; name="' + fn + '"' + nl
             + 'Content-Transfer-Encoding: base64' + nl + 'Content-Disposition: attachment; filename="' + fn + '"' + nl + nl
             + wrapB64(a.bytes.toString('base64')) + nl + nl;
    });
    parts += '--' + mix + '--' + nl;
    msg = H.join(nl) + nl + nl + parts;
  } else if (html) {
    H.push('Content-Type: ' + bodyCtype);
    msg = H.join(nl) + nl + nl + bodyContent;
  } else {
    H.push('Content-Type: ' + bodyCtype);
    H.push('Content-Transfer-Encoding: base64');
    msg = H.join(nl) + nl + nl + b64wrap(text);
  }
  msg = msg.replace(/\r?\n/g, nl).replace(/\n\./g, '\n..');
  return msg + nl + '.' + nl;
}
/* @email */
function smtpGmail(o){
  return new Promise(function(resolve){
    const to = (o.to || []).filter(Boolean), cc = (o.cc || []).filter(Boolean), bcc = (o.bcc || []).filter(Boolean);
    const rcpts = to.concat(cc).concat(bcc);
    if (!o.user || !o.pass)     return resolve({ ok:false, error:'email not configured' });
    if (!o.verify && !rcpts.length) return resolve({ ok:false, error:'no recipient' });
    const b64 = function(s){ return Buffer.from(String(s), 'utf8').toString('base64'); };
    const cmds = [
      { expect:220, send:'EHLO '+STORES.slug+'-hub' },
      { expect:250, send:'AUTH LOGIN' },
      { expect:334, send:b64(o.user) },
      { expect:334, send:b64(o.pass) }
    ];
    if (o.verify) {
      cmds.push({ expect:235, send:'QUIT', done:true });
    } else {
      cmds.push({ expect:235, send:'MAIL FROM:<' + o.user + '>' });
      rcpts.forEach(function(r){ cmds.push({ expect:250, send:'RCPT TO:<' + r + '>' }); });
      cmds.push({ expect:250, send:'DATA' });
      cmds.push({ expect:354, send: buildEmail(o), raw:true });
      cmds.push({ expect:250, send:'QUIT', done:true });
    }
    let sock = null, buf = '', stage = 0, settled = false;
    function finish(r){ if (settled) return; settled = true; try { if (sock){ try { sock.write('QUIT\r\n'); } catch(e){} sock.end(); } } catch(e){} resolve(r); }
    const HOST = o.host || smtpHost(), PORT = Number(o.port || GM.port || 465);
    try { sock = tls.connect({ host:HOST, port:PORT, servername:HOST }); }
    catch(e){ return resolve({ ok:false, error:'could not reach the mail server ' + HOST + ':' + PORT + ' — ' + e.message }); }
    sock.setEncoding('utf8');
    sock.setTimeout(30000, function(){ finish({ ok:false, error:'timed out talking to the mail server (' + HOST + ':' + PORT + ')' }); });
    sock.on('error', function(e){ finish({ ok:false, error:'connection: ' + (e && e.message || e) }); });
    sock.on('close', function(){ if (!settled) finish({ ok:false, error:'connection closed early' }); });
    sock.on('data', function(chunk){
      buf += chunk;
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).replace(/\r$/, ''); buf = buf.slice(idx + 1);
        const m = /^(\d{3})(.?)/.exec(line);
        if (!m) continue;
        if (m[2] === '-') continue;
        const code = parseInt(m[1], 10), cmd = cmds[stage];
        if (settled) return;
        if (!cmd) { finish({ ok:true }); return; }
        if (code !== cmd.expect) { finish({ ok:false, error:'Mail server said: ' + line, code:code }); return; }
        try { sock.write(cmd.raw ? cmd.send : (cmd.send + '\r\n')); } catch(e){ finish({ ok:false, error:'write: ' + e.message }); return; }
        if (cmd.done) { finish({ ok:true }); return; }
        stage++;
      }
    });
  });
}
const RELAY = { url: process.env.DCPOS_MAIL_RELAY_URL || '', key: process.env.DCPOS_MAIL_RELAY_KEY || '' };
/* @email @settings */
function relayConfigured(){ return !!(RELAY.url && RELAY.key); }
/* @email */
function relayCall(payload){
  let u; try { u = new URL(RELAY.url); } catch(e){ return Promise.resolve({ ok:false, error:'bad relay URL on the hub' }); }
  return httpsJson('POST', u.hostname, (u.pathname || '/') + (u.search || ''), {}, payload).then(function(r){
    if (r.json) return r.json;
    return { ok:false, error:'relay not reachable (HTTP ' + r.status + (r.error ? ' · ' + r.error : '') + ') — is the mail relay page up?' };
  });
}
/* @email @settings */
function verifyEmail(){
  if (relayConfigured()) return relayCall({ key:RELAY.key, op:'verify', user:GM.user, pass:GM.pass });
  return smtpGmail({ user:GM.user, pass:GM.pass, host:GM.host, port:GM.port, verify:true });
}
/* @email */
function sendEmail(o){
  const toList = [].concat(o.to || []).map(x => String(x || '').toLowerCase());
  const ownerAt = String(GM.bcc || '').toLowerCase(), ccIn = [].concat(o.cc || []).map(x => String(x || '').toLowerCase());
  const ownerCc = (o.ccOwner && GM.bcc && toList.indexOf(ownerAt) < 0 && ccIn.indexOf(ownerAt) < 0) ? [GM.bcc] : [];
  if (ownerCc.length) o = Object.assign({}, o, { cc: [].concat(o.cc || []).concat(ownerCc) });
  const ownerBcc = (GM.bcc && toList.indexOf(ownerAt) < 0 && ccIn.indexOf(ownerAt) < 0 && !ownerCc.length) ? [GM.bcc] : [];
  const bcc = (o.bcc ? [].concat(o.bcc) : []).concat(ownerBcc);
  if (relayConfigured()) {
    const msgFull = buildEmail({ user:GM.user, fromName:o.fromName || GM.fromName, to:[].concat(o.to || []), cc:[].concat(o.cc || []), subject:o.subject, html:o.html, text:o.text, replyTo:o.replyTo || GM.replyTo, attachments:o.attachments || [] });
    const msg = msgFull.endsWith('\r\n.\r\n') ? msgFull.slice(0, -5) : msgFull;
    const rcpts = [].concat(o.to || []).concat([].concat(o.cc || [])).concat(bcc).filter(Boolean);
    return relayCall({ key:RELAY.key, op:'send', user:GM.user, pass:GM.pass, rcpts:rcpts, data:Buffer.from(msg, 'utf8').toString('base64') });
  }
  return smtpGmail({ user:GM.user, pass:GM.pass, fromName:o.fromName || GM.fromName, to:o.to, cc:o.cc, bcc:bcc, subject:o.subject, html:o.html, text:o.text, replyTo:o.replyTo || GM.replyTo, attachments:o.attachments || [] });
}
/* @email @render */
function escH(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
/* @hub @email */
function httpsJson(method, host, reqPath, headers, bodyObj, timeoutMs){
  return new Promise((resolve) => {
    const data = bodyObj ? JSON.stringify(bodyObj) : null;
    const _local = /^127\.0\.0\.1:(\d+)$/.exec(String(host||''));
    const opts = { method, host: _local ? '127.0.0.1' : host, port: _local ? Number(_local[1]) : undefined, path: reqPath, headers: Object.assign({ 'Content-Type':'application/json', 'Accept':'application/json' }, headers || {}) };
    if (data) opts.headers['Content-Length'] = Buffer.byteLength(data);
    const rq = (_local ? http : https).request(opts, (resp) => { let buf=''; resp.on('data', d => buf += d); resp.on('end', () => { let j=null; try { j = JSON.parse(buf); } catch(e){} resolve({ status: resp.statusCode, json: j, raw: buf }); }); });
    rq.on('error', (e) => resolve({ status:0, json:null, error: e.message }));
    rq.setTimeout(timeoutMs || 20000, () => { rq.destroy(); resolve({ status:0, json:null, error:'timeout' }); });
    if (data) rq.write(data);
    rq.end();
  });
}
  /* @email @permission @owner */
  function ccOwnerOk(to, cc, saved) {
    const norm = function (a) { return String(a || '').trim().toLowerCase(); };
    const ok = [].concat(saved || [], [GM.bcc]).map(norm).filter(Boolean);
    return to.concat(cc).every(function (a) { return ok.indexOf(norm(a)) >= 0; });
  }
  function emailRoute(p, res, dev) {
      if (!emailConfigured()) { send(res, 200, { ok:false, error:'Email not set up on the hub (set DCPOS_SMTP_USER and DCPOS_SMTP_PASS in dcpos.env, or enter them in Admin → Integrations → Email).' }); return; }
      if (p.toOwner && !GM.bcc) { send(res, 200, { ok:false, error:'no owner address on the hub (DCPOS_SMTP_BCC)' }); return; }
      const each = l => [].concat(l || []).reduce((a, x) => a.concat(String(x || '').split(/[,;\s]+/)), []).map(x => x.trim()).filter(Boolean);
      const to = p.toOwner ? [GM.bcc] : each(p.to);
      const cc = p.toOwner ? [] : each(p.cc);
      const subject = String(p.subject || '').slice(0, 300);
      const html = p.html ? String(p.html) : '';
      const text = p.text ? String(p.text) : '';
      if (!to.length) { send(res, 200, { ok:false, error:'missing recipient (to)' }); return; }
      const okAddr = a => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a);
      if (!to.concat(cc).every(okAddr)) { send(res, 200, { ok:false, error:'invalid email address' }); return; }
      if (!html && !text) { send(res, 200, { ok:false, error:'empty message' }); return; }
      const atts = [];
      let attBytes = 0;
      const safeName = function(n, fallback){ n = String(n || fallback).replace(/[\r\n"\\/]/g, '').replace(/\.pdf$/i, '').trim().slice(0, 120); return n || fallback; };
      try {
        const S = (p.statement && typeof p.statement === 'object') ? p.statement : null;
        const invs = [].concat(p.invoices || []).slice(0, 200).filter(function(inv){ return inv && inv.text; });
        if (S && p.combine) {
          let pages = stmtPages(S);
          invs.forEach(function(inv){ pages = pages.concat(textPages(String(inv.text), { fontSize: (inv.fontSize || 10) })); });
          const buf = buildPdf(pages);
          attBytes += buf.length;
          atts.push({ filename: safeName(S.fileBase, 'Statement-and-Invoices') + '.pdf', type: 'application/pdf', bytes: buf });
        } else {
          if (S) { const buf = statementPdf(S); attBytes += buf.length; atts.push({ filename: safeName(S.fileBase, 'Statement') + '.pdf', type: 'application/pdf', bytes: buf }); }
          invs.forEach(function(inv, i){
            const buf = textPdf(String(inv.text), { fontSize: (inv.fontSize || 10) });
            attBytes += buf.length;
            atts.push({ filename: safeName(inv.filename, 'Invoice-' + (i + 1)) + '.pdf', type: 'application/pdf', bytes: buf });
          });
        }
        [].concat(p.attachments || []).slice(0, 200).forEach(function(a, i){
          if (!a || !a.contentBase64) return;
          const buf = Buffer.from(String(a.contentBase64), 'base64');
          if (!buf.length) return;
          attBytes += buf.length;
          atts.push({ filename: safeName(a.filename, 'attachment-' + (i + 1)), type: String(a.type || 'application/octet-stream'), bytes: buf });
        });
      } catch (e) { send(res, 200, { ok:false, error:'attachment build failed: ' + (e && e.message || e) }); return; }
      if (attBytes > 22e6) { send(res, 200, { ok:false, error:'attachments too large (' + Math.round(attBytes/1e6) + 'MB) — Gmail caps at 25MB' }); return; }
      const ccOff = p.ccOwner === true && !!dev && !ccOwnerOk(to, cc, dev.saved);
      if (ccOff && typeof dev.onCcOff === 'function') { try { dev.onCcOff(to.length + cc.length); } catch (e) {   } }
      sendEmail({ to:to, cc:cc, ccOwner: p.ccOwner === true && !ccOff, subject:subject, html:html, text:text, replyTo: p.replyTo ? String(p.replyTo) : '', attachments: atts })
        .then(function(r){ if (ccOff && r && typeof r === 'object') r = Object.assign({ ownerCc: 'blind', note: 'Sent. The owner was copied privately (a blind copy), not on the Cc line: it goes to an address the shop has not saved for its accountant or payroll.' }, r); send(res, 200, atts.length ? Object.assign({ attached: atts.length }, r) : r); })
        .catch(function(e){ send(res, 200, { ok:false, error:String(e && e.message || e) }); });
  }
  return { emailConfigured: emailConfigured, sendEmail: sendEmail, verifyEmail: verifyEmail, statementPdf: statementPdf, textPdf: textPdf, buildEmail: buildEmail, emailRoute: emailRoute, GM: GM };
}
const SHOP = require('../core/shop');
const STORES = require('../core/stores');
/* @email @switch @hub */
function mailFor(o) {
  const env = o.env || {}, on = env.DCPOS_V2_EMAIL === 'on';
  const k = kit({ ENV: env, tls: o.tls, https: o.https, send: function (res, code, obj) { if (obj && typeof obj.error === 'string') obj.error = obj.error.replace('in dcpos.env', 'in dcpos.env'); o.send(res, code, obj); } });
  return {
    on: on, configured: function () { return k.emailConfigured(); }, kit: k,
    verify: function () { if (!k.emailConfigured()) return Promise.resolve({ ok: false, error: 'E-mail isn\'t set up on the hub yet — the mailbox goes in dcpos.env.' });
      return k.verifyEmail().then(function (r) { return Object.assign({ from: k.GM.user, host: k.GM.host, port: k.GM.port }, r); }, function (e) { return { ok: false, error: String((e && e.message) || e) }; }); },
    route: function (p, res, dev) { if (!on) { o.send(res, 200, { ok: false, off: true, error: 'e-mail is switched off on the hub — nothing was sent. Ask the owner to turn it back on.' }); return; } k.emailRoute(p, res, dev || { saved: [] }); },
    send: function (m2) { if (!on) return Promise.resolve({ ok: false, off: true, error: 'e-mail is switched off on the hub — nothing was sent' }); if (!k.emailConfigured()) return Promise.resolve({ ok: false, error: 'Email not set up on the hub' }); return k.sendEmail(m2); },
    post: function (p) { if (!on) return Promise.resolve({ ok: false, off: true, error: 'e-mail is switched off on the hub — nothing was sent' });
      return new Promise(function (resolve) { kit({ ENV: env, tls: o.tls, https: o.https, send: function (res, code, obj) { if (obj && typeof obj.error === 'string') obj.error = obj.error.replace('in dcpos.env', 'in dcpos.env'); resolve(obj); } }).emailRoute(p || {}, null); }); }
  };
}
module.exports = { kit: kit, mailFor: mailFor };
