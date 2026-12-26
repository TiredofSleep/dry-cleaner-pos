'use strict';
/* @sync @hub — a station's wire to the hub over fetch */
function httpHub(base, opts) {
  opts = opts || {};
  const root = String(base || '').replace(/\/+$/, '');
  const timeoutMs = Number(opts.timeoutMs) || 30000;
  const doFetch = opts.fetch || (typeof fetch === 'function' ? fetch : null);
  if (!doFetch) throw new Error('httpHub needs fetch (Node 18+ or a browser)');
  const pullTimeoutMs = Number(opts.pullTimeoutMs) || timeoutMs, adaptive = opts.adaptive !== false;
  const pace = { limit: Number(opts.pullLimit) || (adaptive ? 250 : 0), min: 25, max: 1000 };
  /* @sync @hub — one call to the hub */
  function call(method, path, body, key, waitMs) {
    const tms = waitMs || timeoutMs;
    const ac = new AbortController(); const t = setTimeout(function () { ac.abort(); }, tms);
    const init = { method: method, headers: { 'content-type': 'application/json', accept: 'application/json' }, signal: ac.signal };
    if (typeof key === 'string' && key) init.headers['x-dcpos-token'] = key;
    if (body !== undefined) init.body = JSON.stringify(body);
    return Promise.resolve().then(function () { return doFetch(root + path, init); })
      .then(function (r) { return r.text().then(function (txt) {
        let j = null; try { j = JSON.parse(txt); } catch (e) {}
        if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('the hub answered HTTP ' + r.status + ' with no hub answer');
        if (typeof opts.onAnswer === 'function') { try { opts.onAnswer(j, path); } catch (e) {} }
        return j; }); })
      .then(function (j) { clearTimeout(t); return j; }, function (err) { clearTimeout(t); throw (err && err.name === 'AbortError') ? new Error('the hub did not answer in ' + tms + ' ms') : err; });
  }
  /* @sync @hub */
  function paced(lim, took, j, err) {
    if (!adaptive || !lim) return;
    if (err) { if (/did not answer/.test(String(err.message))) pace.limit = Math.max(pace.min, Math.floor(lim / 2)); return; }
    if (j && Array.isArray(j.events) && j.events.length >= lim && took < pullTimeoutMs / 4) pace.limit = Math.min(pace.max, lim * 2);
  }
  return {
    base: root,
    receive: function (bundle) { return call('POST', '/v2/receive', bundle, bundle && bundle.token); },
    pull: function (token, cursor, epoch, limit, at) { const lim = limit || pace.limit || undefined, body = { token: token, cursor: cursor, epoch: epoch, limit: lim, at: at }; if (typeof opts.info === 'function') { try { body.info = opts.info(); } catch (e) {} }
      const t0 = Date.now(); return call('POST', '/v2/pull', body, token, pullTimeoutMs).then(function (j) { if (!limit) paced(lim, Date.now() - t0, j, null); return j; }, function (err) { if (!limit) paced(lim, Date.now() - t0, null, err); throw err; }); },
    get pullLimit() { return pace.limit; },
    health: function () { return call('GET', '/v2/health'); }
  };
}
/* @sync @hub @station — a station's commits go over the wire */
function attach(station, remote) { station.setTransport(function (bundle) { return remote.receive(bundle); }); return station; }

module.exports = { httpHub: httpHub, attach: attach };
