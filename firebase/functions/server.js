// ===================================================================================
// Arcade 積木學院 — 班級伺服器（Firebase：Cloud Functions + Firestore）
// 遊戲規則在 core.js（由 tools/build.py 從前端原始碼產生，和瀏覽器、Apps Script 版完全相同）。
// 這個檔案只負責「資料存在哪裡」：
//   meta/admin            教師帳密、驗證碼與登入狀態、資料版本
//   classes/{cid}         班級設定（開放關卡、模式、回合）
//   classes/{cid}/logs/*  成績紀錄（只會往下新增）
//   students/{sid}        學生帳號、金幣、進度、塔防
//   games/{gid}           學生自製遊戲
// 每份文件的內容存在欄位 j（JSON 字串），另外放 cid、座號、姓名方便在主控台查看。
// 函式設定成只開一台（maxInstances 1），整個資料庫放在記憶體裡，所有請求排隊處理，
// 改過的文件才寫回 Firestore，所以不會有兩個請求互相蓋掉資料。
// ===================================================================================
'use strict';

const READ_ONLY = { classes: 1, sync: 1, tsync: 1, tgrades: 1, games: 1, tgames: 1 };
const DB_VER = 7;

module.exports = function makeServer(fs, core) {
  const { rules } = core;
  let DB = null, saved = null, chain = Promise.resolve();

  const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };
  const newTd = () => ({ wave: 0, hp: 20, towers: [], tid: 0, fought: 0, tries: 0, last: null });

  // what is stored for each document; used to find what changed after a request
  function snapshot(db) {
    const m = (list, key) => { const o = {}; list.forEach((x) => { o[x[key]] = JSON.stringify(x); }); return o; };
    return { admin: JSON.stringify(db.admin), ver: db.v7 ? 7 : db.v6 ? 6 : db.v5 ? 5 : 0, classes: m(db.classes, 'cid'), students: m(db.students, 'sid'), games: m(db.games || [], 'gid') };
  }

  async function load() {
    const [meta, cls, st, gm] = await Promise.all([fs.doc('meta/admin').get(), fs.collection('classes').get(), fs.collection('students').get(), fs.collection('games').get()]);
    const m = meta.exists ? meta.data() : {};
    const admin = J(m.j, null) || { user: 'admin', pass: '8888' };
    const students = st.docs.map((d) => J(d.data().j, null)).filter(Boolean);
    students.forEach((s) => { s.prog = s.prog || {}; s.used = s.used || {}; s.tasks = s.tasks || {}; s.td = s.td || newTd(); });
    let ver = m.ver | 0;
    if (ver < DB_VER && !students.length) ver = DB_VER; // a new database has nothing to migrate
    DB = { admin, classes: cls.docs.map((d) => J(d.data().j, null)).filter(Boolean), students, games: gm.docs.map((d) => J(d.data().j, null)).filter(Boolean), logs: [], v5: ver >= 5, v6: ver >= 6, v7: ver >= 7 };
    saved = meta.exists ? snapshot(DB) : { admin: '', ver: -1, classes: {}, students: {}, games: {} };
  }

  // write every changed document (and the new log rows) in batches of at most 450 operations
  async function save(newLogs) {
    const now = snapshot(DB), ops = [];
    if (now.admin !== saved.admin || now.ver !== saved.ver) ops.push(['set', fs.doc('meta/admin'), { j: now.admin, ver: now.ver, user: DB.admin.user }]);
    const extra = {
      classes: (x) => ({ cid: x.cid, name: x.name || '' }),
      students: (x) => ({ cid: x.cid, seat: x.seat || 0, name: x.name || '', coins: x.coins || 0 }),
      games: (x) => ({ cid: x.cid || '', title: x.title || '', status: x.status || '' }),
    };
    const byId = { classes: DB.classes, students: DB.students, games: DB.games || [] };
    const keyOf = { classes: 'cid', students: 'sid', games: 'gid' };
    Object.keys(extra).forEach((col) => {
      const a = saved[col], b = now[col], list = byId[col];
      list.forEach((x) => { const id = String(x[keyOf[col]]); if (a[id] !== b[id]) ops.push(['set', fs.collection(col).doc(id), Object.assign({ j: b[id] }, extra[col](x))]); });
      Object.keys(a).forEach((id) => { if (!(id in b)) ops.push(['del', fs.collection(col).doc(id)]); });
    });
    newLogs.forEach((l) => { const row = {}; Object.keys(l).forEach((k) => { if (l[k] !== undefined && l[k] !== null) row[k] = l[k]; }); ops.push(['set', fs.collection('classes').doc(String(l.cid || '_')).collection('logs').doc(), row]); });
    for (let i = 0; i < ops.length; i += 450) {
      const b = fs.batch();
      ops.slice(i, i + 450).forEach((o) => (o[0] === 'del' ? b.delete(o[1]) : b.set(o[1], o[2])));
      await b.commit();
    }
    saved = now;
    return ops.length;
  }

  async function readLogs(cid) {
    if (!cid) return [];
    const q = await fs.collection('classes').doc(String(cid)).collection('logs').orderBy('t', 'desc').limit(2000).get();
    return q.docs.map((d) => d.data()).reverse();
  }

  const isTeacher = (req) => { const s = DB.admin.sec; return !!(req.ttoken && s && (s.tokens || []).some((t) => t.t === req.ttoken && t.exp > Date.now())); };

  // replace classes, students and games with data exported from the Apps Script version (exportJson)
  function importData(req) {
    if (!isTeacher(req)) return { ok: false, error: '請重新登入', trelogin: true };
    const d = req.data || {};
    if (!Array.isArray(d.classes) || !Array.isArray(d.students)) return { ok: false, error: '檔案格式不對：請用 Apps Script 的 exportJson 匯出的檔案' };
    const ok = (x, k) => x && typeof x === 'object' && typeof x[k] === 'string' && x[k];
    DB.classes = d.classes.filter((c) => ok(c, 'cid')).map((c) => Object.assign({ mode: 'free', track: 'topdown', boss: 'normal', maxLevel: 40, session: null }, c));
    DB.students = d.students.filter((s) => ok(s, 'sid')).map((s) => Object.assign({ coins: 0, earned: 0, seen: 0, token: '', prog: {}, used: {}, tasks: {} }, s, { td: s.td || newTd() }));
    DB.games = Array.isArray(d.games) ? d.games.filter((g) => ok(g, 'gid')) : [];
    DB.v5 = DB.v6 = DB.v7 = true;
    return { ok: true, imported: { classes: DB.classes.length, students: DB.students.length, games: DB.games.length } };
  }

  // is there a deadline or a battle the server still has to settle?
  const due = (now) => DB.classes.some((c) => c.session && ((now >= c.session.codeEnd && !c.session.settled) || (now >= c.session.battleAt && !c.session.resolved)));

  async function handle(req) {
    if (!DB) await load();
    try {
      const now = Date.now();
      DB.logs = [];
      if (req.action === 'ping') return { status: 'ok', server: 'firebase', classes: DB.classes.length, students: DB.students.length };
      if (req.action === 'timport') { const r = importData(req); if (r.ok) await save([]); return r; }
      if (READ_ONLY[req.action]) {
        const st = DB.students.find((s) => s.sid === req.sid);
        const stale = req.action === 'sync' && st && now - (st.seen || 0) > 45000;
        if (!stale && !due(now)) {
          // answered from memory; small changes such as "last seen" are written with the next real change
          const r = rules(DB, req, now);
          if (req.action === 'tgrades' && r.ok) r.logs = await readLogs(req.cid);
          if (DB.logs.length) await save(DB.logs.splice(0));
          return r;
        }
      }
      const r = rules(DB, req, now);
      await save(DB.logs.splice(0));
      if (req.action === 'tgrades' && r.ok) r.logs = await readLogs(req.cid);
      return r;
    } catch (err) {
      DB = null; // the memory copy may be half changed: read it again from Firestore next time
      throw err;
    }
  }

  // one request at a time (rules are fast; this keeps the data consistent)
  function run(req) {
    const p = chain.then(() => handle(req));
    chain = p.catch(() => {});
    return p;
  }
  return { run, reset: () => { DB = null; } };
};
