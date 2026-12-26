'use strict';
/* @storage — a deep copy through JSON, so nothing the station holds shares an object with the store */
function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

/* @storage @station — opens this tablet's IndexedDB and reads it all once, before the station is made */
function openBrowserStore(stationId, opts) {
  opts = opts || {};
  const idb = opts.indexedDB || (typeof indexedDB !== 'undefined' ? indexedDB : null);
  const ls = opts.localStorage !== undefined ? opts.localStorage : (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!idb) return Promise.reject(new Error('this browser has no IndexedDB, so this tablet cannot keep its log here'));
  if (typeof stationId !== 'string' || !stationId) return Promise.reject(new Error('openBrowserStore: a station id is required'));
  const name = (opts.prefix || 'dcpos-v2-') + stationId;

  return new Promise(function (ok, no) {
    const rq = idb.open(name, 1);
    rq.onupgradeneeded = function () { const d = rq.result;
      if (!d.objectStoreNames.contains('journal')) d.createObjectStore('journal', { autoIncrement: true });
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta'); };
    rq.onsuccess = function () { ok(rq.result); };
    rq.onerror = function () { no(new Error('this tablet\'s store could not be opened (' + ((rq.error && rq.error.message) || 'unknown') + ') — nothing was replaced')); };
    rq.onblocked = function () { no(new Error('this tablet\'s store is held by an older copy of the page — close other tabs and reload')); };
  }).then(function (db) {
    const read = function (store, how) { return new Promise(function (ok, no) {
      let tx; try { tx = db.transaction([store], 'readonly'); } catch (e) { no(e); return; }
      const r = how(tx.objectStore(store)); r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error || new Error('read failed')); }; }); };
    return Promise.all([read('journal', function (s) { return s.getAll(); }), read('meta', function (s) { return s.get('access'); }), read('meta', function (s) { return s.get('effects'); }), read('meta', function (s) { return s.get('mark'); })])
      .then(function (got) { return makeStore(db, got[0] || [], got[1] == null ? null : got[1], got[2] == null ? [] : got[2], got[3] == null ? null : got[3]); },
            function (e) { try { db.close(); } catch (_) {} throw new Error('this tablet\'s store could not be read (' + ((e && e.message) || e) + ') — nothing was replaced'); });
  });

  /* @storage @sync — the synchronous store over what was read */
  function makeStore(db, rows, access, effects, mark) {
    const mirror = rows.slice(), meta = { access: access, effects: effects, mark: mark };
    let handedOut = false, appended = false, rowCount = mirror.length;
    const queue = [], waiters = [];
    let flushing = false, lastError = null, writes = 0, timer = null, backoff = 0, closed = false, stale = false, heldGen = null, inflight = 0;
    const leaseKey = 'dcpos-v2-lease:' + stationId;

    function settle() { if (queue.length || flushing) return; while (waiters.length) waiters.shift()(); }
    function schedule(ms) { if (timer || closed) return; timer = setTimeout(function () { timer = null; flush(); }, ms || 0); }
    function flush() {
      if (closed || flushing) return;
      if (!queue.length) { settle(); return; }
      flushing = true; const batch = queue.slice(0, 500); let done = false; inflight = batch.length;
      const failed = function (e) { if (done) return; done = true; flushing = false; inflight = 0; lastError = String((e && (e.name ? e.name + ': ' : '') + (e.message || '')) || e || 'the write was refused');
        backoff = Math.min(backoff ? backoff * 2 : 250, 5000); schedule(backoff); };
      let tx;
      try {
        tx = db.transaction(['journal', 'meta'], 'readwrite');
        const j = tx.objectStore('journal'), m = tx.objectStore('meta');
        batch.forEach(function (op) { if (op.row !== undefined) j.add(op.row); else m.put(op.value, op.key); });
      } catch (e) { failed(e); return; }
      tx.oncomplete = function () { if (done) return; done = true; flushing = false; inflight = 0; queue.splice(0, batch.length); writes += batch.length; lastError = null; backoff = 0;
        if (queue.length) schedule(0); else settle(); };
      tx.onerror = function () { failed(tx.error); };
      tx.onabort = function () { failed(tx.error); };
    }
    /* @storage @sync — the cursor mark is ONE row in meta, overwritten, in the same ordered queue as the facts */
    function markRow(m) { const c = clone(m); accept({ key: 'mark', value: c }); meta.mark = c; }
    /* @storage @station */
    function lastFlush() {
      const rest = queue.slice(flushing ? inflight : 0); if (!rest.length) return 0;
      try {
        const tx = db.transaction(['journal', 'meta'], 'readwrite'), j = tx.objectStore('journal'), m = tx.objectStore('meta');
        rest.forEach(function (op) { if (op.row !== undefined) j.add(op.row); else m.put(op.value, op.key); });
        tx.oncomplete = function () { writes += rest.length; };
      } catch (e) { return 0; }
      return rest.length;
    }
    function accept(op) {
      if (closed) throw new Error('this tablet\'s store is closed');
      if (lastError) throw new Error('this tablet\'s store is behind (' + lastError + ') — the row waits, in order');
      queue.push(op); schedule(0);
    }

    const persist = {
      /* @storage — the journal, read into the page */
      load: function () {
        if (stale) throw new Error('another tab wrote to this tablet while this one slept — reload this page');
        if (handedOut) throw new Error('the journal of this tablet was already read into the page — reload this page to read it again');
        const writer = heldGen != null, out = (writer && !appended) ? mirror.splice(0, mirror.length) : clone(mirror);
        if (meta.mark) out.push({ mark: clone(meta.mark) });
        if (writer) { handedOut = true; mirror.length = 0; }
        return out;
      },
      append: function (row) { if (row && row.mark !== undefined && Object.keys(row).length === 1) { markRow(row.mark); return; } const c = clone(row); accept({ row: c }); rowCount++; appended = true; if (!handedOut) mirror.push(c); },
      loadAccess: function () { return clone(meta.access); },
      saveAccess: function (a) { const c = clone(a == null ? null : a); accept({ key: 'access', value: c }); meta.access = c; },
      loadEffects: function () { return clone(meta.effects); },
      saveEffects: function (list) { const c = clone(list || []); accept({ key: 'effects', value: c }); meta.effects = c; },
      health: function () { return { pending: queue.length + (flushing ? 0 : 0), lastError: lastError, writes: writes, stale: stale, rows: rowCount, mirror: mirror.length }; },
      whenWritten: function () { return new Promise(function (r) { if (!queue.length && !flushing) r(); else { waiters.push(r); schedule(0); } }); },
      close: function () { if (!closed) lastFlush(); closed = true; if (timer) { clearTimeout(timer); timer = null; } try { db.close(); } catch (e) {} }
    };
    if (ls) {
      const readLease = function () { try { const v = JSON.parse(ls.getItem(leaseKey) || 'null'); return (v && typeof v === 'object') ? v : null; } catch (e) { return null; } };
      persist.lease = function (nonce, ms) {
        const now = Date.now(), cur = readLease();
        if (cur && cur.nonce && cur.nonce !== nonce && Number(cur.until) > now) return { ok: false, holder: String(cur.nonce).slice(0, 8), until: cur.until };
        const gen = cur ? (cur.nonce === nonce ? (Number(cur.gen) || 1) : (Number(cur.gen) || 0) + 1) : 1, same = !!(cur && cur.nonce === nonce && heldGen != null && gen === heldGen);
        ls.setItem(leaseKey, JSON.stringify({ nonce: nonce, until: now + ms, gen: gen }));
        const back = readLease();
        if (!back || back.nonce !== nonce) return { ok: false, holder: back && String(back.nonce).slice(0, 8) };
        if (heldGen != null && gen !== heldGen) stale = true;
        heldGen = gen; return { ok: true, ttlMs: ms, same: same };
      };
      persist.release = function (nonce) {
        const cur = readLease(); if (cur && cur.nonce === nonce) ls.setItem(leaseKey, JSON.stringify({ nonce: '', until: 0, gen: Number(cur.gen) || 1 }));
      };
    }
    return persist;
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { openBrowserStore: openBrowserStore };
else if (typeof window !== 'undefined') window.openBrowserStore = openBrowserStore;
