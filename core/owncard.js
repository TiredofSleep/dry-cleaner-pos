'use strict';
const SHOP = require('./shop');
/* @card @settings — does this shop run its cards on its own machine */
function own() { return SHOP.CARDS === 'own'; }
/* @card @refund — was this payment taken on a shop's own machine */
function isRef(ref) { return /^OWN[0-9A-Z]{8,20}$/.test(String(ref || '')); }
/* @card — a reference of ours */
function newRef(now, rnd) { return 'OWN' + Math.floor(now).toString(36).toUpperCase() + ('0000' + Math.floor(rnd * 1679616).toString(36).toUpperCase()).slice(-4); }
/* @money @render — whole cents as dollars */
function asMoney(c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); }
const BACK = { refund: 1, 'void': 1, inquire: 1, resolve: 1, settle: 1, held: 1, intent: 1 };
const YES = 'background:var(--good);color:var(--good-ink);border:0;border-radius:8px;padding:14px 22px;font:inherit;font-weight:700;cursor:pointer';
/* @card @screen — the box */
function machineHtml(kind, cents) {
  const back = kind !== 'charge';
  return '<h2>' + (back ? '↩ Give back ' : '💳 Take ') + asMoney(cents) + ' on your card machine</h2>' +
    '<p>' + (back ? 'Refund <b>' + asMoney(cents) + '</b> on the machine the card was run on, to the same card.' : 'Run <b>' + asMoney(cents) + '</b> on your own card machine.') + ' Then press what it answered.</p>' +
    (back ? '' : '<div class="row" style="justify-content:center"><label>Last 4 digits <span class="muted">(optional)</span><input id="own-last4" inputmode="numeric" autocomplete="off" maxlength="4" style="width:90px"></label><label>Approval code <span class="muted">(optional)</span><input id="own-auth" autocomplete="off" maxlength="12" style="width:120px"></label></div>') +
    '<p class="muted" id="own-why" role="status">' + (back ? 'Nothing is recorded until you press.' : 'Never type a whole card number here.') + '</p>' +
    '<div class="row" style="justify-content:center;gap:10px"><button type="button" data-act="card-own-yes" style="' + YES + '">✓ ' + (back ? 'It was given back' : 'It was approved') + '</button>' +
    '<button type="button" class="plain" data-act="card-own-no">✗ ' + (back ? 'Not given back' : 'It was declined') + '</button></div>' + (back ? '' : '<div class="row" style="justify-content:center;margin-top:8px"><button type="button" class="plain" data-act="card-cancel">Cancel — the card was not run</button></div>');
}
/* @input @card — the last four and the approval code as typed, or why they cannot be kept */
function typed(last4, auth) {
  const l = String(last4 || '').replace(/[\s-]/g, ''), a = String(auth || '').trim();
  if (l && !/^\d{4}$/.test(l)) return { why: 'The last 4 is four digits, or leave it empty.' };
  if (a && !/^[A-Za-z0-9]{1,12}$/.test(a)) return { why: 'The approval code is letters and digits, up to 12, or leave it empty.' };
  if (/\d{9}/.test(a)) return { why: 'That looks like a card number. Never type one here: the approval code is short, or leave it empty.' };
  return { last4: l, auth: a };
}
/* @card @money @refund — the station's own machine */
function kitFor(ctx) {
  const now = ctx.now || Date.now, rnd = ctx.rnd || Math.random; let ask = null;
  /* @card — puts the box up and waits for the press */
  const wait = function (kind, cents) { return new Promise(function (done) {
    if (ask) ask.done({ ok: true, result: { status: 'declined', own: true, message: 'Another card box opened before this one was answered — nothing was recorded' } });
    ask = { kind: kind, cents: cents, done: done }; ctx.box(machineHtml(kind, cents)); }); };
  return {
    waiting: function () { return !!ask; },
    answer: function (action, body) {
      const b = body || {}, cents = Math.round(Number(b.amount) || 0);
      if ((action === 'refund' || action === 'void') && isRef(b.ref)) return wait(action, cents || Math.round(Number(b.cents) || 0));
      if (action === 'inquire' && isRef(b.ref)) return Promise.resolve({ ok: true, canVoid: false, own: true });
      if (!own()) return null;
      if (action === 'charge' && b.present && cents > 0) return wait('charge', cents);
      if (action === 'cancel') { ask = null; return Promise.resolve({ ok: true }); }
      return Object.prototype.hasOwnProperty.call(BACK, action) ? null : Promise.resolve({ ok: false, off: true, error: 'This shop takes cards on its own machine — nothing was charged here.' });
    },
    press: function (yes, f) {
      if (!ask) return ''; const a = ask, t = yes && a.kind === 'charge' ? typed(f && f.last4, f && f.auth) : { last4: '', auth: '' }; if (t.why) return t.why;
      ask = null; ctx.clear(); const id = newRef(now(), rnd());
      a.done({ ok: true, result: yes ? { status: 'approved', orderid: id, ref: id, last4: t.last4, auth: t.auth, own: true, message: 'Approved on the shop\'s own card machine' } : { status: 'declined', own: true, message: a.kind === 'charge' ? 'Your card machine declined it' : 'Not given back on your card machine — nothing was recorded' } });
      return '';
    }
  };
}
let ONE = null;
/* @card @station — the one box of this screen, made at the first card */
function station(box) { return ONE || (ONE = kitFor({ box: box, clear: function () { box(''); } })); }
module.exports = { station: station, own: own, isRef: isRef, newRef: newRef, machineHtml: machineHtml, typed: typed, kitFor: kitFor };
