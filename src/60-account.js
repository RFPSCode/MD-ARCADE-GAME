// The signed-in student's account as last reported by the server (coins, progress and tower defence live
// on the server), plus each level's workspace, which is kept in this browser.
const ACCT = (() => {
  const A = { me: null, cls: null, sess: null, board: [], now: 0, off: 0 };
  function take(r, t0) {
    if (!r || !r.ok) return r;
    if (t0) { const off = r.now - (t0 + Date.now()) / 2; A.off = A.me ? A.off * 0.7 + off * 0.3 : off; }
    const prev = { track: A.cls && A.cls.track, mode: A.cls && A.cls.mode, coins: A.me ? A.me.coins : null, sess: A.sess && A.sess.id, phase: A.sess && A.sess.phase, level: A.sess && A.sess.level };
    if (r.me) A.me = r.me;
    if (r.cls) A.cls = r.cls;
    if ('sess' in r) A.sess = r.sess;
    if (r.board) A.board = r.board;
    A.now = r.now;
    if (prev.coins !== null && A.me && A.me.coins !== prev.coins) BUS.emit('coins', A.me.coins - prev.coins);
    if (prev.track && A.cls.track !== prev.track) BUS.emit('track', A.cls.track);
    if (prev.mode && A.cls.mode !== prev.mode) BUS.emit('mode', A.cls.mode);
    const ph = A.sess && A.sess.phase;
    if (prev.sess !== (A.sess && A.sess.id) || prev.phase !== ph) BUS.emit('phase', ph || 'none', prev.phase || 'none');
    BUS.emit('acct');
    return r;
  }
  // ---- teacher test play: a local pretend student, nothing is sent to the server or recorded ----
  let test = false;
  function startTest(trackId) {
    test = true; codes = null;
    A.me = { sid: 'TEACHER-TEST', seat: '', name: '老師試玩', coins: 0, earned: 0, prog: {}, used: {}, tasks: {}, td: { wave: 0, fought: 0, hp: TDD.BASE_HP, towers: [], log: [] } };
    A.cls = { cid: 'TEST', name: '教師試玩', mode: 'free', track: trackId, boss: 'normal', maxLevel: NET.LEVELS };
    A.sess = null; A.board = []; A.now = Date.now(); A.off = 0;
  }
  function testCall(action, p) {
    p = p || {};
    if (action === 'clear') { A.me.prog[p.level] = { stars: 3, at: Date.now() }; return take({ ok: true, me: A.me, reward: { amt: 0, first: true, test: true }, now: Date.now() }); }
    if (action === 'buyhint') { A.me.used[p.level] = Object.assign({}, A.me.used[p.level], { [p.kind]: true }); return take({ ok: true, me: A.me, now: Date.now() }); }
    if (['sync', 'tasks', 'games'].indexOf(action) >= 0) return take({ ok: true, me: A.me, cls: A.cls, sess: null, board: [], now: Date.now(), games: [], mine: [] });
    return { ok: false, error: '教師試玩模式不會使用塔防和遊戲廣場' };
  }
  async function call(action, payload) {
    if (test) return testCall(action, payload);
    const t0 = Date.now();
    let r;
    try { r = await NET.call(action, payload); } catch (e) { r = { ok: false, error: '連不到班級伺服器' }; }
    if (r.relogin) BUS.emit('relogin', r.error);
    return take(r, t0);
  }
  const sNow = () => Date.now() + A.off;
  const coins = () => (A.me ? A.me.coins : 0);
  const track = () => LV.track(A.cls ? A.cls.track : 'topdown');
  const teacherMode = () => !!(A.cls && A.cls.mode === 'teacher');
  const phase = () => (teacherMode() && A.sess ? NET.phaseOf(A.sess, sNow()) : 'none');
  const prog = (id) => (A.me && A.me.prog[id]) || null;
  const used = (id) => (A.me && A.me.used[id]) || {};
  const cleared = () => (A.me ? NET.clearedIn(A.me, track().id) : 0);
  // free mode: after each first clear the student fights one wave before starting a new level
  const owesWave = () => !test && !teacherMode() && A.me && A.me.td.wave < TDD.WAVES && A.me.td.fought < cleared() && NET.wavesEarned(cleared()) >= A.me.td.wave + 1;
  const canFight = () => !test && !teacherMode() && A.me && A.me.td.wave < TDD.WAVES && NET.wavesEarned(cleared()) >= A.me.td.wave + 1;
  function unlocked(l) {
    if (FLAGS.all === '1' || test) return true;
    if (l.idx > limit()) return false;
    if (teacherMode()) return true;
    return l.idx === 1 || !!prog(l.track.id + '-' + (l.idx - 1));
  }
  // the highest level the teacher has opened (same rule as the server's levelLimit)
  function limit() {
    if (test || !A.cls) return NET.LEVELS;
    if (teacherMode() && A.sess && A.sess.phase !== 'none') return A.sess.level;
    return Math.max(1, Math.min(NET.LEVELS, A.cls.maxLevel || NET.LEVELS));
  }
  const lockReason = (l) => (l.idx > limit() ? '老師目前開放到第 ' + limit() + ' 關' : '先完成前一關才能解鎖');
  // workspaces per student, per level
  const codeKey = () => 'arcade-academy.code.' + (NET.isDemo() ? 'demo.' : '') + (A.me ? A.me.sid : 'x');
  let codes = null;
  function loadCodes() { try { codes = JSON.parse(STORE.get(codeKey()) || '{}'); } catch (e) { codes = {}; } }
  const getCode = (id) => { if (!codes) loadCodes(); return codes[id]; };
  const setCode = (id, st) => { if (!codes) loadCodes(); if (st) codes[id] = st; else delete codes[id]; STORE.set(codeKey(), JSON.stringify(codes)); };
  function signOut() { test = false; A.me = null; A.cls = null; A.sess = null; A.board = []; codes = null; }
  return { A, startTest, get testing() { return test; }, take, call, sNow, coins, track, teacherMode, phase, prog, used, cleared, owesWave, canFight, unlocked, limit, lockReason, getCode, setCode, signOut, reloadCodes: () => { codes = null; } };
})();
