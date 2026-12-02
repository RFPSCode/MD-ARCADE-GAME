// Runs backend/Code.gs in Node with fake Apps Script services (sheets in memory) and plays a class:
// teacher creates a class and roster, a student logs in, clears a level, buys a tower, fights a wave,
// then a teacher-mode round with a deadline and a class battle. Usage: node tools/gas_test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'Code.gs'), 'utf8');

function fakeSheet(name) {
  const data = [];
  const rng = (r, c, nr, nc) => ({
    setValues(v) { for (let i = 0; i < nr; i++) { data[r - 1 + i] = data[r - 1 + i] || []; for (let j = 0; j < nc; j++) data[r - 1 + i][c - 1 + j] = v[i][j]; } return this; },
    getValues() { return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((data[r - 1 + i] || [])[c - 1 + j] ?? ''))); },
    getDisplayValues() { return this.getValues().map((row) => row.map((x) => String(x))); },
    clearContent() { for (let i = 0; i < nr; i++) if (data[r - 1 + i]) for (let j = 0; j < nc; j++) data[r - 1 + i][c - 1 + j] = ''; while (data.length && data[data.length - 1].every((x) => x === '')) data.pop(); return this; },
    setNumberFormat() { return this; }, getValue() { return this.getValues()[0][0]; }, setValue(v) { return this.setValues([[v]]); },
  });
  return { name, data, appendRow(r) { data.push(r.slice()); }, setFrozenRows() {}, getLastRow: () => data.length, getRange: rng };
}
const sheets = {}, props = {}, cache = {};
const ss = { getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = fakeSheet(n)), getId: () => 'x', setSpreadsheetTimeZone() {} };
const ctx = {
  SpreadsheetApp: { getActive: () => ss, flush() {}, openById: () => ss, create: () => ss },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, getAll: (ks) => Object.fromEntries(ks.map((k) => [k, cache[k] ?? null])), putAll: (o) => Object.assign(cache, o), remove: (k) => { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { createTextOutput: (s) => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
  Utilities: { formatDate: (d) => new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 19).replace('T', ' ') },
  console,
};
vm.createContext(ctx); vm.runInContext(src, ctx);
const post = (o) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(o) } }).s);
const clearCache = () => Object.keys(cache).forEach((k) => delete cache[k]);
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };

ok(JSON.parse(ctx.doGet({ parameter: { action: 'ping' } }).s).status === 'ok', 'ping');
// ---- teacher sign-in: captcha + lock-out + token ----
const capAnswer = (id) => JSON.parse(props.ADMIN_SEC).caps[id].a; // the test reads the answer from the server's store
const cap = () => { const c = post({ action: 'captcha' }); return { cap: c.id, capAns: capAnswer(c.id), svg: c.svg }; };
{ const c = cap(); ok(/^<svg/.test(c.svg) && !c.svg.includes(c.capAns), 'captcha is an SVG picture without the answer as text'); }
ok(!post({ action: 'tclass', op: 'create', cid: '999', user: 'admin', pass: '8888' }).ok, 'password alone no longer works for teacher actions');
{ const c = cap(); const r = post(Object.assign({ action: 'tlogin', user: 'admin', pass: '8888' }, c, { capAns: 'ZZZZ' })); ok(!r.ok && /驗證碼/.test(r.error), 'wrong captcha rejected'); }
{ const c = cap(); post(Object.assign({ action: 'tlogin', user: 'admin', pass: '8888' }, c, { capAns: 'ZZZZ' })); const r = post(Object.assign({ action: 'tlogin', user: 'admin', pass: '8888' }, c)); ok(!r.ok, 'a captcha can be used only once'); }
ok(!post(Object.assign({ action: 'tlogin', user: 'admin', pass: 'nope' }, cap())).ok, 'wrong teacher password rejected');
{ let r; for (let i = 0; i < 2; i++) r = post(Object.assign({ action: 'tlogin', user: 'admin', pass: 'guess' + i }, cap())); ok(!r.ok && r.locked, '5 failures lock teacher sign-in'); }
{ const r = post(Object.assign({ action: 'tlogin', user: 'admin', pass: '8888' }, cap())); ok(!r.ok && r.locked, 'still locked even with the right password'); }
{ const st = JSON.parse(props.ADMIN_SEC); st.lockUntil = 0; props.ADMIN_SEC = JSON.stringify(st); clearCache(); }
const TL = post(Object.assign({ action: 'tlogin', user: 'admin', pass: '8888' }, cap()));
ok(TL.ok && TL.ttoken && TL.ttoken.length >= 24, 'teacher signs in with captcha and gets a token');
const T = { ttoken: TL.ttoken };
ok(post(Object.assign({ action: 'tclass', op: 'create', cid: '501', name: '五年一班' }, T)).ok, 'class created');
const ro = post(Object.assign({ action: 'troster', cid: '501', rows: [{ seat: 1, name: '王小明' }, { seat: 2, name: '李小華', pw: '0472' }], pwMode: 'keep' }, T));
ok(ro.ok && ro.imported === 2, 'roster imported');
clearCache(); // force a reload from the sheets: passwords must survive as text
const cls = post({ action: 'classes' });
ok(cls.classes.length === 1 && cls.classes[0].name === '五年一班', 'class list from the sheet');
const l2 = post({ action: 'login', cid: '501', seat: 2, pw: '472' });
ok(l2.ok, 'leading-zero password 0472 accepted as 472');
const pw1 = sheets.Students.data.find((r) => r[2] === '1')[4];
const me = post({ action: 'login', cid: '501', seat: 1, pw: pw1 });
ok(me.ok && me.me.coins === 60, 'student 1 logs in with a generated password');
const A = (o) => post(Object.assign({ sid: me.me.sid, token: me.token }, o));
let r = A({ action: 'clear', level: 'topdown-1', total: 2 });
ok(r.ok && r.reward.amt === 23 && r.me.coins === 83, 'free mode: clear pays 23 (25 × 0.6 × 1.5)');
r = A({ action: 'fight' }); ok(!r.ok, 'a wave needs 2 cleared levels');
r = A({ action: 'clear', level: 'topdown-2', total: 2 });
ok(r.ok && r.reward.amt === 15 && r.me.coins === 98, 'review level pays 15 (25 × 0.4 × 1.5)');
r = A({ action: 'place', x: 5, y: 3, type: 'archer' }); ok(r.ok && r.me.coins === 48, 'tower bought');
{ const T0 = r.me.td.towers[0];
  let u = A({ action: 'upgrade', tid: T0.id }); ok(!u.ok && /路線/.test(u.error), 'Lv1 → Lv2 must pick a path');
  ok(A({ action: 'place', x: 6, y: 1, type: 'poison' }).ok === false, 'starter poison tower is buyable but coins run out (48 < 70)'); }
r = A({ action: 'fight' }); ok(r.ok && r.fight && r.me.td.fought === 2, 'wave 1 fought on the server: ' + (r.fight && r.fight.result));
r = A({ action: 'fight' }); ok(!r.ok, 'wave 2 needs another cleared level');
// teacher mode round
// sell refunds 80%; switching the class track moves everyone to that track's map and refunds towers on the new path
r = A({ action: 'sync' }); const c0 = r.me.coins, tid = r.me.td.towers[0].id;
r = A({ action: 'sell', tid }); ok(r.ok && r.me.coins === c0 + 40, 'sell refunds 80% (40 of 50)');
r = A({ action: 'place', x: 3, y: 5, type: 'archer' }); const c1 = r.me.coins;
post(Object.assign({ action: 'tset', cid: '501', track: 'shooter' }, T));
r = A({ action: 'sync' }); ok(r.me.td.towers.every((t) => !(t.x === 3 && t.y === 5)) && r.me.coins === c1 + 50, 'tower on the new map path refunded in full');
r = A({ action: 'place', x: 3, y: 5, type: 'archer' }); ok(!r.ok, 'cannot build on the space map path');
post(Object.assign({ action: 'tset', cid: '501', track: 'topdown' }, T));
// level gate: the teacher opens levels up to N, the server refuses anything beyond (free mode, one by one)
post(Object.assign({ action: 'tset', cid: '501', maxLevel: 2 }, T));
{ const r = A({ action: 'clear', level: 'topdown-3', total: 2 }); ok(!r.ok && r.blocked && /開放到第 2 關/.test(r.error), 'level above the teacher limit is refused: ' + r.error); }
{ const r = A({ action: 'clear', level: 'shooter-1', total: 2 }); ok(!r.ok && r.blocked, 'level of another track is refused'); }
{ const r = A({ action: 'buyhint', level: 'topdown-3', kind: 'hint' }); ok(!r.ok, 'no hints for a closed level'); }
clearCache();
ok(!post({ action: 'theal', cid: '501', sid: '*' }).ok, 'healing needs a teacher token');
{ const h = post(Object.assign({ action: 'theal', cid: '501', sid: '*' }, T));
  ok(h.ok && h.students.length && h.students.every((x) => x.td.hp === 20), 'teacher heals the whole class to 20 (healed ' + h.healed + ')');
  ok(A({ action: 'sync' }).me.td.hp === 20, 'student sees the healed castle'); }
{ const r = A({ action: 'sync' }); ok(r.cls.maxLevel === 2, 'students see the limit'); }
post(Object.assign({ action: 'tset', cid: '501', maxLevel: 40 }, T));
{ const r = A({ action: 'clear', level: 'topdown-5', total: 2 }); ok(!r.ok && /前一關/.test(r.error), 'free mode: cannot skip ahead'); }
post(Object.assign({ action: 'tset', cid: '501', mode: 'teacher' }, T));
r = post(Object.assign({ action: 'round', cid: '501', op: 'start', level: 3, minutes: 1, build: 10 }, T));
ok(r.ok && r.sess.phase === 'code', 'round started');
A({ action: 'tasks', level: 'topdown-3', done: 2, total: 3 });
r = post(Object.assign({ action: 'round', cid: '501', op: 'settle', build: 10 }, T));
const pay = r.sess.pay[me.me.sid];
ok(pay && pay.done === 2 && pay.amt === 18, 'deadline pays for 2 of 3 tasks: ' + JSON.stringify(pay));
r = post(Object.assign({ action: 'round', cid: '501', op: 'fight' }, T));
const sess = r.sess;
// pretend 4 seconds passed
vm.runInContext('globalThis.__rn = Date.now; Date.now = () => __rn() + 4000;', ctx);
r = A({ action: 'sync' });
ok(r.sess && r.sess.result && r.sess.phase === 'battle', 'class battle resolved for the student');
r = post(Object.assign({ action: 'tgrades', cid: '501' }, T));
ok(r.logs.length >= 6, 'grades log read back from the Logs sheet (' + r.logs.length + ' rows)');
vm.runInContext('Date.now = __rn;', ctx);
// student games: publish needs all 20 levels, the teacher approves, a classmate who finished a track plays it
post(Object.assign({ action: 'tset', cid: '501', mode: 'free' }, T)); // back to free mode (no round limits)
let pr = A({ action: 'publish', track: 'topdown', title: 'X', code: '{"blocks":{"languageVersion":0,"blocks":[]}}' });
ok(!pr.ok, 'cannot publish before clearing 40 levels');
for (let k = 1; k <= 40; k++) A({ action: 'clear', level: 'topdown-' + k, total: 2 });
pr = A({ action: 'publish', track: 'topdown', title: '我的遊戲', desc: 'd', code: '{"blocks":{"languageVersion":0,"blocks":[{"type":"mc_on_start"}]}}' });
ok(pr.ok && pr.game.status === 'pending', 'published, waiting for review');
const B2 = (o) => post(Object.assign({ sid: l2.me.sid, token: l2.token }, o));
ok(!B2({ action: 'game', gid: pr.game.gid }).ok, 'classmates cannot open it before approval');
post(Object.assign({ action: 'treview', gid: pr.game.gid, ok: true }, T));
ok(!B2({ action: 'game', gid: pr.game.gid }).ok, 'a classmate who has not finished a track still cannot play');
clearCache();
ok(post(Object.assign({ action: 'tgames', cid: '501' }, T)).games[0].status === 'approved', 'game saved in the Games sheet');
// one login per account
const again = post({ action: 'login', cid: '501', seat: 1, pw: pw1 });
r = A({ action: 'sync' }); ok(!r.ok && r.relogin, 'older login is signed out');
console.log('fails:', fails);
process.exit(fails ? 1 : 0);
