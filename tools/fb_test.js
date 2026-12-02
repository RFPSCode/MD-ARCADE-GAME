// Runs the same class scenario as tools/gas_test.js against the Firebase version of the server
// (firebase/functions/server.js on an in-memory Firestore). "clearCache" here throws away the server's
// memory copy, so every later request has to read the data back from Firestore.  Usage: node tools/fb_test.js
'use strict';
const fs = require('fs'), path = require('path'), { Worker } = require('worker_threads');
const sab = new SharedArrayBuffer(8 + 16 * 1024 * 1024), flag = new Int32Array(sab, 0, 1), len = new Int32Array(sab, 4, 1), buf = new Uint8Array(sab, 8);
const worker = new Worker(path.join(__dirname, 'fb_worker.js'), { workerData: { sab } });
function rpc(msg) {
  Atomics.store(flag, 0, 0); worker.postMessage(msg); Atomics.wait(flag, 0, 0, 60000);
  if (Atomics.load(flag, 0) !== 1) throw new Error('worker timeout');
  const o = JSON.parse(Buffer.from(buf.slice(0, len[0])).toString());
  if (o.err) throw new Error(o.err); return o.v;
}
// the worker must be running before the first Atomics.wait
const t0 = Date.now(); while (Date.now() - t0 < 600) { /* let the worker start */ } 
let src = fs.readFileSync(path.join(__dirname, 'gas_test.js'), 'utf8');
src = src.slice(src.indexOf("ok(JSON.parse(ctx.doGet"));
const swap = (a, b) => { if (!src.includes(a)) throw new Error('gas_test.js changed: ' + a); src = src.split(a).join(b); };
swap("JSON.parse(ctx.doGet({ parameter: { action: 'ping' } }).s).status === 'ok'", "post({ action: 'ping' }).server === 'firebase'");
swap("JSON.parse(props.ADMIN_SEC).caps[id].a", "rpc({ op: 'admin' }).sec.caps[id].a");
swap("{ const st = JSON.parse(props.ADMIN_SEC); st.lockUntil = 0; props.ADMIN_SEC = JSON.stringify(st); clearCache(); }", "{ const a = rpc({ op: 'admin' }); a.sec.lockUntil = 0; rpc({ op: 'setAdmin', admin: a }); }");
swap("sheets.Students.data.find((r) => r[2] === '1')[4]", "rpc({ op: 'student', cid: '501', seat: 1 }).pw");
swap("vm.runInContext('globalThis.__rn = Date.now; Date.now = () => __rn() + 4000;', ctx);", "rpc({ op: 'skew', ms: 4000 });");
swap("vm.runInContext('Date.now = __rn;', ctx);", "rpc({ op: 'skew', ms: 0 });");
swap("console.log('fails:', fails);", "");
src = src.replace(/process\.exit\(fails \? 1 : 0\);\s*$/, 'process.exitCode = fails ? 1 : 0;');
const post = (o) => rpc({ op: 'run', req: o });
const clearCache = () => rpc({ op: 'reset' });
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
eval(src + `
// ---- Firebase only: deleting a class removes its documents; importing the Apps Script export ----
{
  const T2 = { ttoken: rpc({ op: 'admin' }).sec.tokens.slice(-1)[0].t };
  ok(!post({ action: 'timport', data: { classes: [], students: [] } }).ok, 'import needs a teacher token');
  post(Object.assign({ action: 'tclass', op: 'create', cid: '602', name: '六年二班' }, T2));
  post(Object.assign({ action: 'troster', cid: '602', rows: [{ seat: 1, name: '甲' }, { seat: 2, name: '乙' }] }, T2));
  clearCache();
  let v = post(Object.assign({ action: 'tsync', cid: '602' }, T2));
  ok(v.ok && v.students.length === 2, 'new class and roster read back from Firestore');
  post(Object.assign({ action: 'tclass', op: 'delete', cid: '602' }, T2));
  clearCache();
  ok(rpc({ op: 'stats' }).paths.students === 2, 'deleting a class deletes its student documents');
  const data = { classes: [{ cid: '701', name: '七年一班', mode: 'free', track: 'shooter', boss: 'hard', maxLevel: 12, session: null }],
    students: [{ sid: '701_01', cid: '701', seat: 1, name: '小明', pw: '0472', token: '', coins: 321, earned: 400, seen: 0, prog: { 'shooter-1': { n: 1, stars: 3 } }, used: {}, tasks: {}, td: { wave: 2, hp: 9, towers: [], tid: 0, fought: 4, tries: 0, last: null } }],
    games: [] };
  const im = post(Object.assign({ action: 'timport', data }, T2));
  ok(im.ok && im.imported.students === 1 && im.imported.classes === 1, 'Apps Script export imported');
  clearCache();
  v = post(Object.assign({ action: 'tsync', cid: '701' }, T2));
  ok(v.ok && v.cls.track === 'shooter' && v.cls.maxLevel === 12 && v.students[0].coins === 321 && v.students[0].td.hp === 9, 'imported class settings, coins and castle survive a reload');
  const lg = post({ action: 'login', cid: '701', seat: 1, pw: '0472' });
  ok(lg.ok && lg.me.coins === 321 && lg.me.prog['shooter-1'], 'imported student can sign in with the old password');
  ok(rpc({ op: 'stats' }).paths.students === 1, 'old students replaced by the import');
  ok(post({ action: 'ping' }).students === 1, 'ping counts the students');
}
console.log('firestore:', JSON.stringify(rpc({ op: 'stats' })));
console.log('fails:', fails);
worker.terminate();
`);
