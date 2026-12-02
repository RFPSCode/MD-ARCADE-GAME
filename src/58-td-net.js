// Class server: classes and student accounts (seat + password), coins, level progress and grades,
// each student's own turn-based tower defence, and the teacher's two modes:
//   free    — students play at their own pace; every cleared level earns coins and one wave to fight;
//   teacher — the teacher picks the level and a deadline; at the deadline coins are paid for the tasks each
//             student finished, everyone builds, then the whole class fights its next wave at the same moment.
// The same rules run in backend/Code.gs (Apps Script, for real classes) and in the demo server below.
const NET = (() => {
  const KEY = 'arcade-academy.net3';
  let cfg = { url: '', mode: '', role: '', sid: '', token: '', cid: '', seat: '', user: '', ttoken: '', tcid: '' };
  try { Object.assign(cfg, JSON.parse(STORE.get(KEY) || '{}')); } catch (e) { /* */ }
  // the class server built into this copy of the site (src/05-config.js) is used unless a teacher set another one
  // (only for the published site; a copy opened from disk stays in the offline demo unless a server is set)
  if (!cfg.url && typeof BACKEND_URL === 'string' && BACKEND_URL && /^https?:$/.test(location.protocol)) { cfg.url = BACKEND_URL; cfg.mode = 'gas'; }
  const saveCfg = () => STORE.set(KEY, JSON.stringify(cfg));

  // ---------------- shared rules ----------------
  /* @shared-begin (copied into backend/Code.gs by tools/build.py) */
  const TRACK_IDS = ['topdown', 'shooter', 'sideshoot', 'platform'];
  const START_COINS = 60; // enough for one archer tower before the first wave
  const LEVELS = 40; // 20 new-concept levels, each followed by a review level
  const PER_WAVE = LEVELS / TDD.WAVES; // clear 2 levels for each tower-defence wave
  const levelIdx = (id) => clamp(parseInt(String(id).split('-')[1], 10) || 1, 1, LEVELS);
  // same as LV.baseOf: concept levels pay 60%, review levels 40% of the concept's reward
  const levelBase = (id) => { const i = levelIdx(id) - 1; return Math.round(25 * Math.pow(1.18, Math.floor(i / 2)) * (i % 2 ? 0.4 : 0.6)); };
  const wavesEarned = (cleared) => Math.floor(cleared / PER_WAVE);
  const hintCost = (id, kind) => Math.ceil(levelBase(id) * (kind === 'sol' ? 0.8 : 0.3));
  const pad2 = (n) => String(n).padStart(2, '0');
  function reward(st, id, first) {
    if (first === undefined) first = !(st.prog[id] && st.prog[id].n);
    const u = st.used[id] || {}, base = levelBase(id);
    // replays pay 20% of the full first-clear reward (cleared without hints = base × 1.5)
    const amt = first ? base * (u.sol ? 0.5 : !u.hint ? 1.5 : 1) : base * 1.5 * 0.2;
    return { amt: Math.max(1, Math.round(amt)), first };
  }
  const waveBonus = (n) => 5 + 2 * n;
  const clearedIn = (st, track) => { let c = 0; for (let i = 1; i <= LEVELS; i++) if (st.prog[track + '-' + i] && st.prog[track + '-' + i].n) c++; return c; };
  const newTd = () => ({ wave: 0, hp: TDD.BASE_HP, towers: [], tid: 0, fought: 0, tries: 0, last: null });
  const genPw = (mode) => {
    if (mode === '6') { const A = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 6; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
    return String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  };
  const token = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
  function seedOf(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 1000000 + 1; }

  // ---- teacher-mode round: code (until codeEnd) → build (until battleAt) → battle ----
  function phaseOf(se, now) {
    if (!se) return 'none';
    if (now < se.codeEnd) return 'code';
    if (now < se.battleAt) return 'build';
    return 'battle';
  }
  function log(db, o) { db.logs.push(Object.assign({ t: Date.now() }, o)); if (db.logs.length > 3000) db.logs.splice(0, db.logs.length - 3000); }
  // pay each student for the tasks finished on the round's level
  function settle(db, cls, now) {
    const se = cls.session; if (!se || se.settled) return;
    const id = cls.track + '-' + se.level;
    se.pay = {};
    db.students.filter((s) => s.cid === cls.cid).forEach((s) => {
      const p = s.prog[id], tk = s.tasks[id] || { best: 0, total: 0 };
      const full = !!(p && p.n && p.last >= se.start);
      const total = tk.total || 0, done = full ? total : tk.best || 0;
      const frac = full ? 1 : total ? done / total : 0;
      const first = !(p && p.firstAt && p.firstAt < se.start);
      const amt = Math.round(reward(s, id, first).amt * frac);
      s.coins += amt; s.earned = (s.earned || 0) + amt;
      se.pay[s.sid] = { done, total, amt, full };
      log(db, { cid: cls.cid, sid: s.sid, seat: s.seat, name: s.name, ev: '截止結算', level: id, done, total, coins: amt });
    });
    se.settled = true; se.settledAt = now;
  }
  function fightWave(db, cls, s, seed) {
    const td = s.td, n = td.wave + 1;
    const towers = td.towers.map((t) => ({ id: t.id, x: t.x, y: t.y, type: t.type, lvl: t.lvl, br: t.br || '', tgt: t.tgt || 'first' }));
    const r = TDS.runWave(towers, n, cls.boss, seed, td.hp, TDD.BASE_HP, cls.track);
    let bonus = 0, mined = 0, healed = 0;
    if (r.result === 'win') {
      const ec = TDS.economy(towers);
      td.wave = n; healed = Math.min(TDD.BASE_HP - r.hpAfter, ec.heal); td.hp = r.hpAfter + healed; mined = ec.gold; bonus = waveBonus(n) + mined;
      s.coins += bonus; s.earned = (s.earned || 0) + bonus;
    }
    else { td.hp = TDD.BASE_HP; td.tries = (td.tries || 0) + 1; } // the castle is rebuilt; the same wave comes back next time
    td.fought = Math.max(td.fought || 0, clearedIn(s, cls.track));
    const res = { n, seed, boss: cls.boss, map: cls.track, towers, hpBefore: r.hpBefore, hpAfter: r.hpAfter, result: r.result, killed: r.killed, leaks: r.leaks, ticks: r.ticks, bonus, mined, healed, byTower: r.byTower };
    td.last = { n, result: r.result, at: Date.now() };
    log(db, { cid: cls.cid, sid: s.sid, seat: s.seat, name: s.name, ev: '塔防', wave: n, result: r.result === 'win' ? '守住' : '失守', hp: r.hpAfter, coins: bonus });
    return res;
  }
  function resolveRound(db, cls, now) {
    const se = cls.session; if (!se || se.resolved || now < se.battleAt) return;
    if (!se.settled) settle(db, cls, now);
    se.results = {};
    db.students.filter((s) => s.cid === cls.cid && s.td.wave < TDD.WAVES).forEach((s) => { se.results[s.sid] = fightWave(db, cls, s, se.seed + s.seat * 131); });
    se.resolved = true;
  }
  function tick(db, now) { db.classes.forEach((c) => { const se = c.session; if (!se) return; if (now >= se.codeEnd && !se.settled) settle(db, c, now); if (now >= se.battleAt && !se.resolved) resolveRound(db, c, now); }); }

  // ---- views ----
  const online = (s, now) => now - (s.seen || 0) < 60000;
  const boardOf = (db, cid, now) => db.students.filter((s) => s.cid === cid).map((s) => ({ seat: s.seat, name: s.name, wave: s.td.wave, hp: s.td.hp, towers: s.td.towers.length, last: s.td.last, on: online(s, now), cleared: s.clearedNow || 0 }));
  function pubCls(c) { return { cid: c.cid, name: c.name, mode: c.mode, track: c.track, boss: c.boss, maxLevel: clamp((c.maxLevel | 0) || LEVELS, 1, LEVELS) }; }
  function pubSess(c, s, now) {
    const se = c.session; if (!se) return null;
    const o = { id: se.id, level: se.level, codeEnd: se.codeEnd, battleAt: se.battleAt, settled: !!se.settled, resolved: !!se.resolved, phase: phaseOf(se, now) };
    if (s) { if (se.pay) o.pay = se.pay[s.sid] || null; if (se.results) o.result = se.results[s.sid] || null; }
    return o;
  }
  function studentView(db, s, now) {
    const c = db.classes.find((x) => x.cid === s.cid);
    db.students.forEach((x) => { if (x.cid === s.cid) x.clearedNow = clearedIn(x, c.track); });
    return { ok: true, now, me: { sid: s.sid, seat: s.seat, name: s.name, coins: s.coins, prog: s.prog, used: s.used, tasks: s.tasks, td: s.td }, cls: pubCls(c), sess: pubSess(c, s, now), board: boardOf(db, s.cid, now) };
  }
  function teacherView(db, cid, now) {
    const c = db.classes.find((x) => x.cid === cid) || db.classes[0];
    const classes = db.classes.map((x) => ({ cid: x.cid, name: x.name, n: db.students.filter((s) => s.cid === x.cid).length, pending: (db.games || []).filter((g) => g.cid === x.cid && g.status === 'pending').length }));
    if (!c) return { ok: true, now, classes, cls: null, students: [] };
    const sess = c.session ? Object.assign({}, c.session, { phase: phaseOf(c.session, now) }) : null;
    return { ok: true, now, classes, cls: pubCls(c), sess,
      students: db.students.filter((s) => s.cid === c.cid).map((s) => ({ sid: s.sid, seat: s.seat, name: s.name, pw: s.pw, coins: s.coins, earned: s.earned || 0, seen: s.seen || 0, on: online(s, now), prog: s.prog, tasks: s.tasks, used: s.used, td: s.td, cleared: clearedIn(s, c.track) })) };
  }
  function addStudent(db, cid, seat, name, pw) {
    const sid = cid + '_' + pad2(seat);
    let s = db.students.find((x) => x.sid === sid);
    if (!s) { s = { sid, cid, seat, name, pw, token: '', coins: START_COINS, earned: 0, prog: {}, used: {}, tasks: {}, td: newTd(), seen: 0 }; db.students.push(s); }
    else { s.name = name; if (pw) s.pw = pw; }
    db.students.sort((a, b) => (a.cid < b.cid ? -1 : a.cid > b.cid ? 1 : a.seat - b.seat));
    return s;
  }

  // ---- 自製遊戲 (student-made games) ----
  const fullClear = (s, track) => clearedIn(s, track) >= LEVELS;
  const anyFull = (s) => TRACK_IDS.some((t) => fullClear(s, t));
  const pubGame = (g, sid) => ({ gid: g.gid, seat: g.seat, name: g.name, title: g.title, desc: g.desc, track: g.track, status: g.status, reason: g.reason || '', plays: g.plays || 0, likes: (g.likes || []).length, liked: (g.likes || []).indexOf(sid) >= 0, at: g.at, mine: g.sid === sid });
  // ---------- teacher sign-in protection: picture captcha + lock-out + session tokens ----------
  // The captcha is drawn on the server as an SVG made of jittered strokes (no text in it); the answer stays on the
  // server, is single-use and expires in 5 minutes. 5 wrong sign-ins lock teacher sign-in for 10 minutes.
  // After signing in, the teacher's requests carry a random token (valid 12 hours) instead of the password.
  const CAP_CHARS = '2345678ACEFHKLMNPRTUVWXY';
  const GLYPH = { // strokes on a 6 × 10 grid
    2: [[0, 2, 1, 0, 5, 0, 6, 2, 6, 3, 0, 10, 6, 10]], 3: [[0, 1, 2, 0, 5, 0, 6, 2, 5, 4, 2, 5], [5, 4, 6, 7, 5, 10, 1, 10, 0, 9]],
    4: [[5, 10, 5, 0, 0, 7, 6, 7]], 5: [[6, 0, 1, 0, 0, 4, 4, 4, 6, 6, 6, 8, 4, 10, 0, 10]], 6: [[5, 0, 2, 0, 0, 4, 0, 9, 2, 10, 5, 10, 6, 8, 6, 6, 4, 5, 0, 6]],
    7: [[0, 0, 6, 0, 2, 10]], 8: [[3, 5, 0, 3, 1, 0, 5, 0, 6, 3, 3, 5, 0, 7, 1, 10, 5, 10, 6, 7, 3, 5]],
    A: [[0, 10, 3, 0, 6, 10], [1, 6, 5, 6]], C: [[6, 1, 4, 0, 2, 0, 0, 3, 0, 7, 2, 10, 4, 10, 6, 9]], E: [[6, 0, 0, 0, 0, 10, 6, 10], [0, 5, 4, 5]],
    F: [[6, 0, 0, 0, 0, 10], [0, 5, 4, 5]], H: [[0, 0, 0, 10], [6, 0, 6, 10], [0, 5, 6, 5]], K: [[0, 0, 0, 10], [6, 0, 0, 6], [2, 4, 6, 10]],
    L: [[0, 0, 0, 10, 6, 10]], M: [[0, 10, 0, 0, 3, 6, 6, 0, 6, 10]], N: [[0, 10, 0, 0, 6, 10, 6, 0]], P: [[0, 10, 0, 0, 5, 0, 6, 2, 5, 5, 0, 5]],
    R: [[0, 10, 0, 0, 5, 0, 6, 2, 5, 5, 0, 5], [3, 5, 6, 10]], T: [[0, 0, 6, 0], [3, 0, 3, 10]], U: [[0, 0, 0, 8, 2, 10, 4, 10, 6, 8, 6, 0]],
    V: [[0, 0, 3, 10, 6, 0]], W: [[0, 0, 1, 10, 3, 4, 5, 10, 6, 0]], X: [[0, 0, 6, 10], [6, 0, 0, 10]], Y: [[0, 0, 3, 5, 6, 0], [3, 5, 3, 10]],
  };
  function captchaSvg(code) {
    const rnd = (a, b) => a + Math.random() * (b - a), W = 180, H = 64;
    const col = () => 'hsl(' + Math.floor(rnd(0, 360)) + ',60%,' + Math.floor(rnd(28, 42)) + '%)';
    let out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '"><rect width="100%" height="100%" rx="10" fill="#f4f1ff"/>';
    for (let i = 0; i < 6; i++) out += '<path d="M' + rnd(0, W) + ' ' + rnd(0, H) + ' Q' + rnd(0, W) + ' ' + rnd(0, H) + ' ' + rnd(0, W) + ' ' + rnd(0, H) + '" stroke="' + col() + '" stroke-width="' + rnd(1, 2.2).toFixed(1) + '" fill="none" opacity=".55"/>';
    code.split('').forEach((ch, k) => {
      const sx = rnd(3.4, 4.2), sy = rnd(4.0, 4.6), ox = 16 + k * 40 + rnd(-3, 3), oy = rnd(6, 12), rot = rnd(-0.32, 0.32), c = col();
      const tf = (x, y) => { const X = x * sx - 3 * sx, Y = y * sy - 5 * sy; return [(ox + 3 * sx + X * Math.cos(rot) - Y * Math.sin(rot) + rnd(-1.4, 1.4)).toFixed(1), (oy + 5 * sy + X * Math.sin(rot) + Y * Math.cos(rot) + rnd(-1.4, 1.4)).toFixed(1)]; };
      GLYPH[ch].forEach((st) => { const pts = []; for (let j = 0; j < st.length; j += 2) pts.push(tf(st[j], st[j + 1]).join(',')); out += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + c + '" stroke-width="' + rnd(3.2, 4.4).toFixed(1) + '" stroke-linecap="round" stroke-linejoin="round"/>'; });
    });
    for (let i = 0; i < 40; i++) out += '<circle cx="' + rnd(0, W).toFixed(0) + '" cy="' + rnd(0, H).toFixed(0) + '" r="' + rnd(0.6, 1.8).toFixed(1) + '" fill="' + col() + '" opacity=".6"/>';
    return out + '</svg>';
  }
  const rid = (n) => { let x = ''; while (x.length < n) x += Math.random().toString(36).slice(2); return x.slice(0, n); };
  function sec(db) { const a = db.admin; if (!a.sec) a.sec = { caps: {}, fails: 0, lockUntil: 0, tokens: [] }; return a.sec; }
  function levelLimit(cls) {
    if (cls.mode === 'teacher' && cls.session && cls.session.phase !== 'none') return clamp(cls.session.level | 0, 1, LEVELS);
    return clamp((cls.maxLevel | 0) || LEVELS, 1, LEVELS);
  }
  function levelBlocked(cls, s, id) {
    const m = /^([a-z]+)-(\d+)$/.exec(String(id || '')); if (!m) return '關卡代碼不對';
    if (m[1] !== cls.track) return '這不是老師設定的闖關類型';
    const idx = +m[2], lim = levelLimit(cls);
    if (idx > lim) return '老師目前開放到第 ' + lim + ' 關';
    if (cls.mode !== 'teacher' && idx > 1 && !s.prog[m[1] + '-' + (idx - 1)]) return '先完成前一關才能解鎖';
    return '';
  }
  function rules(db, req, now) {
    if (!db.games) db.games = [];
    if (!db.v5) { // towers from the earlier version: 飛鏢塔 → 弓箭塔, 冰凍塔 → 冰霜塔
      db.students.forEach((x) => (x.td && x.td.towers || []).forEach((t) => { if (t.type === 'dart') t.type = 'archer'; if (t.type === 'ice') t.type = 'frost'; if (!TDD.TSTAT[t.type]) t.type = 'archer'; if (t.br === undefined) t.br = ''; }));
      db.v5 = true;
    }
    if (!db.v7) { // upgrade paths now split at Lv2: older towers keep path A
      db.students.forEach((x) => (x.td && x.td.towers || []).forEach((t) => { if (t.lvl >= 2 && t.br !== 'A' && t.br !== 'B') t.br = 'A'; if (t.lvl < 2) t.br = ''; }));
      db.v7 = true;
    }
    if (!db.v6) { // 40-level spiral curriculum: everyone starts over (old level numbers no longer match)
      db.students.forEach((x) => { x.prog = {}; x.used = {}; x.tasks = {}; x.coins = START_COINS; x.earned = 0; x.td = newTd(); });
      db.games = []; db.classes.forEach((c) => { c.maxLevel = LEVELS; c.session = null; });
      db.v6 = true;
    }
    tick(db, now);
    const isTeacher = () => !!req.ttoken && sec(db).tokens.some((t) => t.t === req.ttoken && t.exp > now);
    const s = db.students.find((x) => x.sid === req.sid);
    const cls = s ? db.classes.find((c) => c.cid === s.cid) : null;
    const auth = () => (!s || !cls ? { ok: false, error: '請重新登入', relogin: true } : s.token !== req.token ? { ok: false, error: '你的帳號在別的地方登入了，這裡已登出', relogin: true } : null);
    const tcls = () => db.classes.find((c) => c.cid === req.cid);
    switch (req.action) {
      case 'classes': return { ok: true, classes: db.classes.map((c) => ({ cid: c.cid, name: c.name })) };
      // ----- students -----
      case 'login': {
        const c = db.classes.find((x) => x.cid === String(req.cid || '').trim());
        if (!c) return { ok: false, error: '找不到這個班級' };
        const seat = parseInt(req.seat, 10) || 0;
        const st = db.students.find((x) => x.cid === c.cid && x.seat === seat);
        if (!st) return { ok: false, error: '這個班級沒有 ' + seat + ' 號，請老師先建立帳號' };
        const pw = String(req.pw || '').trim(), sp = String(st.pw);
        const okPw = pw === sp || (/^\d+$/.test(pw) && /^\d+$/.test(sp) && pw.padStart(sp.length, '0') === sp);
        if (!okPw) return { ok: false, error: '密碼不對' };
        st.token = token(); st.seen = now;
        log(db, { cid: c.cid, sid: st.sid, seat: st.seat, name: st.name, ev: '登入' });
        return Object.assign(studentView(db, st, now), { token: st.token });
      }
      case 'sync': { const e = auth(); if (e) return e; s.seen = now; return studentView(db, s, now); }
      // ---- which levels a student may play right now (the server decides, the screen only follows) ----
      // free mode: up to the class limit set by the teacher, one after another;
      // teacher mode: up to this round's level while a round runs, otherwise up to the class limit.
      case 'tasks': {
        const e = auth(); if (e) return e;
        const id = String(req.level), done = clamp(req.done | 0, 0, 20), total = clamp(req.total | 0, 0, 20);
        { const bl = levelBlocked(cls, s, id); if (bl) return { ok: false, error: bl, blocked: true }; }
        const t = s.tasks[id] || (s.tasks[id] = { best: 0, total });
        t.total = total; if (done > t.best) t.best = done;
        return studentView(db, s, now);
      }
      case 'clear': {
        const e = auth(); if (e) return e;
        const id = String(req.level), u = s.used[id] || {};
        { const bl = levelBlocked(cls, s, id); if (bl) return Object.assign(studentView(db, s, now), { ok: false, error: bl, blocked: true }); }
        const p = s.prog[id] || { n: 0, stars: 0 };
        const free = cls.mode !== 'teacher';
        const r = free ? reward(s, id) : { amt: 0, first: !p.n, later: true };
        p.n++; p.stars = Math.max(p.stars, u.sol ? 1 : u.hint ? 2 : 3); p.last = now; if (!p.firstAt) p.firstAt = now;
        s.prog[id] = p;
        if (req.total) { const t = s.tasks[id] || (s.tasks[id] = { best: 0, total: req.total | 0 }); t.total = req.total | 0; t.best = t.total; }
        if (free) { s.coins += r.amt; s.earned = (s.earned || 0) + r.amt; }
        log(db, { cid: cls.cid, sid: s.sid, seat: s.seat, name: s.name, ev: '過關', level: id, stars: p.stars, coins: r.amt });
        return Object.assign(studentView(db, s, now), { reward: r });
      }
      case 'buyhint': {
        const e = auth(); if (e) return e;
        { const bl = levelBlocked(cls, s, req.level); if (bl) return { ok: false, error: bl }; }
        const kind = req.kind === 'sol' ? 'sol' : 'hint', u = s.used[req.level] || (s.used[req.level] = {});
        if (!u[kind]) { const c = hintCost(req.level, kind); if (s.coins < c) return { ok: false, error: '金幣不夠' }; s.coins -= c; u[kind] = 1; }
        return studentView(db, s, now);
      }
      case 'place': case 'upgrade': case 'branch': case 'target': case 'sell': {
        const e = auth(); if (e) return e;
        if (cls.mode === 'teacher' && phaseOf(cls.session, now) === 'battle') return { ok: false, error: '戰鬥中不能改防禦，等老師開始下一回合' };
        const td = s.td;
        if (req.action === 'place') {
          const x = req.x | 0, y = req.y | 0, T = TDD.TSTAT[req.type];
          if (!T || !TDD.map(cls.track).buildable(x, y)) return { ok: false, error: '這裡不能放' };
          if (clearedIn(s, cls.track) < T.unlock * PER_WAVE) return { ok: false, error: '再過 ' + (T.unlock * PER_WAVE - clearedIn(s, cls.track)) + ' 關才能買這種塔' };
          if (td.towers.some((t) => t.x === x && t.y === y)) return { ok: false, error: '這格已經有塔了' };
          if (td.towers.length >= TDD.MAX_TOWERS) return { ok: false, error: '最多 ' + TDD.MAX_TOWERS + ' 座塔' };
          if (s.coins < T.price) return { ok: false, error: '金幣不夠，去闖關賺金幣吧！' };
          s.coins -= T.price; td.tid = (td.tid || 0) + 1;
          td.towers.push({ id: 'T' + pad2(td.tid).padStart(4, '0'), x, y, type: req.type, lvl: 1, br: '', tgt: 'first', spent: T.price });
        } else {
          const t = td.towers.find((x) => x.id === req.tid);
          if (!t) return { ok: false, error: '找不到這座塔' };
          if (req.action === 'upgrade' || req.action === 'branch') {
            // Lv1 → Lv2 picks a path (A / B); Lv2 → Lv3 → Lv4 continue on that path
            if (t.lvl >= 4) return { ok: false, error: '已經是最高等級' };
            if (t.lvl === 1 && req.b !== 'A' && req.b !== 'B') return { ok: false, error: '升到 Lv2 時請選一條升級路線' };
            const c = TDD.TSTAT[t.type].up[t.lvl];
            if (s.coins < c) return { ok: false, error: '金幣不夠，去闖關賺金幣吧！' };
            s.coins -= c; t.spent += c;
            if (t.lvl === 1) t.br = req.b;
            t.lvl++;
          } else if (req.action === 'target') {
            if (['first', 'strong', 'close'].indexOf(req.mode) < 0) return { ok: false, error: '目標模式錯誤' };
            t.tgt = req.mode;
          } else { s.coins += TDD.sellValue(t); td.towers = td.towers.filter((x) => x !== t); }
        }
        return studentView(db, s, now);
      }
      case 'fight': {
        const e = auth(); if (e) return e;
        if (cls.mode === 'teacher') return { ok: false, error: '老師控制模式：等老師開戰，全班一起打' };
        if (s.td.wave >= TDD.WAVES) return { ok: false, error: '你已經打倒魔王了！' };
        if (wavesEarned(clearedIn(s, cls.track)) < s.td.wave + 1) { const k = (s.td.wave + 1) * PER_WAVE - clearedIn(s, cls.track); return { ok: false, error: '再過 ' + k + ' 關才能挑戰下一波' }; }
        const res = fightWave(db, cls, s, seedOf(s.sid) + s.td.wave * 101 + (s.td.tries || 0) * 7);
        return Object.assign(studentView(db, s, now), { fight: res });
      }
      case 'games': {
        const e = auth(); if (e) return e;
        const list = db.games.filter((g) => g.cid === s.cid && (g.status === 'approved' || g.sid === s.sid)).sort((a, b) => b.at - a.at).map((g) => pubGame(g, s.sid));
        return Object.assign(studentView(db, s, now), { games: list, canPlay: anyFull(s), canMake: TRACK_IDS.filter((t) => fullClear(s, t)) });
      }
      case 'publish': {
        const e = auth(); if (e) return e;
        const track = String(req.track || '');
        if (TRACK_IDS.indexOf(track) < 0) return { ok: false, error: '路線錯誤' };
        if (!fullClear(s, track)) return { ok: false, error: '這條路線的 ' + LEVELS + ' 關全部過關，才能發佈自己的遊戲' };
        const title = String(req.title || '').trim().slice(0, 20), desc = String(req.desc || '').trim().slice(0, 120), code = String(req.code || '');
        if (!title) return { ok: false, error: '請幫遊戲取個名字' };
        if (code.length < 20) return { ok: false, error: '工作區是空的' };
        if (code.length > 45000) return { ok: false, error: '遊戲太大了，請減少一些積木或圖片' };
        const gid = s.sid + '_' + track;
        let g = db.games.find((x) => x.gid === gid);
        if (!g) { g = { gid, cid: s.cid, sid: s.sid, seat: s.seat, name: s.name, track, plays: 0, likes: [], players: [] }; db.games.push(g); }
        Object.assign(g, { title, desc, code, status: 'pending', reason: '', at: now, name: s.name });
        log(db, { cid: s.cid, sid: s.sid, seat: s.seat, name: s.name, ev: '發佈遊戲', level: track, result: title });
        return Object.assign(studentView(db, s, now), { game: pubGame(g, s.sid) });
      }
      case 'game': {
        const e = auth(); if (e) return e;
        const g = db.games.find((x) => x.gid === req.gid && x.cid === s.cid);
        if (!g) return { ok: false, error: '找不到這個遊戲' };
        if (g.sid !== s.sid) {
          if (g.status !== 'approved') return { ok: false, error: '這個遊戲還沒通過老師審核' };
          if (!anyFull(s)) return { ok: false, error: '任一條路線 ' + LEVELS + ' 關全部過關，才能玩同學的遊戲' };
          g.players = g.players || [];
          if (g.players.indexOf(s.sid) < 0) { g.players.push(s.sid); g.plays = (g.plays || 0) + 1; }
        }
        return Object.assign(studentView(db, s, now), { game: Object.assign(pubGame(g, s.sid), { code: g.code }) });
      }
      case 'like': {
        const e = auth(); if (e) return e;
        const g = db.games.find((x) => x.gid === req.gid && x.cid === s.cid && x.status === 'approved');
        if (!g) return { ok: false, error: '找不到這個遊戲' };
        if (g.sid === s.sid) return { ok: false, error: '不能幫自己按讚' };
        g.likes = g.likes || [];
        const i = g.likes.indexOf(s.sid); if (i >= 0) g.likes.splice(i, 1); else g.likes.push(s.sid);
        return Object.assign(studentView(db, s, now), { game: pubGame(g, s.sid) });
      }
      // ----- teacher -----
      case 'captcha': {
        const S = sec(db);
        Object.keys(S.caps).forEach((k) => { if (S.caps[k].exp < now) delete S.caps[k]; });
        const keys = Object.keys(S.caps); if (keys.length > 30) keys.slice(0, keys.length - 30).forEach((k) => delete S.caps[k]);
        let code = ''; for (let i = 0; i < 4; i++) code += CAP_CHARS[Math.floor(Math.random() * CAP_CHARS.length)];
        const id = rid(16); S.caps[id] = { a: code, exp: now + 5 * 60000 };
        return { ok: true, id, svg: captchaSvg(code) };
      }
      case 'tlogin': {
        const S = sec(db);
        if (S.lockUntil > now) return { ok: false, error: '登入失敗太多次，請 ' + Math.ceil((S.lockUntil - now) / 60000) + ' 分鐘後再試', locked: true };
        const cap = S.caps[req.cap]; delete S.caps[req.cap]; // every captcha can be tried only once
        if (!cap || cap.exp < now) return { ok: false, error: '驗證碼過期了，請看新的驗證碼再輸入一次', recap: true };
        const good = String(req.capAns || '').trim().toUpperCase() === cap.a;
        const passOk = String(req.user || '') === String(db.admin.user) && String(req.pass || '') === String(db.admin.pass);
        if (!good || !passOk) {
          S.fails = (S.fails || 0) + 1;
          if (S.fails >= 5) { S.fails = 0; S.lockUntil = now + 10 * 60000; return { ok: false, error: '登入失敗 5 次，教師登入鎖定 10 分鐘', locked: true }; }
          return { ok: false, error: (!good ? '驗證碼不對' : '帳號或密碼錯誤') + '（再錯 ' + (5 - S.fails) + ' 次會鎖定 10 分鐘）', recap: true };
        }
        S.fails = 0;
        const t = rid(32); S.tokens = S.tokens.filter((x) => x.exp > now).slice(-4); S.tokens.push({ t, exp: now + 12 * 3600000 });
        return Object.assign(teacherView(db, req.cid, now), { ttoken: t });
      }
      case 'tlogout': { const S = sec(db); S.tokens = S.tokens.filter((x) => x.t !== req.ttoken); return { ok: true }; }
      case 'tsync': if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true }; return teacherView(db, req.cid, now);
      case 'tpass': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        if (String(req.oldPass || '') !== String(db.admin.pass)) return { ok: false, error: '目前的密碼不對' };
        const np = String(req.newPass || '').trim();
        if (np.length < 4) return { ok: false, error: '新密碼至少 4 個字' };
        db.admin.pass = np; if (req.newUser) db.admin.user = String(req.newUser).trim();
        return Object.assign(teacherView(db, req.cid, now), { changed: true });
      }
      case 'tclass': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        const cid = String(req.cid || '').trim();
        if (req.op === 'create') {
          if (!/^[A-Za-z0-9]{2,10}$/.test(cid)) return { ok: false, error: '班級代碼請用 2–10 個英文或數字，例如 501' };
          if (db.classes.some((c) => c.cid === cid)) return { ok: false, error: '已經有這個班級代碼' };
          db.classes.push({ cid, name: String(req.name || cid).slice(0, 20), mode: 'free', track: 'topdown', boss: 'normal', maxLevel: LEVELS, session: null });
        } else if (req.op === 'delete') {
          db.classes = db.classes.filter((c) => c.cid !== cid); db.students = db.students.filter((x) => x.cid !== cid);
        }
        return teacherView(db, cid, now);
      }
      case 'tset': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        const c = tcls(); if (!c) return { ok: false, error: '找不到班級' };
        if (TRACK_IDS.indexOf(req.track) >= 0 && c.track !== req.track) {
          c.track = req.track;
          // each track has its own map: towers standing on the new path are refunded in full
          const M = TDD.map(c.track);
          db.students.forEach((x) => { if (x.cid !== c.cid) return; x.td.towers = x.td.towers.filter((t) => { if (M.buildable(t.x, t.y)) return true; x.coins += t.spent || 0; return false; }); });
        }
        if (TDD.BOSS[req.boss]) c.boss = req.boss;
        if (req.mode === 'free' || req.mode === 'teacher') { if (req.mode !== c.mode) c.session = null; c.mode = req.mode; }
        if (req.maxLevel) c.maxLevel = clamp(req.maxLevel | 0, 1, LEVELS);
        if (req.name) c.name = String(req.name).slice(0, 20);
        return teacherView(db, c.cid, now);
      }
      case 'round': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        const c = tcls(); if (!c) return { ok: false, error: '找不到班級' };
        const se = c.session, build = clamp(+req.build || 90, 10, 1800) * 1000;
        if (req.op === 'start') {
          if (c.mode !== 'teacher') return { ok: false, error: '請先切換到教師控制模式' };
          const level = clamp(req.level | 0, 1, LEVELS), mins = clamp(+req.minutes || 10, 0.5, 120);
          c.maxLevel = Math.max(c.maxLevel || 1, level);
          c.session = { id: now, start: now, level, codeEnd: now + mins * 60000, battleAt: now + mins * 60000 + build, build, seed: now % 99991 + 7, settled: false, resolved: false };
          log(db, { cid: c.cid, ev: '開始回合', level: c.track + '-' + level, minutes: mins });
        } else if (req.op === 'settle') {
          if (!se || se.settled) return { ok: false, error: '現在沒有要結算的回合' };
          se.codeEnd = now; se.battleAt = now + build; settle(db, c, now);
        } else if (req.op === 'fight') {
          if (!se || se.resolved) return { ok: false, error: '現在沒有要開戰的回合' };
          if (!se.settled) { se.codeEnd = now; settle(db, c, now); }
          se.battleAt = now + 3000;
        } else if (req.op === 'end') { c.session = null; }
        return teacherView(db, c.cid, now);
      }
      case 'troster': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        const c = tcls(); if (!c) return { ok: false, error: '找不到班級' };
        let n = 0;
        (req.rows || []).forEach((r) => {
          const seat = parseInt(r.seat, 10), name = String(r.name || '').trim().slice(0, 12);
          if (!seat || seat < 1 || seat > 60 || !name) return;
          const exists = db.students.find((x) => x.cid === c.cid && x.seat === seat);
          let pw = String(r.pw || '').trim();
          if (req.pwMode === '4' || req.pwMode === '6') { if (!exists || req.resetPw || !exists.pw) pw = genPw(req.pwMode); else pw = ''; }
          else if (!pw && (!exists || !exists.pw)) pw = genPw('4');
          addStudent(db, c.cid, seat, name, pw); n++;
        });
        return Object.assign(teacherView(db, c.cid, now), { imported: n });
      }
      case 'tresetpw': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        db.students.forEach((x) => { if (x.cid === req.cid && (req.sid === '*' || x.sid === req.sid)) { x.pw = genPw(req.pwMode === '6' ? '6' : '4'); x.token = ''; } });
        return teacherView(db, req.cid, now);
      }
      case 'grant': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        const amt = clamp(req.amount | 0, -9999, 9999);
        db.students.forEach((x) => { if (x.cid === req.cid && (req.sid === '*' || x.sid === req.sid)) x.coins = Math.max(0, x.coins + amt); });
        return teacherView(db, req.cid, now);
      }
      case 'tresettd': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        db.students.forEach((x) => { if (x.cid === req.cid && (req.sid === '*' || x.sid === req.sid)) x.td = newTd(); });
        return teacherView(db, req.cid, now);
      }
      case 'theal': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        let n = 0;
        db.students.forEach((x) => { if (x.cid === req.cid && (req.sid === '*' || x.sid === req.sid) && x.td.hp < TDD.BASE_HP) { x.td.hp = TDD.BASE_HP; n++; } });
        const v = teacherView(db, req.cid, now); v.healed = n; return v;
      }
      case 'tremove': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        db.students = db.students.filter((x) => x.sid !== req.sid);
        return teacherView(db, req.cid, now);
      }
      case 'tgrades': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        return Object.assign(teacherView(db, req.cid, now), { logs: db.logs.filter((l) => l.cid === req.cid).slice(-2000) });
      }
      case 'tgames': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        return Object.assign(teacherView(db, req.cid, now), { games: db.games.filter((g) => g.cid === req.cid).sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.at - a.at).map((g) => Object.assign(pubGame(g, ''), { code: g.code })) });
      }
      case 'treview': {
        if (!isTeacher()) return { ok: false, error: '請重新登入', trelogin: true };
        const g = db.games.find((x) => x.gid === req.gid);
        if (!g) return { ok: false, error: '找不到這個遊戲' };
        if (req.op === 'delete') db.games = db.games.filter((x) => x !== g);
        else { g.status = req.ok ? 'approved' : 'rejected'; g.reason = req.ok ? '' : String(req.reason || '').slice(0, 80); }
        log(db, { cid: g.cid, sid: g.sid, seat: g.seat, name: g.name, ev: req.op === 'delete' ? '刪除遊戲' : req.ok ? '遊戲通過' : '遊戲退回', level: g.track, result: g.title });
        return Object.assign(teacherView(db, g.cid, now), { games: db.games.filter((x) => x.cid === g.cid).map((x) => Object.assign(pubGame(x, ''), { code: x.code })) });
      }
      default: return { ok: false, error: 'unknown action' };
    }
  }
  function freshDb() { return { admin: { user: 'admin', pass: '8888' }, classes: [], students: [], logs: [], games: [], v5: true, v6: true, v7: true }; }
  /* @shared-end */

  // ---------------- demo server (kept in this browser, with simulated classmates) ----------------
  const DKEY = 'arcade-academy.demo5';
  const NAMES = ['小安', '阿哲', '宥辰', '品妤', '子晴', '冠宇', '思妍', '柏翰', '語彤', '承恩', '芷萱', '睿哲', '亮亮', '米亞', '浩浩', '小葵', '彥廷', '可欣', '育誠', '佳穎', '以恩', '書豪', '詠晴', '家豪', '芯妤'];
  let ddb = null;
  function demoDb() {
    if (ddb) return ddb;
    try { ddb = JSON.parse(STORE.get(DKEY) || 'null'); } catch (e) { ddb = null; }
    if (!ddb || !ddb.admin) {
      ddb = freshDb();
      ddb.classes.push({ cid: 'DEMO', name: '示範班', mode: 'free', track: 'topdown', boss: 'normal', maxLevel: LEVELS, session: null });
      NAMES.forEach((name, i) => {
        const s = addStudent(ddb, 'DEMO', i + 1, name, '1234');
        if (i < 15) { // simulated classmates with some progress
          s.bot = true; s.seen = Date.now();
          const done = 2 + (i * 13) % 24;
          for (let k = 1; k <= done; k++) s.prog['topdown-' + k] = { n: 1, stars: 1 + (i + k) % 3, firstAt: 1, last: 1 };
          s.coins = 60 + (i * 37) % 120;
          botBuild(s, 'topdown');
          s.td.wave = Math.max(0, wavesEarned(done) - (i % 2)); s.td.fought = done; s.td.hp = TDD.BASE_HP - (i * 3) % 9;
          s.td.last = s.td.wave ? { n: s.td.wave, result: 'win', at: Date.now() } : null;
        }
      });
      // two finished games in the plaza and one waiting for the teacher, so the demo shows the whole flow
      const mkGame = (seat, track, lid, title, desc, status) => {
        const st = ddb.students.find((x) => x.seat === seat);
        for (let k = 1; k <= LEVELS; k++) st.prog[track + '-' + k] = { n: 1, stars: 3, firstAt: 1, last: 1 };
        ddb.games.push({ gid: st.sid + '_' + track, cid: 'DEMO', sid: st.sid, seat, name: st.name, track, title, desc, code: JSON.stringify(LV.byId(lid).solution()), status, reason: '', at: Date.now() - seat * 60000, plays: 3 + seat, likes: [], players: [] });
      };
      try {
        mkGame(3, 'topdown', 'topdown-39', '史萊姆大王的逆襲', '用劍氣打倒史萊姆大王！按住 B 可以開護盾。', 'approved');
        mkGame(8, 'shooter', 'shooter-39', '母艦保衛戰', '按 A 射擊、按 B 散射，擊落幽浮母艦。', 'approved');
        mkGame(5, 'platform', 'platform-31', '清光才能過關', '把史萊姆全部燒光再去碰旗子。', 'pending');
      } catch (e) { /* levels not loaded (backend build) */ }
    }
    return ddb;
  }
  const demoSave = () => { try { STORE.set(DKEY, JSON.stringify(ddb)); } catch (e) { /* */ } };
  // a simulated classmate spends coins on towers next to the path
  function botBuild(s, track) {
    const c = clearedIn(s, track), td = s.td, T = TDD.TSTAT;
    for (let guard = 0; guard < 14; guard++) {
      const up = td.towers.find((t) => t.lvl < 4 && s.coins >= T[t.type].up[t.lvl] + 20);
      if (up && Math.random() < 0.45) { const cost = T[up.type].up[up.lvl]; s.coins -= cost; up.spent += cost; if (up.lvl === 1) up.br = Math.random() < 0.5 ? 'A' : 'B'; up.lvl++; continue; }
      const types = TDD.TOWER_ORDER.filter((k) => T[k].unlock * PER_WAVE <= c && T[k].price <= s.coins);
      if (!types.length || td.towers.length >= TDD.MAX_TOWERS) return;
      const type = types[Math.floor(Math.random() * types.length)];
      let spot = null;
      for (let k = 0; k < 60 && !spot; k++) {
        const x = rint(1, TDD.COLS - 2), y = rint(0, TDD.ROWS - 1);
        if (!TDD.map(track).buildable(x, y) || td.towers.some((t) => t.x === x && t.y === y)) continue;
        let near = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (TDD.map(track).PATH.has((x + dx) + ',' + (y + dy))) near++;
        if (near >= 2) spot = { x, y };
      }
      if (!spot) return;
      s.coins -= T[type].price; td.tid = (td.tid || 0) + 1;
      td.towers.push({ id: 'T' + String(td.tid).padStart(4, '0'), x: spot.x, y: spot.y, type, lvl: 1, br: '', tgt: 'first', spent: T[type].price });
    }
  }
  function botTick() {
    const db = demoDb(), now = Date.now();
    db.students.forEach((s) => {
      if (!s.bot) return;
      s.seen = now;
      const c = db.classes.find((x) => x.cid === s.cid); if (!c) return;
      if (c.mode === 'free') {
        if (Math.random() > 0.012) return;
        const n = clearedIn(s, c.track);
        if (n < LEVELS && (s.td.fought >= n || wavesEarned(n) <= s.td.wave)) {
          const id = c.track + '-' + (n + 1); s.prog[id] = { n: 1, stars: rint(1, 3), firstAt: now, last: now };
          const amt = reward(s, id, true).amt; s.coins += amt; s.earned = (s.earned || 0) + amt;
          log(db, { cid: c.cid, sid: s.sid, seat: s.seat, name: s.name, ev: '過關', level: id, coins: amt });
        } else if (s.td.wave < TDD.WAVES && wavesEarned(n) >= s.td.wave + 1) { botBuild(s, c.track); fightWave(db, c, s, seedOf(s.sid) + s.td.wave * 101 + (s.td.tries || 0) * 7); }
      } else if (c.session) {
        const ph = phaseOf(c.session, now), id = c.track + '-' + c.session.level;
        if (ph === 'code' && Math.random() < 0.03) { const t = s.tasks[id] || (s.tasks[id] = { best: 0, total: 4 }); if (t.best < t.total && Math.random() < 0.6) t.best++; }
        if (ph === 'build' && s.builtFor !== c.session.id && Math.random() < 0.1) { s.builtFor = c.session.id; botBuild(s, c.track); }
      }
    });
  }
  setInterval(() => { if (isDemo() && ddb) { ddb = null; demoDb(); botTick(); demoSave(); } }, 1000);

  // ---------------- client ----------------
  const isDemo = () => cfg.mode === 'demo' || !cfg.url;
  async function call(action, payload) {
    const req = Object.assign({ action, sid: cfg.sid, token: cfg.token, ttoken: cfg.ttoken }, payload || {});
    if (isDemo()) {
      await new Promise((r) => setTimeout(r, 30 + Math.random() * 60));
      ddb = null; // re-read: a teacher tab and student tabs on this computer share the demo class
      const db = demoDb(), r = rules(db, req, Date.now());
      demoSave();
      return JSON.parse(JSON.stringify(r));
    }
    const res = await fetch(cfg.url, { method: 'POST', body: JSON.stringify(req), redirect: 'follow' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }
  function resetDemo() { ddb = null; STORE.del(DKEY); }
  return { get cfg() { return cfg; }, saveCfg, call, isDemo, phaseOf, levelBase, hintCost, reward, clearedIn, waveBonus, LEVELS, PER_WAVE, wavesEarned, TRACK_IDS, rules, resetDemo, demoDb };
})();
