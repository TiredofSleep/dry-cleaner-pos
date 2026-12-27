'use strict';
const { DatabaseSync } = require('node:sqlite');

const META_KEYS = ['epoch', 'head', 'devices', 'cursors'];
const ALERT_LOAD = 1000;
const AGG_EXPR = "(CASE WHEN json_valid(body) THEN json_extract(body,'$.aggregate') END)";
const TYPE_EXPR = "(CASE WHEN json_valid(body) THEN json_extract(body,'$.type') END)";
const READ_MAX = 5000;
const PATH_OK = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/;

/* @hub @storage — an alert's version */
function alertVersion(a) { return String(a.ts || 0) + ':' + String(a.n || 0) + ':' + String(a.lastAt || 0); }
/* @hub @storage */
function alertsIntoRows(db) {
  const J = function (k) { const r = db.prepare('SELECT v FROM meta WHERE k = ?').get(k); if (!r) return null; try { return JSON.parse(r.v); } catch (e) { return null; } };
  const old = J('alerts'), oldKeys = J('alertKeys');
  if (old == null && oldKeys == null) return;
  const pa = db.prepare('INSERT OR IGNORE INTO alerts (k, body) VALUES (?, ?)'), pk = db.prepare('INSERT OR IGNORE INTO alertkeys (k) VALUES (?)');
  (Array.isArray(oldKeys) ? oldKeys : []).forEach(function (k) { if (typeof k === 'string') pk.run(k); });
  (Array.isArray(old) ? old : []).forEach(function (a) { if (a && typeof a.key === 'string') { pa.run(a.key, JSON.stringify(a)); pk.run(a.key); } });
  db.prepare('DELETE FROM meta WHERE k IN (?, ?)').run('alerts', 'alertKeys');
}
/* @hub @storage — the hub's SQLite file, locked to one process */
function openSqliteStore(file, opts) {
  opts = opts || {};
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA locking_mode = EXCLUSIVE');
    db.exec('PRAGMA journal_mode = DELETE');
    db.exec('PRAGMA synchronous = FULL');
    db.exec('BEGIN IMMEDIATE');
    db.exec('CREATE TABLE IF NOT EXISTS events (pos INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, body TEXT NOT NULL)');
    db.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    db.exec('CREATE TABLE IF NOT EXISTS quarantine (qid INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, pos INTEGER, id TEXT, body TEXT, why TEXT)');
    db.exec('CREATE TABLE IF NOT EXISTS alerts (seq INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL UNIQUE, body TEXT NOT NULL)');
    db.exec('CREATE TABLE IF NOT EXISTS alertkeys (seq INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL UNIQUE)');
    db.exec('CREATE INDEX IF NOT EXISTS events_agg ON events(' + AGG_EXPR + ', pos)');
    db.exec('CREATE INDEX IF NOT EXISTS events_type ON events(' + TYPE_EXPR + ', pos)');
    alertsIntoRows(db);
    db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('openedAt', JSON.stringify({ at: Date.now(), pid: process.pid }));
    db.exec('COMMIT');
  } catch (e) {
    try { db.close(); } catch (_) {}
    const busy = /locked|busy/i.test(String((e && e.message) || e));
    throw new Error(busy ? 'another hub process holds this store (' + file + ') — one hub per store; this one will not start'
                         : 'the hub store could not be opened (' + String((e && e.message) || e) + ')');
  }

  const q = {
    rows: db.prepare('SELECT pos, id, body FROM events ORDER BY pos'),
    ids: db.prepare('SELECT pos, id FROM events ORDER BY pos'),
    quarantineRow: db.prepare('INSERT INTO quarantine (at, pos, id, body, why) SELECT ?, pos, id, body, ? FROM events WHERE pos = ?'),
    meta: db.prepare('SELECT k, v FROM meta'),
    put: db.prepare('INSERT INTO events (pos, id, body) VALUES (?, ?, ?)'),
    setMeta: db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)'),
    maxPos: db.prepare('SELECT COALESCE(MAX(pos), 0) AS m FROM events'),
    drop: db.prepare('DELETE FROM events WHERE pos = ?')
  };
  let savedHead = 0, reconciled = false, closed = false, savedKeyCount = 0;
  const written = { alerts: 0, keys: 0, saves: 0 };
  const savedAlert = new Map();
  q.putAlert = db.prepare('INSERT OR REPLACE INTO alerts (k, body) VALUES (?, ?)');
  q.putKey = db.prepare('INSERT OR IGNORE INTO alertkeys (k) VALUES (?)');
  /* @hub @storage — a fact as stored in its row, without the position and epoch that have columns of their own */
  function bodyOf(e) { const x = Object.assign({}, e); delete x.pos; delete x.epoch; return JSON.stringify(x); }

  /* @hub @storage — the store as the hub's snapshot */
  function load() {
    const meta = {}; q.meta.all().forEach(function (r) { meta[r.k] = r.v; });
    const rows = q.rows.all();
    if (!rows.length && meta.epoch == null) return null;
    const J = function (k, d) { try { return meta[k] == null ? d : JSON.parse(meta[k]); } catch (e) { return d; } };
    const master = rows.map(factOf);
    const al = alertRows();
    return { epoch: J('epoch', null), head: J('head', 0), master: master, devices: J('devices', []), cursors: J('cursors', []), alerts: al.alerts, alertKeys: al.alertKeys };
  }
  /* @hub @storage @fact — one row as a fact */
  function factOf(r) { let e; try { e = JSON.parse(r.body); } catch (err) { e = null; } if (!e || typeof e !== 'object' || e.id !== r.id) e = { id: r.id, damaged: true }; else if (e.damaged !== undefined) delete e.damaged;     e.pos = r.pos; return e; }
  /* @hub @storage — the newest ALERT_LOAD alert rows and every alert key, as a load hands them */
  function alertRows() {
    const alerts = db.prepare('SELECT body FROM (SELECT seq, body FROM alerts ORDER BY seq DESC LIMIT ?) ORDER BY seq').all(ALERT_LOAD).map(function (r) { try { return JSON.parse(r.body); } catch (e) { return null; } }).filter(Boolean);
    const alertKeys = db.prepare('SELECT k FROM alertkeys ORDER BY seq').all().map(function (r) { return r.k; });
    savedAlert.clear(); alerts.forEach(function (a) { savedAlert.set(a.key, alertVersion(a)); }); savedKeyCount = alertKeys.length;
    return { alerts: alerts, alertKeys: alertKeys };
  }

  /* @hub @storage */
  function moveMarked(now) { pending.forEach(function (p) { q.quarantineRow.run(now, 'did not match its own hash when the hub read it', p); q.drop.run(p); }); }
  /* @hub @storage — one transaction */
  function save(snap) {
    if (closed) throw new Error('the hub store is closed');
    const alertsNow = new Map(); let nk = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (Array.isArray(snap.facts)) { if (!snap.keepMarked) moveMarked(Date.now()); }
      else if (!reconciled) {
        const kept = new Map(); (snap.master || []).forEach(function (e) { kept.set(e.pos, e.id); });
        const now = Date.now();
        q.ids.all().forEach(function (r) {
          if (kept.get(r.pos) === r.id) return;
          q.quarantineRow.run(now, 'did not verify when the hub loaded it', r.pos);
          q.drop.run(r.pos);
        });
        savedHead = q.maxPos.get().m;
      }
      const m = snap.facts || snap.master || []; let i = m.length - 1;
      if (snap.facts) i = -1; else while (i >= 0 && m[i].pos > savedHead) i--;
      for (let j = i + 1; j < m.length; j++) q.put.run(m[j].pos, m[j].id, bodyOf(m[j]));
      META_KEYS.forEach(function (k) { q.setMeta.run(k, JSON.stringify(snap[k] == null ? null : snap[k])); });
      (snap.alerts || []).forEach(function (a) { if (!a || typeof a.key !== 'string') return; const v = alertVersion(a); if (savedAlert.get(a.key) !== v) { q.putAlert.run(a.key, JSON.stringify(a)); alertsNow.set(a.key, v); } });
      const ks = snap.alertKeys || [];
      for (let j = Math.min(savedKeyCount, ks.length); j < ks.length; j++) if (typeof ks[j] === 'string') { q.putKey.run(ks[j]); nk++; }
      if (typeof opts.beforeCommit === 'function') opts.beforeCommit();
      db.exec('COMMIT');
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch (_) {}
      throw e;
    }
    if (snap.facts ? !snap.keepMarked : !reconciled) pending.clear();
    reconciled = true; savedHead = Math.max(savedHead, Number(snap.head) || 0);
    alertsNow.forEach(function (v, k) { savedAlert.set(k, v); }); savedKeyCount = Math.max(savedKeyCount, (snap.alertKeys || []).length);
    written.saves++; written.alerts += alertsNow.size; written.keys += nk;
    return true;
  }

  /* @hub @storage — closes the database once, releasing the lock that keeps a second hub off it */
  function close() { if (closed) return; closed = true; try { db.close(); } catch (_) {} }
  /* @hub @storage @fact — the facts set aside because they could not verify, with the reason, in order */
  function quarantined() { return db.prepare('SELECT pos, id, why FROM quarantine ORDER BY qid').all().map(function (r) { return { pos: r.pos, id: r.id, why: r.why }; }); }
  /* @storage @backup — a consistent copy of the WHOLE database */
  function copyTo(dest) {
    if (closed) throw new Error('the hub store is closed');
    if (require('fs').existsSync(dest)) throw new Error('the copy goes to a new file only — ' + dest + ' is already there');
    db.prepare('VACUUM INTO ?').run(String(dest));
    return dest;
  }

  const pending = new Set();
  const r = {
    count: db.prepare('SELECT COUNT(*) AS n FROM events'),
    page: db.prepare('SELECT pos, id, body FROM events WHERE pos > ? ORDER BY pos LIMIT ?'),
    range: db.prepare('SELECT pos, id, body FROM events WHERE pos > ? AND pos <= ? ORDER BY pos LIMIT ?'),
    byId: db.prepare('SELECT pos, id, body FROM events WHERE id = ?'),
    hashById: db.prepare("SELECT pos, CASE WHEN json_valid(body) THEN json_extract(body,'$.hash') END AS h FROM events WHERE id = ?"),
    idAt: db.prepare('SELECT id FROM events WHERE pos = ?'),
    below: db.prepare('SELECT COALESCE(MAX(pos), 0) AS m FROM events WHERE pos < ?'),
    hashes: db.prepare("SELECT pos, id, CASE WHEN json_valid(body) THEN json_extract(body,'$.hash') END AS h FROM events WHERE pos > ? AND pos <= ? ORDER BY pos LIMIT ?"),
    aggAfter: db.prepare('SELECT pos, id, body FROM events INDEXED BY events_agg WHERE ' + AGG_EXPR + ' = ? AND pos > ? ORDER BY pos LIMIT ?'),
    aggCount: db.prepare('SELECT COUNT(*) AS n FROM events INDEXED BY events_agg WHERE ' + AGG_EXPR + ' = ? AND pos > ?'),
    aggAt: db.prepare('SELECT ' + AGG_EXPR + ' AS a FROM events WHERE pos = ?'),
    aggKeys: db.prepare("SELECT pos, id, json_extract(body,'$.hlc') AS h, json_extract(body,'$.station') AS st, json_extract(body,'$.sseq') AS sq, json_type(body,'$.sseq') AS sqt FROM events INDEXED BY events_agg WHERE " + AGG_EXPR + ' = ? AND pos > ? AND pos <= ? ORDER BY pos LIMIT ?'),
    bodiesAt: db.prepare('SELECT pos, id, body FROM events WHERE pos IN (SELECT value FROM json_each(?)) ORDER BY pos'),
    typeAfter: db.prepare('SELECT pos, id, body FROM events INDEXED BY events_type WHERE ' + TYPE_EXPR + ' = ? AND pos > ? ORDER BY pos LIMIT ?'),
    heldText: db.prepare('SELECT pos, id, body FROM events INDEXED BY events_type WHERE ' + TYPE_EXPR + ' = ? AND json_extract(body, ?) = ? AND pos > ? ORDER BY pos LIMIT ?')
  };
  /* @hub @storage — a read's row count as a whole number from 1 to READ_MAX */
  function lim(n) { const k = Number(n); if (!Number.isInteger(k) || k < 1) throw new Error('a store read takes a row count of at least 1'); return Math.min(k, READ_MAX); }
  /* @hub @storage — a keyset read filled to n rows past the marked ones */
  function fill(fetch, p, n) {
    const out = []; let after = Number(p) || 0;
    for (;;) {
      const want = n - out.length, rows = fetch(after, want);
      for (let i = 0; i < rows.length; i++) if (!pending.has(rows[i].pos)) out.push(rows[i]);
      if (rows.length < want || out.length >= n) return out;
      after = rows[rows.length - 1].pos;
    }
  }
  /* @hub @storage @fact — the facts after position p, in order, at most n */
  function pageAfter(p, n) { return fill(function (a, k) { return r.page.all(a, k); }, p, lim(n)).map(factOf); }
  /* @hub @storage @fact — the facts after p up to and including q, in order, at most n */
  function range(p, q2, n) { return fill(function (a, k) { return r.range.all(a, Number(q2) || 0, k); }, p, lim(n)).map(factOf); }
  /* @hub @storage @backup — the rows after p up to q as stored */
  function rawRange(p, q2, n) { return fill(function (a, k) { return r.range.all(a, Number(q2) || 0, k); }, p, lim(n)).map(function (x) { return { pos: x.pos, id: x.id, body: x.body }; }); }
  /* @hub @storage @fact — one fact by its id, or null */
  function byId(id) { const x = r.byId.get(String(id)); return x && !pending.has(x.pos) ? factOf(x) : null; }
  /* @hub @storage @sync — a fact's position and hash by its id */
  function hashById(id) { const x = r.hashById.get(String(id)); return x && !pending.has(x.pos) ? { pos: x.pos, hash: x.h == null ? null : String(x.h) } : null; }
  /* @hub @storage @audit */
  function hashes(p, q2, n) { return fill(function (a, k) { return r.hashes.all(a, Number(q2) || 0, k); }, p, lim(n)).map(function (x) { return { pos: x.pos, id: x.id, hash: x.h == null ? null : String(x.h) }; }); }
  /* @hub @storage */
  function maxPos(skip) { let m = Number(q.maxPos.get().m); while (m > 0 && (pending.has(m) || (skip && skip.has(m)))) m = Number(r.below.get(m).m); return m; }
  /* @hub @storage — the id held at a position, or null */
  function idAt(p) { const x = r.idAt.get(Number(p) || 0); return x && !pending.has(Number(p)) ? x.id : null; }
  /* @hub @storage @fold — one aggregate's facts after p, in position order, at most n */
  function aggAfter(agg, p, n) { return fill(function (a, k) { return r.aggAfter.all(String(agg), a, k); }, p, lim(n)).map(factOf); }
  /* @hub @storage @fold — how many of one aggregate's facts lie after p */
  function aggCountAfter(agg, p) { const after = Number(p) || 0; let n = Number(r.aggCount.get(String(agg), after).n); pending.forEach(function (pos) { if (pos > after) { const x = r.aggAt.get(pos); if (x && x.a === String(agg)) n--; } }); return n; }
  /* @hub @storage @fold — one aggregate's facts after p up to q as ordering keys only */
  function aggKeys(agg, p, q2, n) {
    return fill(function (a, k) { return r.aggKeys.all(String(agg), a, Number(q2) || 0, k); }, p, lim(n)).map(function (x) {
      const key = { pos: x.pos, id: x.id, station: x.st, hlc: x.h == null ? undefined : JSON.parse(x.h) };
      if (x.sqt === 'null') key.sseq = null; else if (x.sqt != null) key.sseq = x.sq;
      return key;
    });
  }
  /* @hub @storage @fold — the facts at these positions, in position order */
  function bodiesAt(positions) {
    const ps = (positions || []).map(Number).filter(function (x) { return Number.isInteger(x) && !pending.has(x); }), out = [];
    for (let i = 0; i < ps.length; i += 2000) r.bodiesAt.all(JSON.stringify(ps.slice(i, i + 2000))).forEach(function (x) { out.push(factOf(x)); });
    return out.sort(function (a, b) { return a.pos - b.pos; });
  }
  /* @hub @storage @fact — the facts of any of these types after p, in position order, at most n */
  function typesAfter(types, p, n) {
    const k = lim(n), all = [];
    Array.from(new Set((types || []).map(String))).forEach(function (t) { fill(function (a, m) { return r.typeAfter.all(t, a, m); }, p, k).forEach(function (x) { all.push(x); }); });
    return all.sort(function (a, b) { return a.pos - b.pos; }).slice(0, k).map(factOf);
  }
  /* @hub @storage @fact — THE ID RULE's "known" */
  function heldIn(type, dotted, v) {
    if (!PATH_OK.test(String(dotted))) throw new Error('heldIn: a payload path is names and dots only');
    const at = function (o) { return String(dotted).split('.').reduce(function (x, k2) { return (x != null && typeof x === 'object') ? x[k2] : undefined; }, o); };
    const hit = function (rows) { for (let i = 0; i < rows.length; i++) { if (pending.has(rows[i].pos)) continue; const e = factOf(rows[i]); if (!e.damaged && at(e.payload) === v) return true; } return false; };
    let after = 0;
    for (;;) {
      const rows = typeof v === 'string' ? r.heldText.all(String(type), '$.payload.' + dotted, v, after, 1000) : r.typeAfter.all(String(type), after, 1000);
      if (hit(rows)) return true;
      if (rows.length < 1000) return false;
      after = rows[rows.length - 1].pos;
    }
  }
  /* @hub @storage @fact */
  function naming(type, dotted, v) {
    if (!PATH_OK.test(String(dotted))) throw new Error('naming: a payload path is names and dots only');
    const at = function (o) { return String(dotted).split('.').reduce(function (x, k2) { return (x != null && typeof x === 'object') ? x[k2] : undefined; }, o); }, out = [];
    let after = 0;
    for (;;) {
      const rows = r.heldText.all(String(type), '$.payload.' + dotted, String(v), after, 1000);
      rows.forEach(function (x) { if (pending.has(x.pos)) return; const e = factOf(x); if (!e.damaged && at(e.payload) === v) out.push(e); });
      if (rows.length < 1000) return out;
      after = rows[rows.length - 1].pos;
    }
  }
  /* @hub @storage — the store's meta without its facts */
  function loadMeta() {
    const meta = {}; q.meta.all().forEach(function (x) { meta[x.k] = x.v; });
    if (Number(r.count.get().n) === 0 && meta.epoch == null) return null;
    const J = function (k, d) { try { return meta[k] == null ? d : JSON.parse(meta[k]); } catch (e) { return d; } };
    const al = alertRows();
    return { epoch: J('epoch', null), head: J('head', 0), devices: J('devices', []), cursors: J('cursors', []), alerts: al.alerts, alertKeys: al.alertKeys };
  }
  /* @hub @storage — positions the hub will not keep */
  function markPending(positions) { (positions || []).forEach(function (p) { const k = Number(p); if (Number.isInteger(k)) pending.add(k); }); return pending.size; }
  const reads = { count: function () { return Number(r.count.get().n) - pending.size; }, maxPos: maxPos, hashes: hashes, naming: naming, pageAfter: pageAfter, range: range, rawRange: rawRange,
    byId: byId, hashById: hashById, idAt: idAt, aggAfter: aggAfter, aggCountAfter: aggCountAfter, aggKeys: aggKeys, bodiesAt: bodiesAt, typesAfter: typesAfter, heldIn: heldIn,
    loadMeta: loadMeta, markPending: markPending, pending: function () { return Array.from(pending).sort(function (a, b) { return a - b; }); } };
  return { load: load, save: save, close: close, quarantined: quarantined, file: file, written: function () { return Object.assign({}, written); }, copyTo: copyTo, reads: reads };
}

module.exports = { openSqliteStore: openSqliteStore, ALERT_LOAD: ALERT_LOAD };
