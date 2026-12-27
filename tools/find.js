#!/usr/bin/env node
/* @search — finds the place to change without reading files: every labelled function with its small file and line, from the labels in the code.
     node tools/find.js                 every piece and every other file, one line each
     node tools/find.js refund          everything labelled @refund, or with "refund" in its name or label
     node tools/find.js card pickup     both words
   The big joined files and station/v2.bundle.js are left out: their pieces in src/ are what one changes. */
'use strict';
const fs = require('fs'), path = require('path'), P = require('./parts.js'), ROOT = P.ROOT;
const OUT = Object.keys(P.PROGRAMS).concat('station/v2.bundle.js', 'station/zxing.js', 'station/zbar.js', 'station/qrcode.js');
/* @search — every script one may change, small files and pieces */
function files(dir) { return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).reduce((o, e) => { const f = dir + '/' + e.name; return e.isDirectory() ? o.concat(files(f)) : /\.js$/.test(f) && OUT.indexOf(f) < 0 ? o.concat(f) : o; }, []); }
/* @search — a file's labels: the line, the words, and the name of what stands right under it */
function labels(f) {
  const L = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n'), o = [];
  L.forEach((l, i) => { const m = /^\s*\/\*\s*((?:@[a-z]+\s*)+)(?:—\s*(.*?))?\s*(\*\/.*)?$/.exec(l); if (!m) return; const next = L[i + 1] || '', n = /(?:function\*?\s+|const\s+|let\s+|var\s+)([\w$]+)|^\s*([\w$.]+)\s*[:=]\s*(?:async\s*)?function|path: '([^']+)'/.exec(next); o.push({ at: f + ':' + (i + 1), tags: m[1].trim().split(/\s+/), say: m[2] || '', name: n ? n[1] || n[2] || n[3] : '' }); });
  return o;
}
module.exports = { files, labels };
if (require.main === module) {
  const words = process.argv.slice(2).map((w) => w.toLowerCase().replace(/^@/, '')), all = ['core', 'aggregates', 'sync', 'store', 'hub', 'station', 'setup', 'tools', 'src'].reduce((o, d) => o.concat(files(d)), []);
  if (!words.length) all.forEach((f) => { const l = labels(f)[0]; console.log(f + ' (' + Math.round(fs.statSync(path.join(ROOT, f)).size / 1024) + ' KB)' + (/^src\//.test(f) && l ? '  ' + l.say.replace(/ \(src\/.*$/, '') : '')); });
  else {
    const hit = all.reduce((o, f) => o.concat(labels(f)), []).map((l) => Object.assign(l, { good: words.reduce((n, w) => n + (l.tags.indexOf('@' + w) >= 0 ? 2 : (l.name + ' ' + l.say + ' ' + l.at).toLowerCase().indexOf(w) >= 0 ? 1 : -99), 0) + (l.name.toLowerCase().indexOf(words[0]) >= 0 ? 2 : 0) })).filter((l) => l.good > 0).sort((a, b) => b.good - a.good);
    hit.slice(0, 60).forEach((l) => console.log(l.at + '  ' + (l.name ? l.name + ' ' : '') + (l.say ? '— ' + l.say.slice(0, 140) : l.tags.join(' ')))); console.log(hit.length ? (hit.length > 60 ? 'and ' + (hit.length - 60) + ' more: add a word' : hit.length + ' found') : 'nothing carries ' + (words.length > 1 ? 'all of those words' : 'that word') + '; the words that are used are in CLAUDE.md');
  }
}
