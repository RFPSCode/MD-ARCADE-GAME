// Worker for tools/fb_test.js: runs the Firebase server (firebase/functions/server.js + core.js) on a fake Firestore.
'use strict';
const { parentPort, workerData } = require('worker_threads');
const path = require('path');
const fake = require('./fake_firestore')();
const core = require(path.join(__dirname, '..', 'firebase', 'functions', 'core.js'));
const server = require(path.join(__dirname, '..', 'firebase', 'functions', 'server.js'))(fake, core);
const realNow = Date.now; let skew = 0; Date.now = () => realNow() + skew;
const { sab } = workerData, flag = new Int32Array(sab, 0, 1), len = new Int32Array(sab, 4, 1), buf = new Uint8Array(sab, 8);
const reply = (o) => { const b = Buffer.from(JSON.stringify(o)); if (b.length > buf.length) throw new Error('reply too big'); buf.set(b); len[0] = b.length; Atomics.store(flag, 0, 1); Atomics.notify(flag, 0); };
const J = (s) => JSON.parse(s);
parentPort.on('message', async (m) => {
  try {
    if (m.op === 'run') reply({ v: await server.run(m.req) });
    else if (m.op === 'reset') { server.reset(); reply({ v: true }); }
    else if (m.op === 'skew') { skew = m.ms; reply({ v: true }); }
    else if (m.op === 'admin') { const d = fake.docs.get('meta/admin'); reply({ v: d ? J(d.j) : null }); }
    else if (m.op === 'setAdmin') { const d = fake.docs.get('meta/admin'); d.j = JSON.stringify(m.admin); server.reset(); reply({ v: true }); }
    else if (m.op === 'student') { const d = [...fake.docs.entries()].find(([k, v]) => k.startsWith('students/') && v.cid === m.cid && v.seat === m.seat); reply({ v: d ? J(d[1].j) : null }); }
    else if (m.op === 'stats') reply({ v: Object.assign({ docs: fake.docs.size, paths: [...fake.docs.keys()].map((k) => k.split('/')[0] + (k.includes('/logs/') ? '/logs' : '')).reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {}) }, fake.stats) });
  } catch (e) { reply({ err: String(e && e.stack || e) }); }
});
