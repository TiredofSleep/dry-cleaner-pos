#!/usr/bin/env node
/* @audit @storage — checks tools/parts.js itself: every big file is its pieces, none is too big for one look, and a change on either side is never
   lost. Each rule is shown a planted mistake. Works in a copy in the temp folder; changes nothing here. node tools/pieces-check.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), P = require('./parts.js'), F = require('./find.js'), ROOT = P.ROOT, LIMIT = 26 * 1024;
let bad = 0; const say = (ok, what, got) => { if (!ok) bad++; console.log((ok ? '  ok    ' : '  WRONG ') + what + (ok || got === undefined ? '' : ': ' + JSON.stringify(got).slice(0, 300))); };
/* @audit — what is wrong with one piece */
const wrong = (dir, p) => Buffer.byteLength(p.text) > LIMIT ? 'too big' : !/^\/\* (@[a-z]+ )+— /.test(p.text) || !p.text.split('\n')[0].includes('(' + dir + '/' + p.file + ')') ? 'does not say what it is' : '';
const outs = Object.keys(P.PROGRAMS), odd = outs.reduce((o, f) => o.concat(P.pieces(ROOT, f).map((p) => [P.PROGRAMS[f] + '/' + p.file, wrong(P.PROGRAMS[f], p)]).filter((x) => x[1])), []);
say(outs.every((f) => !P.changed(ROOT, f)), outs.length + ' big files are exactly their pieces', outs.filter((f) => P.changed(ROOT, f)));
say(!odd.length, 'every piece is small and says what it is', odd);
const one = P.pieces(ROOT, outs[0])[0]; say(wrong('src/app', { file: one.file, text: one.text + 'x'.repeat(LIMIT) }) === 'too big' && !!wrong('src/app', { file: one.file, text: one.text.slice(5) }), '   and one that is not is seen');
const big = ['core', 'aggregates', 'sync', 'store', 'hub', 'station', 'setup', 'tools'].reduce((o, d) => o.concat(F.files(d)), []).filter((f) => fs.statSync(path.join(ROOT, f)).size > 45 * 1024); say(!big.length, 'no other file is over 45 KB (split it: add it to the list in tools/parts.js)', big);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dcpos-pieces-')), at = (f) => path.join(dir, f), get = (f) => fs.readFileSync(at(f), 'utf8'), put = (f, t) => fs.writeFileSync(at(f), t), tried = (fn) => { try { fn(); return ''; } catch (e) { return e.message; } };
const fresh = () => { fs.rmSync(dir, { recursive: true, force: true }); fs.cpSync(path.join(ROOT, 'src'), at('src'), { recursive: true }); outs.forEach((f) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), at(f)); }); };
const A = 'src/ar/02-owed.js', B = 'src/ar/05-statement-send.js', AR = 'core/ar.js', M = 'src/money/01-cash.js', top = (f, line) => { const t = get(f), i = f === AR ? t.indexOf('(' + A + ') */\n') : t.indexOf('\n'); put(f, t.slice(0, t.indexOf('\n', i) + 1) + line + '\n' + t.slice(t.indexOf('\n', i) + 1)); };
const refused = (what, how, re) => { fresh(); how(); const was = get(AR), m = tried(() => P.build(dir)); say(re.test(m) && get(AR) === was, what, m || 'it was built'); };
try {
  fresh(); top(A, '// mine'); say(!tried(() => P.build(dir)) && get(AR).includes('// mine'), 'a change in a piece reaches the big file');
  fresh(); top(AR, '// hand'); say(/--take/.test(tried(() => P.build(dir))) && get(AR).includes('// hand'), 'a change made in the big file is not written over'); say(!tried(() => P.take(dir)) && get(A).includes('// hand') && !tried(() => P.build(dir)), '   and goes into its piece when asked');
  top(M, '// mine'); top(AR, '// more'); say(/--take/.test(tried(() => P.build(dir))) && !tried(() => P.take(dir)) && !tried(() => P.build(dir)) && get(A).includes('// more') && get('aggregates/money.js').includes('// mine'), 'one file by hand and a piece of another: both are kept');
  fresh(); top(AR, '// hand'); top(A, '// mine'); say([P.build, P.take].every((f) => /both changed/.test(tried(() => f(dir)))), 'changed on both sides: refused'); P.build(dir, true); say(get(AR + '.before').includes('// hand') && get(AR).includes('// mine'), '   until somebody says the pieces are right, and then the other is kept beside it');
  refused('a piece that is gone is refused by name', () => fs.unlinkSync(at(B)), /05-statement-send\.js is gone/); refused('a piece cut off halfway is refused', () => put(B, get(B).slice(0, 9000)), /line/);
  refused('one name made in two pieces is refused, with the piece', () => { top(A, 'const twiceMade = 1;'); top(B, 'const twiceMade = 2;'); }, /05-statement-send\.js line \d+: .*twiceMade/); refused('the marks of a merge are refused', () => top(B, '<<<<<<< HEAD'), /merge/);
  refused('a stray copy is refused', () => fs.copyFileSync(at(B), at('src/ar/05-statement-send copy.js')), /not a piece/); refused('an unreadable src/joined.json is refused', () => put('src/joined.json', '<<<<<<< HEAD'), /joined\.json/);
  fresh(); put('src/ar/02a-more.js', '/* @ar — more (src/ar/02a-more.js) */\nconst extraPiece = 1;\n'); say(!tried(() => P.build(dir)) && get(AR).includes('extraPiece'), 'a new piece goes in between');
  const crlf = (f) => put(f, get(f).replace(/\n/g, '\r\n')); fresh(); crlf(AR); crlf(A); say(!P.changed(dir, AR), 'Windows line ends change nothing');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(bad ? '\n' + bad + ' WRONG' : '\nAll good.'); process.exit(bad ? 1 : 0);
