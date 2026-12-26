#!/usr/bin/env node
/* @install @hub — prints a setup code: six characters that connect ONE new tablet, good for 15 minutes. Run on the server, as root:
     /opt/dcpos/node/bin/node /opt/dcpos/app/setup/setup-code.js
   Once a tablet is connected, Admin → Devices makes codes too, with a manager's PIN. The keys are read here and never printed. */
'use strict';
const fs = require('fs'), path = require('path');
const at = function (name, d) { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : d; };
const root = at('home', '/opt/dcpos'), hub = at('hub', 'http://127.0.0.1:8790'), keep = path.join(root, 'first-setup.token');
/* @hub @startup — one question to the hub, with the operator's key */
async function ask(key, where, body) {
  const r = await fetch(hub + where, { method: 'POST', headers: { 'content-type': 'application/json', 'x-dcpos-admin': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  return r.json().catch(function () { return { refused: 'the hub answered ' + r.status }; });
}
(async function () {
  const m = /^DCPOS_V2_ADMIN_KEY=(.+)$/m.exec(fs.readFileSync(path.join(root, 'dcpos.env'), 'utf8')); if (!m) throw new Error('no DCPOS_V2_ADMIN_KEY in ' + root + '/dcpos.env');
  const key = m[1].trim(); let token = fs.existsSync(keep) ? fs.readFileSync(keep, 'utf8').trim() : '';
  if (!token) {
    const e = await ask(key, '/v2/admin/enroll', { station: 'first-setup', by: 'setup codes from the server' }); if (!e.token) throw new Error(e.refused || 'the hub did not answer');
    token = e.token; fs.writeFileSync(keep, '', { mode: 0o600 }); fs.chmodSync(keep, 0o600); fs.writeFileSync(keep, token);
  }
  const c = await ask(key, '/v2/setup-code', { token: token, by: 'first-setup' }); if (!c.code) throw new Error(c.refused || c.error || 'the hub gave no code');
  console.log('SETUP CODE: ' + c.code + '   (one tablet, good for ' + Math.round((c.ttlSec || 900) / 60) + ' minutes)');
})().catch(function (e) { console.error('No code: ' + e.message); process.exit(1); });
