'use strict';
const fs = require('fs'), path = require('path');
/* @hub @storage — the day or month each job last ran, in hub-jobs.json written whole then renamed */
function claimsFile(dataDir) {
  const f = dataDir ? path.join(dataDir, 'hub-jobs.json') : null; let mem = {};
  const read = function () { let disk = {}; if (f) { try { disk = JSON.parse(fs.readFileSync(f, 'utf8')) || {}; } catch (e) { disk = {}; } } return Object.assign({}, disk, mem); };
  return { get: function (job) { return read()[job] || null; },
    set: function (job, key) { const s = read(); s[job] = key; mem[job] = key; if (!f) return; try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(s)); fs.renameSync(f + '.tmp', f); } catch (e) {} } };
}
/* @hub @email @storage — the hub's scheduled jobs */
function jobsFor(o) {
  const mail = o.mail, on = !!o.on && !!(mail && mail.on), claims = o.claims || claimsFile(o.dataDir);
  const base = { on: !!o.on, mail: mail, events: o.events, record: o.record, held: o.held, now: o.now, dataDir: o.dataDir, claims: claims, cards: o.cards, view: o.view, tell: o.tell, work: o.work };        
  const billing = require('./billing').billingFor(base);
  const readycheck = require('./readycheck').readyCheckFor(base);
  const digest = require('./digest').digestFor(base);
  const monthend = require('./monthend').monthEndFor(base);
  const books = require('./bookscheck').booksFor(base);
  let busy = false;
  /* @hub @error — one job's look at the clock */
  async function step(name, job, out) { try { out[name] = await job.check(); } catch (e) { out[name] = { error: String((e && e.message) || e) }; console.log('  ⏰ the hub\'s ' + name + ' job stopped: ' + out[name].error); } }
  /* @hub @storage — one look by every job in turn */
  async function tick() {
    if (!on || busy || (o.work && o.work.closing())) return null;
    const sp = o.storeProblem ? o.storeProblem() : null; if (sp) return { paused: sp };   /* @hub @storage */
    busy = true; const out = {};
    try {
      await step('monthend', monthend, out);
      await step('billing', billing, out);
      await step('readycheck', readycheck, out);
      await step('books', books, out);
      await step('digest', digest, out);
      return out;
    } finally { busy = false; }
  }
  return { on: on, tick: tick, billing: billing, readycheck: readycheck, digest: digest, monthend: monthend, books: books, claims: claims };
}
module.exports = { jobsFor: jobsFor, claimsFile: claimsFile };
