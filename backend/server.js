// ===================================================================================
// Apps Script wrapper (storage, cache, locking). The game rules above are copied
// from the front end by tools/build.py, so the server and the browser always agree.
// 資料表：Classes（班級）、Students（學生帳號與進度）、Logs（成績紀錄，只會往下新增）、Games（學生自製遊戲）
// 教師帳號密碼存在「專案設定 → 指令碼屬性」ADMIN_USER / ADMIN_PASS，預設 admin / 8888；ADMIN_SEC 是驗證碼、登入失敗次數、鎖定時間與登入憑證。
// ===================================================================================

const READ_ONLY = { classes: 1, sync: 1, tsync: 1, tgrades: 1, games: 1, tgames: 1 };
const CHUNK = 90000;
const S_COLS = ['sid', 'cid', '座號', '姓名', '密碼', 'token', '金幣', '累計賺', '最後上線', 'prog', 'used', 'tasks', 'td'];
const C_COLS = ['cid', '班級名稱', '模式', '路線', '魔王', '開放關卡', 'session'];
const L_COLS = ['時間', '班級', '座號', '姓名', '事件', '關卡', '完成', '總數', '星等', '波數', '結果', '金幣'];
const G_COLS = ['gid', 'cid', 'sid', '座號', '姓名', '名稱', '說明', '路線', '狀態', '退回原因', '時間', '遊玩次數', 'likes', 'players', 'code'];

function getSS() {
  const props = PropertiesService.getScriptProperties();
  let ss = null;
  try { ss = SpreadsheetApp.getActive(); } catch (e) { ss = null; }
  if (!ss && props.getProperty('SPREADSHEET_ID')) ss = SpreadsheetApp.openById(props.getProperty('SPREADSHEET_ID'));
  if (!ss) { ss = SpreadsheetApp.create('Arcade 積木學院 資料庫'); ss.setSpreadsheetTimeZone('Asia/Taipei'); props.setProperty('SPREADSHEET_ID', ss.getId()); }
  return ss;
}
function sheet(name, head) {
  const ss = getSS();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(head); sh.setFrozenRows(1);
    sh.getRange(1, 1, 1000, head.length).setNumberFormat('@'); // plain text: keeps 0472 as 0472
  }
  return sh;
}
// run once from the editor (or it runs by itself on the first request)
function setupDatabase() {
  sheet('Classes', C_COLS); sheet('Students', S_COLS); sheet('Logs', L_COLS); sheet('Games', G_COLS);
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_USER')) props.setProperty('ADMIN_USER', 'admin');
  if (!props.getProperty('ADMIN_PASS')) props.setProperty('ADMIN_PASS', '8888');
  CacheService.getScriptCache().remove('db.n');
  return 'ok';
}
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };
function rows(sh, n) { const last = sh.getLastRow(); return last < 2 ? [] : sh.getRange(2, 1, last - 1, n).getDisplayValues().filter((r) => r[0] !== ''); }
function loadSheets() {
  setupDatabase();
  const props = PropertiesService.getScriptProperties();
  const classes = rows(sheet('Classes', C_COLS), C_COLS.length).map((r) => ({ cid: r[0], name: r[1], mode: r[2] || 'free', track: r[3] || 'topdown', boss: r[4] || 'normal', maxLevel: +r[5] || 40, session: J(r[6], null) }));
  const students = rows(sheet('Students', S_COLS), S_COLS.length).map((r) => ({ sid: r[0], cid: r[1], seat: +r[2], name: r[3], pw: r[4], token: r[5], coins: +r[6] || 0, earned: +r[7] || 0, seen: +r[8] || 0, prog: J(r[9], {}), used: J(r[10], {}), tasks: J(r[11], {}), td: J(r[12], null) || { wave: 0, hp: 20, towers: [], tid: 0, fought: 0, tries: 0, last: null } }));
  const games = rows(sheet('Games', G_COLS), G_COLS.length).map((r) => ({ gid: r[0], cid: r[1], sid: r[2], seat: +r[3], name: r[4], title: r[5], desc: r[6], track: r[7], status: r[8], reason: r[9], at: +r[10] || 0, plays: +r[11] || 0, likes: J(r[12], []), players: J(r[13], []), code: r[14] }));
  let ver = +props.getProperty('DB_VER') || 0; // data migrations already applied (see the top of rules())
  if (ver < 7 && !students.length) { ver = 7; props.setProperty('DB_VER', '7'); } // nothing to migrate in a new database
  let secState = null; try { secState = JSON.parse(props.getProperty('ADMIN_SEC') || 'null'); } catch (e) { secState = null; }
  return { admin: { user: props.getProperty('ADMIN_USER') || 'admin', pass: props.getProperty('ADMIN_PASS') || '8888', sec: secState || undefined }, classes, students, games, logs: [], v5: ver >= 5, v6: ver >= 6, v7: ver >= 7 };
}
function writeAll(sh, n, data) {
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, n).clearContent();
  if (data.length) { const rg = sh.getRange(2, 1, data.length, n); rg.setNumberFormat('@'); rg.setValues(data.map((r) => r.map((x) => String(x === undefined || x === null ? '' : x)))); }
}
function saveSheets(db, what, newLogs) {
  if (what.classes) writeAll(sheet('Classes', C_COLS), C_COLS.length, db.classes.map((c) => [c.cid, c.name, c.mode, c.track, c.boss, c.maxLevel, c.session ? JSON.stringify(c.session) : '']));
  if (what.students) writeAll(sheet('Students', S_COLS), S_COLS.length, db.students.map((s) => [s.sid, s.cid, s.seat, s.name, s.pw, s.token, s.coins, s.earned || 0, s.seen || 0, JSON.stringify(s.prog), JSON.stringify(s.used), JSON.stringify(s.tasks), JSON.stringify(s.td)]));
  if (what.games) writeAll(sheet('Games', G_COLS), G_COLS.length, db.games.map((g) => [g.gid, g.cid, g.sid, g.seat, g.name, g.title, g.desc, g.track, g.status, g.reason || '', g.at, g.plays || 0, JSON.stringify(g.likes || []), JSON.stringify(g.players || []), g.code]));
  if (newLogs.length) {
    const sh = sheet('Logs', L_COLS);
    const data = newLogs.map((l) => [Utilities.formatDate(new Date(l.t), 'Asia/Taipei', 'yyyy-MM-dd HH:mm:ss'), l.cid || '', l.seat || '', l.name || '', l.ev || '', l.level || '', l.done === undefined ? '' : l.done, l.total === undefined ? '' : l.total, l.stars || '', l.wave || '', l.result || '', l.coins || ''].map(String));
    const rg = sh.getRange(sh.getLastRow() + 1, 1, data.length, L_COLS.length); rg.setNumberFormat('@'); rg.setValues(data);
  }
  { const v = db.v7 ? '7' : db.v6 ? '6' : ''; const p = PropertiesService.getScriptProperties(); if (v && p.getProperty('DB_VER') !== v) p.setProperty('DB_VER', v); }
  // ADMIN_SEC: captcha answers, failed sign-ins, lock-out time, teacher session tokens
  if (what.admin) { const p = PropertiesService.getScriptProperties(); p.setProperty('ADMIN_USER', db.admin.user); p.setProperty('ADMIN_PASS', db.admin.pass); p.setProperty('ADMIN_SEC', JSON.stringify(db.admin.sec || {})); }
  SpreadsheetApp.flush();
}
function readLogs(cid) {
  const sh = sheet('Logs', L_COLS), last = sh.getLastRow();
  if (last < 2) return [];
  const from = Math.max(2, last - 6000);
  return sh.getRange(from, 1, last - from + 1, L_COLS.length).getDisplayValues().filter((r) => r[1] === cid).slice(-2000).map((r) => {
    const t = new Date(r[0].replace(' ', 'T') + '+08:00').getTime();
    return { t, cid: r[1], seat: +r[2] || '', name: r[3], ev: r[4], level: r[5], done: r[6] === '' ? undefined : +r[6], total: r[7] === '' ? undefined : +r[7], stars: +r[8] || '', wave: +r[9] || '', result: r[10], coins: +r[11] || '' };
  });
}
// The whole class state lives in the script cache (chunked) and is written to the sheets on every change.
function cacheGet() {
  const c = CacheService.getScriptCache(), n = +c.get('db.n');
  if (!n) return null;
  const parts = c.getAll(Array.from({ length: n }, (_, i) => 'db.' + i));
  let s = '';
  for (let i = 0; i < n; i++) { if (parts['db.' + i] == null) return null; s += parts['db.' + i]; }
  return JSON.parse(s);
}
function cachePut(db) {
  const c = CacheService.getScriptCache(), s = JSON.stringify(db), o = {};
  const n = Math.ceil(s.length / CHUNK) || 1;
  for (let i = 0; i < n; i++) o['db.' + i] = s.slice(i * CHUNK, (i + 1) * CHUNK);
  o['db.n'] = String(n);
  c.putAll(o, 21600);
}
function loadDb() {
  let db = cacheGet();
  if (!db) { db = loadSheets(); cachePut(db); }
  db.logs = [];
  return db;
}

function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'ping') {
    const db = loadDb();
    return json({ status: 'ok', classes: db.classes.length, students: db.students.length });
  }
  return json({ ok: true, app: 'arcade-academy', hint: '把這個 /exec 網址貼到網站登入畫面的「伺服器設定」' });
}
function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'bad request' }); }
  try { return json(handle(req)); } catch (err) { return json({ ok: false, error: String((err && err.message) || err) }); }
}
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// is there a deadline or a battle the server still has to settle?
function due(db, now) { return db.classes.some((c) => c.session && ((now >= c.session.codeEnd && !c.session.settled) || (now >= c.session.battleAt && !c.session.resolved))); }
function handle(req) {
  const now = Date.now();
  if (READ_ONLY[req.action]) {
    const db = loadDb();
    const st = db.students.find((s) => s.sid === req.sid);
    const stale = req.action === 'sync' && st && now - (st.seen || 0) > 45000;
    if (!stale && !due(db, now)) {
      const r = rules(db, req, now);
      if (req.action === 'tgrades' && r.ok) r.logs = readLogs(req.cid);
      return r;
    }
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const db = loadDb();
    const before = { c: JSON.stringify(db.classes), s: JSON.stringify(db.students), a: JSON.stringify(db.admin), g: JSON.stringify(db.games || []) };
    const r = rules(db, req, Date.now());
    const what = { classes: JSON.stringify(db.classes) !== before.c, students: JSON.stringify(db.students) !== before.s, admin: JSON.stringify(db.admin) !== before.a, games: JSON.stringify(db.games || []) !== before.g };
    const newLogs = db.logs.slice();
    if (what.classes || what.students || what.admin || what.games || newLogs.length) {
      db.logs = [];
      cachePut(db);
      saveSheets(db, what, newLogs);
    }
    if (req.action === 'tgrades' && r.ok) r.logs = readLogs(req.cid);
    return r;
  } finally { lock.releaseLock(); }
}

// 搬到 Firebase 用：在 Apps Script 編輯器上方選「exportJson」按「執行」，
// 雲端硬碟會出現 arcade-export.json（班級、學生帳號與進度、自製遊戲），下載後到 Firebase 版教師後台「設定 → 從舊伺服器搬資料」匯入。
function exportJson() {
  const db = loadSheets();
  const data = { app: 'arcade-academy', exportedAt: new Date().toISOString(), classes: db.classes, students: db.students, games: db.games };
  const file = DriveApp.createFile('arcade-export.json', JSON.stringify(data), 'application/json');
  Logger.log('已匯出 ' + db.classes.length + ' 個班級、' + db.students.length + ' 位學生：' + file.getUrl());
  return file.getUrl();
}
