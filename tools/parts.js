#!/usr/bin/env node
/* @backup @storage — the big files in small pieces. station/app.js, hub/server.js and the others listed below are joined from src/, in the order of
   the names. Nothing is translated: a piece is the text of the file, cut where the subject changes, so nobody has to open 900 KB to change one screen.
     node tools/parts.js           writes the big files from their pieces (node tools/bundle.js does this first)
     node tools/parts.js --take    the other way: a change made in a big file goes into its piece
     node tools/parts.js --pieces  the pieces are right, whatever the big file says. What it writes over is kept beside it (server.js.before)
     node tools/parts.js --check   exit code 1 when a big file is not its pieces
   A change on both sides is refused, never guessed at: src/joined.json says what each file was, and of which pieces, when the two last matched.
   Pieces that do not make a whole file (one gone, half a function, the marks of a merge, one name made twice) are refused, with the piece and line. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), NAME = /^\d\d[a-z]?-[a-z0-9-]+\.js$/;
const PROGRAMS = {
  'station/app.js': 'src/app', 'hub/server.js': 'src/server', 'core/routedoor.js': 'src/routedoor',
  'core/ar.js': 'src/ar', 'core/pickup.js': 'src/pickup', 'hub/cardpointe.js': 'src/cardpointe',
  'core/cardonfile.js': 'src/cardonfile', 'hub/links.js': 'src/links', 'hub/services.js': 'src/services',
  'aggregates/money.js': 'src/money', 'aggregates/orders.js': 'src/orders', 'core/custform.js': 'src/custform',
  'core/reports.js': 'src/reports', 'core/production.js': 'src/production', 'core/detailedit.js': 'src/detailedit',
  'hub/authority.js': 'src/authority', 'core/station.js': 'src/station', 'hub/hub.js': 'src/hub',
  'core/route.js': 'src/route', 'core/payroll.js': 'src/payroll', 'core/asmextras.js': 'src/asmextras',
  'core/vanscan.js': 'src/vanscan', 'core/keys.js': 'src/keys'
};
/* @storage — a file's text with one kind of line end, whatever the computer */
const text = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
/* @storage — writes a file whole or not at all */
const write = (f, t) => { fs.writeFileSync(f + '.tmp', t); fs.renameSync(f + '.tmp', f); };
/* @audit — a short name for a text: two texts that differ have two names */
const sum = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);

/* @storage — a file's pieces in order, [{file, text}]; anything else in the folder is refused, so a stray copy is never built in */
function pieces(root, out) {
  const dir = path.join(root, PROGRAMS[out]), l = fs.readdirSync(dir).filter((f) => !/\.tmp$/.test(f)).sort(), odd = l.filter((f) => !NAME.test(f)), seen = new Set();
  l.forEach((f) => { const n = f.split('-')[0]; if (seen.has(n)) odd.push(f); seen.add(n); });
  if (odd.length) throw new Error(PROGRAMS[out] + '/' + odd[0] + ' is not a piece: a name is two digits of its own, a dash and small letters (12-customers.js, or 12a-gift-cards.js to go right after it)');
  return l.map((f) => ({ file: f, text: text(path.join(dir, f)) }));
}
/* @storage — the big file its pieces make */
const join = (root, out) => pieces(root, out).map((p) => p.text).join('');
/* @storage — what each program was, and of which pieces, when it last matched them */
function book(root) {
  const f = path.join(root, 'src', 'joined.json'); if (!fs.existsSync(f)) return {};
  try { return JSON.parse(text(f)); } catch (e) { throw new Error('src/joined.json cannot be read (a merge?). Take either side of it, or delete it, and run this again'); }
}
/* @storage — writes that down for the programs named, when it is not what stands there already */
function note(root, outs) {
  const b = book(root), was = JSON.stringify(b); outs.forEach((out) => { b[out] = { is: sum(text(path.join(root, out))), pieces: pieces(root, out).map((p) => p.file) }; });
  if (JSON.stringify(b) !== was) write(path.join(root, 'src', 'joined.json'), JSON.stringify(b, null, 1) + '\n');
}
/* @audit — do these pieces make a whole program? Says the first thing wrong, with its piece and line, or nothing */
function whole(root, out, sure) {
  const l = pieces(root, out), dir = PROGRAMS[out] + '/', had = (book(root)[out] || {}).pieces || [], gone = sure ? [] : had.filter((f) => !l.some((p) => p.file === f));
  if (gone.length) throw new Error(dir + gone[0] + ' is gone. If that is meant (removed, or under a new name): node tools/parts.js --pieces');
  l.forEach((p) => { if (/^(<{7}|>{7})( |$)/m.test(p.text)) throw new Error(dir + p.file + ' still has the marks of a merge (<<<<<<<)'); if (p !== l[l.length - 1] && !p.text.endsWith('\n')) throw new Error(dir + p.file + ' does not end with a line end: is it whole?'); });
  try { new vm.Script('(function (exports, require, module, __filename, __dirname) {' + l.map((p) => p.text).join('') + '\n})', { filename: 'joined' }); } catch (e) {
    let n = +(/^joined:(\d+)/.exec(e.stack) || [0, 1])[1], at = l[0]; for (at of l) { const k = at.text.split('\n').length - 1; if (n <= k) break; if (at !== l[l.length - 1]) n -= k; }
    throw new Error(dir + at.file + ' line ' + n + ': ' + e.message + '. It would not start, so nothing was written');
  }
}

/* @audit — which side changed since they last matched: '' (the same), 'pieces', 'program' or 'both' */
function changed(root, out) {
  const made = join(root, out), now = text(path.join(root, out)), was = (book(root)[out] || {}).is; if (made === now) return '';
  return sum(now) === was ? 'pieces' : sum(made) === was ? 'program' : 'both';
}
/* @audit — in words, why a program with changes on both sides is left alone */
const BOTH = (out) => out + ' and ' + PROGRAMS[out] + '/ were both changed. Nothing was written. See what you changed in ' + out + ' (git diff ' + out + '), and put it into its piece. When the pieces have everything: node tools/parts.js --pieces';

/* @storage — writes the programs from their pieces; a program changed by hand is never written over, unless the caller says the pieces are
   right, and then what stood there is kept beside it. Answers what it wrote */
function build(root, sure) {
  root = root || ROOT; const outs = Object.keys(PROGRAMS), how = outs.map((out) => [out, changed(root, out)]);
  if (!sure) how.forEach(([out, side]) => { if (side === 'program') throw new Error(out + ' was changed by hand. To keep that change: node tools/parts.js --take'); if (side === 'both') throw new Error(BOTH(out)); });
  outs.forEach((out) => whole(root, out, sure));
  const wrote = how.filter((x) => x[1]).map(([out, side]) => { const f = path.join(root, out), keep = side !== 'pieces'; if (keep) fs.copyFileSync(f, f + '.before'); write(f, join(root, out)); return out + (keep ? ' (what stood there is in ' + out + '.before)' : ''); });
  note(root, outs); return wrote;
}
/* @fold — cuts a program changed by hand at the first line of each piece and writes the pieces that changed. The other program is
   left as it is. Either all of it is written or nothing. Answers which */
function take(root) {
  root = root || ROOT; const todo = [], outs = Object.keys(PROGRAMS).filter((out) => { const side = changed(root, out); if (side === 'both') throw new Error(BOTH(out)); return side === 'program'; });
  outs.forEach((out) => {
    const now = text(path.join(root, out)), l = pieces(root, out), lost = (p) => new Error('cannot find where ' + p.file + ' starts in ' + out + ': its first line must stand there once, as it was, and in its place. Nothing was written');
    const cuts = l.map((p, i) => { if (!i) return 0; const line = '\n' + p.text.split('\n')[0] + '\n', at = now.indexOf(line) + 1; if (!at || now.indexOf(line, at) >= 0) throw lost(p); return at; });
    cuts.forEach((at, i) => { if (i && at <= cuts[i - 1]) throw lost(l[i]); });
    l.forEach((p, i) => { const t = now.slice(cuts[i], cuts[i + 1]); if (t !== p.text) todo.push([PROGRAMS[out] + '/' + p.file, t]); });
  });
  todo.forEach(([f, t]) => write(path.join(root, f), t)); if (outs.length) note(root, outs); return todo.map((x) => x[0]);
}

module.exports = { ROOT, PROGRAMS, pieces, join, changed, build, take, write };
if (require.main === module) {
  try {
    if (process.argv.includes('--check')) { const bad = Object.keys(PROGRAMS).filter((out) => changed(ROOT, out)); console.log(bad.length ? bad.join(' and ') + ' and the pieces in src/ differ: run node tools/parts.js' : 'every big file is its pieces'); process.exit(bad.length ? 1 : 0); }
    const w = process.argv.includes('--take') ? take() : build(ROOT, process.argv.includes('--pieces')); console.log(w.length ? 'wrote ' + w.join(', ') : 'nothing to do');
  } catch (e) { console.error(e.message); process.exit(1); }
}
