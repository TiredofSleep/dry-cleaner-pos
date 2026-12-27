#!/usr/bin/env node
/* @proof @hub @money — checks this copy before it goes near a shop: every file reads, the tablets' file is fresh, and a made-up first day is walked
   through a real hub on this computer, from an empty shop to a paid ticket, to the cent. node tools/check.js ; exit 1 if anything is wrong */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), at = function (f) { return path.join(ROOT, f); };
let bad = 0;
/* @proof — one line of the check, and a count of what failed */
function say(ok, what) { if (!ok) bad++; console.log((ok ? '  ok    ' : '  WRONG ') + what); return ok; }
/* @proof — every script under a folder */
function scripts(dir) { return fs.readdirSync(at(dir), { withFileTypes: true }).reduce(function (o, e) { const f = dir + '/' + e.name; return e.isDirectory() ? o.concat(scripts(f)) : /\.js$/.test(e.name) ? o.concat([f]) : o; }, []); }

/* @proof @money @hub — a made-up day, over the wire, as a tablet does it */
async function day(dir) {
  const SHOP = require('../core/shop'), day1 = require('../core/firstday'), staff = require('../core/staff'), registry = require('../core/registry');
  ['orders', 'customers', 'money', 'pricebook', 'staff'].forEach(function (a) { require('../aggregates/' + a); });
  const KEY = require('crypto').randomBytes(24).toString('hex');
  const srv = await require('../hub/server').startHubServer({ db: path.join(dir, 'hub.db'), adminKey: KEY, noTimer: true, env: {} });
  try {
    const post = async function (where, body, admin) { const r = await fetch(srv.url + where, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, admin ? { 'x-dcpos-admin': KEY } : {}), body: JSON.stringify(body) }); return r.json(); };
    for (const p of ['/station/', '/station/app.js', '/station/v2.bundle.js', '/station/style.css', '/track.html', '/card.html', '/pay.html']) {
      const r = await fetch(srv.url + p), t = await r.text(); if (r.status !== 200 || /\[\[(js:|json:)?[A-Z][A-Z0-9_]+\]\]/.test(t)) say(false, p + ' answers ' + r.status + (r.status === 200 ? ' with a blank not filled in' : ''));
    }
    const page = await (await fetch(srv.url + '/station/')).text(); say(page.indexOf(SHOP.SHORT) >= 0 || page.indexOf(SHOP.NAME) >= 0, 'the pages open and carry the shop\'s name (' + SHOP.NAME + ')');
    const desk = await post('/v2/admin/enroll', { station: 'first-setup', by: 'check' }, true), code = await post('/v2/setup-code', { token: desk.token, by: 'check' }, true), mine = await post('/v2/setup-claim', { code: code.code, device: 'Counter1', station: 'Counter1' });
    if (!say(!!(code.code && mine.token), 'a setup code connects a tablet')) return;
    const { makeStation } = require('../core/station'), { httpHub, attach } = require('../sync/http'), sync = require('../sync/sync'), hub = httpHub(srv.url), rows = [];
    let access = null; const S = makeStation({ id: 'Counter1', persist: { load: function () { return rows.slice(); }, append: function (r) { rows.push(JSON.parse(JSON.stringify(r))); }, loadAccess: function () { return access; }, saveAccess: function (a) { access = a; } } });
    S.setAccess(mine.token); attach(S, hub); await sync.home(S, hub);
    say((await post('/v2/status', { token: mine.token })).newShop === true, 'an empty shop asks for its first day');
    const form = { name: 'Olive Owner', pin: '864209', pin2: '864209', prices: 'Shirt, Laundered Shirts, 3.50\nTwo-Piece Suit, Dry Clean, 17.90, 2' }; SHOP.STORES.forEach(function (s) { form['tax' + s.id] = '8.25'; });
    const plan = day1.dayPlan(function (n) { return form[n]; }); if (!say(!plan.refused, 'the first-day form is taken' + (plan.refused ? ': ' + plan.refused : ''))) return;
    const opened = await post('/v2/first-day', { token: mine.token, facts: plan.facts(staff.pinRecordSync('864209', '00112233445566778899aabbccddeeff')) }); say(!!opened.ok, 'the hub opens the shop, all of it at once' + (opened.ok ? '' : ': ' + opened.refused)); await sync.home(S, hub);
    const send = async function () { await S.commit('online'); for (let i = 0; i < 400 && S.inFlight; i++) await new Promise(function (r) { setTimeout(r, 25); }); };
    await send(); const people = srv.hub.view('staff').employees; say(people.length === 1 && people[0].role === 'owner', 'the owner is on file');
    say((await post('/v2/status', { token: mine.token })).newShop === undefined, 'and the first day is over');
    const st = String(SHOP.STORES[0].id), who = { actor: 'owner1' };
    S.record('customer.created', 'c1', { custId: 'c1', first: 'Ada', last: 'Example', store: st, phones: [{ number: '5555550123' }] }, who);
    S.record('order.received', 'o1', { orderId: 'o1', number: st + '-01-02-30-1000', custId: 'c1', store: st, pieces: 3 }, who);
    const lines = [{ desc: 'Shirt', cents: 350 }, { desc: 'Two-Piece Suit', cents: 1790, pieces: 2 }], sum = 2140, tax = Math.round(sum * 0.0825), total = sum + tax;
    S.record('order.detailed', 'o1', { orderId: 'o1', lines: lines, adjustments: [], taxCents: tax, taxRate: 0.0825 }, who);
    S.record('order.ready', 'o1', { orderId: 'o1', where: 'A1' }, who); await send();
    const owes = function () { const o = srv.hub.view('orders').orders.filter(function (x) { return x.id === 'o1'; })[0]; return o; };
    say(!!owes() && owes().status === 'ready' && owes().total === total, 'a ticket of $21.40 and its tax comes to $' + (total / 100).toFixed(2) + ' and is racked' + (owes() ? '' : ' (it never reached the hub)'));
    const ref = require('../core/owncard').newRef();
    S.record('payment.taken', 'c1', { custId: 'c1', cents: total, method: 'card', orderId: 'o1', store: st, cp: { orderid: ref, retref: ref, last4: '4242', auth: '123456' } }, who); await send();
    const p = srv.hub.view('money').payments.filter(function (x) { return x.cp && x.cp.orderid === ref; });
    say(p.length === 1 && p[0].cents === total, 'a card run on the shop\'s own machine is on the books once, for $' + (total / 100).toFixed(2));
  } finally { await srv.close(); }
}

(async function () {
  if (Number(process.versions.node.split('.')[0]) < 22) { console.error('This needs Node 22 or newer. Yours is ' + process.version); process.exit(1); }
  const all = ['core', 'aggregates', 'sync', 'store', 'hub', 'station', 'setup', 'tools'].reduce(function (o, d) { return o.concat(scripts(d)); }, []), vm = require('vm'), broken = [];
  all.forEach(function (f) { try { new vm.Script('(function (exports, require, module, __filename, __dirname) {' + fs.readFileSync(at(f), 'utf8').replace(/^#!.*/, '') + '\n})', { filename: f }); } catch (e) { broken.push(f + ': ' + e.message); } });
  say(!broken.length, all.length + ' scripts read' + (broken.length ? ' — ' + broken.join('; ') : ''));
  const fresh = cp.spawnSync(process.execPath, [at('tools/bundle.js'), '--gate'], { encoding: 'utf8' }); say(fresh.status === 0, 'the tablets\' file is fresh' + (fresh.status === 0 ? '' : ' — run: node tools/bundle.js'));
  const P = require('./parts'); let odd = ''; try { odd = Object.keys(P.PROGRAMS).filter(function (f) { return P.changed(ROOT, f); }).join(', '); } catch (e) { odd = e.message; } say(!odd, 'the big files are their pieces in src/' + (odd ? ' — not so: ' + odd + ' — run: node tools/bundle.js' : ''));
  let why = ''; try { why = require('../core/stores').wrong(require('../core/shop')) || ''; } catch (e) { why = e.message; } if (!say(!why, 'core/shop.js is whole' + (why ? ': ' + why : ''))) { console.log('\nFix core/shop.js first.'); process.exit(1); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dcpos-check-'));
  try { await day(dir); } catch (e) { say(false, 'the made-up day stopped: ' + (e && e.stack || e)); } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  console.log(bad ? '\n' + bad + ' thing(s) wrong. Do not put this copy live.' : '\nAll good.'); process.exit(bad ? 1 : 0);
})();
