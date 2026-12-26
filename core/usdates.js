'use strict';
const ORIG = typeof WeakMap === 'function' ? new WeakMap() : null;
/* @render — true when a call names no language */
function noLanguage(l) { return l === undefined || l === null || l === '' || (Array.isArray(l) && l.length === 0); }
/* @render — the parts of d in American English */
function partsOf(d, o, fmt) {
  const opt = { month: 'numeric', day: 'numeric', year: '2-digit', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: o.hour12 !== false && o.hourCycle !== 'h23' && o.hourCycle !== 'h24' };
  if (o.weekday) opt.weekday = o.weekday === 'narrow' ? 'short' : o.weekday;
  if (o.timeZone) opt.timeZone = o.timeZone;
  const out = {}; fmt(opt).forEach(function (p) { out[p.type] = p.value; });
  return out;
}
/* @render — the American text of date d for one of the three calls */
function usText(d, kind, o, words, fmt) {
  if (isNaN(d.getTime())) return 'Invalid Date';
  o = o || {};
  if (o.dateStyle || o.timeStyle) return words(o);
  const has = function (k) { return o[k] !== undefined; };
  const anyDate = has('weekday') || has('year') || has('month') || has('day') || has('era'), anyTime = has('hour') || has('minute') || has('second') || has('dayPeriod') || has('fractionalSecondDigits');
  const showDate = kind === 'date' ? true : kind === 'time' ? anyDate : (anyDate || !anyTime);
  const showTime = kind === 'time' ? true : kind === 'date' ? anyTime : (anyTime || !anyDate);
  const wordy = (has('month') && o.month !== 'numeric' && o.month !== '2-digit') || (has('weekday') && !has('month') && !has('day') && !has('year'));
  if (wordy) { const w = Object.assign({}, o); if (w.hour === '2-digit') w.hour = 'numeric'; return words(w); }
  const p = partsOf(d, o, fmt), bits = [];
  if (showDate) {
    const noFields = !anyDate, withMonth = noFields || has('month'), withDay = noFields || has('day'), withYear = noFields || has('year') || (withMonth && withDay);
    let s = [withMonth ? p.month : null, withDay ? p.day : null, withYear ? p.year : null].filter(function (x) { return x != null; }).join('-');
    if (has('weekday') && p.weekday) s = p.weekday + (s ? ' ' + s : '');
    if (s) bits.push(s);
  }
  if (showTime) {
    const noFields = !anyTime, h12 = o.hour12 !== false && o.hourCycle !== 'h23' && o.hourCycle !== 'h24';
    const withMin = noFields || has('minute'), withSec = has('second');
    let t = h12 ? String(Number(p.hour)) : p.hour;
    if (withMin) t += ':' + p.minute;
    if (withSec) t += ':' + p.second;
    if (h12 && p.dayPeriod) t += ' ' + p.dayPeriod;
    bits.push(t);
  }
  return bits.join(' ');
}
/* @render @station */
function install(DateCtor) {
  const D = DateCtor || Date, P = D.prototype;
  if (!ORIG || ORIG.has(D) || typeof Intl !== 'object' || typeof Intl.DateTimeFormat !== 'function') return false;
  const orig = { both: P.toLocaleString, date: P.toLocaleDateString, time: P.toLocaleTimeString };
  ORIG.set(D, orig);
  const cache = {};
  const fmt = function (opt) { const k = JSON.stringify(opt); let f = cache[k]; if (!f) { f = new Intl.DateTimeFormat('en-US', opt); cache[k] = f; } return f; };
  const wrap = function (kind) {
    return function (locales, options) {
      if (!noLanguage(locales)) return orig[kind].apply(this, arguments);
      const self = this, o = options || undefined;
      return usText(self, kind, o, function (w) { return orig[kind].call(self, 'en-US', w); }, function (opt) { return fmt(opt).formatToParts(self); });
    };
  };
  P.toLocaleString = wrap('both'); P.toLocaleDateString = wrap('date'); P.toLocaleTimeString = wrap('time');
  return true;
}
/* @render — the original three on a Date the rule was put on */
function original(DateCtor) { return ORIG ? ORIG.get(DateCtor || Date) || null : null; }
/* @render @print — an ISO day */
function usDay(iso) { if (!iso) return ''; const s = String(iso).slice(0, 10).split('-'); return s.length === 3 && /^\d{4}$/.test(s[0]) ? (s[1].replace(/^0+(?=\d)/, '') + '-' + s[2].replace(/^0+(?=\d)/, '') + '-' + s[0].slice(2)) : String(iso); }
/* @render — a moment as the shop reads it */
function usWhen(t, timeZone) { const d = new Date(t); const o = { month: 'numeric', day: 'numeric', year: '2-digit', hour: 'numeric', minute: '2-digit' }; if (timeZone) o.timeZone = timeZone; return usText(d, 'both', o, function (w) { return d.toLocaleString('en-US', w); }, function (opt) { return new Intl.DateTimeFormat('en-US', opt).formatToParts(d); }); }
/* @render @print — a day of the month as it is said */
function nth(n) { n = Number(n) || 1; const t = n % 100; return n + (t > 10 && t < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); }
module.exports = { nth: nth, install: install, original: original, usText: usText, usDay: usDay, usWhen: usWhen, noLanguage: noLanguage };
install(typeof Date === 'function' ? Date : null);
