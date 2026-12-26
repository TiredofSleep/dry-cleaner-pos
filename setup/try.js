#!/usr/bin/env node
/* @install @hub — a look at the system on this computer only: node setup/try.js, then open the address it prints. Its records are in data/try.db;
   delete that file to start over. Not for a real shop: anything on this computer can open it. */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..'), port = process.argv[2] || '8790';
if (Number(process.versions.node.split('.')[0]) < 22) { console.error('This needs Node 22 or newer. Yours is ' + process.version + '. Get it at https://nodejs.org'); process.exit(1); }
fs.mkdirSync(path.join(root, 'data'), { recursive: true });
cp.execFileSync(process.execPath, ['tools/bundle.js'], { cwd: root, stdio: 'ignore' });
console.log('\n  Open  http://localhost:' + port + '/station/  (Ctrl+C here stops it)\n  Name the tablet Counter1, then tap "Enroll on this test hub".\n');
cp.spawn(process.execPath, ['hub/server.js', '--db', 'data/try.db', '--port', port, '--dev'], { cwd: root, stdio: 'inherit' }).on('exit', function (c) { process.exit(c || 0); });
