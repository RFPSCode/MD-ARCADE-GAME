// Sign-in: students pick their class and seat and type the password on their account card;
// the teacher signs in with the admin account. One login per student: signing in elsewhere logs this one out.
const LOGIN = (() => {
  // index.html = student sign-in only; teacher.html = teacher sign-in only (a separate address, so students do not
  // poke at the teacher form). In the offline demo the student page links to the teacher sign-in for trying it out.
  const TEACHER_PAGE = window.PAGE_ROLE === 'teacher';
  let demoTeacher = false;
  function setRole(role) {
    document.body.classList.remove('login', 'student', 'teacher');
    document.body.classList.add(role);
    $('loginView').classList.toggle('hidden', role !== 'login');
    $('teacherView').classList.toggle('hidden', role !== 'teacher');
    if (role !== 'student' && TDUI.open) TDUI.show(false);
  }
  async function show(msg) {
    setRole('login');
    const c = NET.cfg, demo = NET.isDemo();
    $('loginView').innerHTML = '<div class="lgBox single">' +
      '<div class="lgHero"><svg viewBox="0 0 24 24" width="54" height="54"><rect x="2" y="4" width="20" height="16" rx="4" fill="#fff"/><rect x="5" y="7" width="14" height="8" rx="1.5" fill="#4b2b8f"/><rect x="8" y="9" width="2" height="2" fill="#87f2ff"/><rect x="14" y="9" width="2" height="2" fill="#87f2ff"/><circle cx="7" cy="17.5" r="1.2" fill="#4b2b8f"/><circle cx="17" cy="17.5" r="1.2" fill="#ff2121"/></svg><h1>Arcade 積木學院' + (TEACHER_PAGE || demoTeacher ? '・教師後台' : '') + '</h1><p>' + (TEACHER_PAGE || demoTeacher ? '建立班級與帳號、控制課堂、查看成績、試玩關卡' : '用 MakeCode Arcade 積木闖關賺金幣，買武器守住自己的城堡！') + '</p><span class="pill" style="background:#fff;color:#4b2b8f">' + (demo ? '💻 單機示範模式' : '☁️ 雲端模式') + '</span></div>' +
      (TEACHER_PAGE || demoTeacher ? '' : '<form class="lgCard" id="lgS"><h2>🎒 學生登入</h2>' +
      '<div class="field"><label>班級</label><select id="lgCls"><option value="">載入中…</option></select></div>' +
      '<div class="grid2"><div class="field"><label>座號</label><select id="lgSeat">' + Array.from({ length: 40 }, (_, i) => '<option value="' + (i + 1) + '"' + (+c.seat === i + 1 ? ' selected' : '') + '>' + String(i + 1).padStart(2, '0') + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>密碼</label><input id="lgPw" type="password" inputmode="numeric" autocomplete="off"></div></div>' +
      '<p class="lgErr" id="lgErrS">' + esc(msg || '') + '</p>' +
      '<button class="bigBtn">進入闖關 ▶</button></form>') +
      (TEACHER_PAGE || demoTeacher ? '<form class="lgCard" id="lgT"><h2>🧑‍🏫 教師登入</h2>' +
      '<div class="grid2"><div class="field"><label>帳號</label><input id="lgUser" value="' + esc(c.user || 'admin') + '" autocomplete="username"></div>' +
      '<div class="field"><label>密碼</label><input id="lgPass" type="password" autocomplete="current-password"></div></div>' +
      '<div class="field"><label>驗證碼（看圖輸入 4 個字，不分大小寫）</label><div class="capRow"><span id="lgCapImg" class="capImg"></span><button type="button" id="lgCapNew" title="換一張">🔄</button><input id="lgCap" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false"></div></div>' +
      '<p class="note" style="margin:0 0 6px">教師可以建立班級與學生帳號、印帳號卡、切換自由／老師控制模式、設定截止時間與魔王難度，並查看成績。</p>' +
      '<p class="lgErr" id="lgErrT">' + esc(msg || '') + '</p>' +
      '<button class="bigBtn" style="background:#4b2b8f;box-shadow:0 4px 0 #2e1a5c">進入教師後台 ▶</button></form>' : '') +
      '<div class="lgFoot">' + (demo ? '目前是<b>單機示範模式</b>：資料只存在這台電腦。' + (TEACHER_PAGE || demoTeacher ? '教師：<b>admin / 8888</b>。' : '學生：「示範班」座號 <b>16–25</b>，密碼 <b>1234</b>（1–15 號是模擬同學）。') : '已連線到班級伺服器。') +
      (demo && !TEACHER_PAGE ? ' <a href="#" id="lgDemoSwap">' + (demoTeacher ? '← 回到學生登入' : '（示範用）試試教師後台 →') + '</a>' : '') +
      '<details><summary>伺服器設定（老師用）</summary><div>伺服器網址：Apps Script 的 /exec 網址，或 Firebase 網站的 /api（留空＝單機示範模式）<input id="lgUrl" value="' + esc(c.mode === 'demo' ? '' : c.url || '') + '" placeholder="https://script.google.com/macros/s/…/exec"><button type="button" id="lgSaveUrl">儲存</button> <button type="button" id="lgResetDemo" style="background:#eee;color:#333">重設示範資料</button></div></details></div>' +
      '</div>';
    if ($('lgDemoSwap')) $('lgDemoSwap').onclick = (e) => { e.preventDefault(); demoTeacher = !demoTeacher; show(); };
    if ($('lgS')) $('lgS').onsubmit = async (e) => {
      e.preventDefault();
      const cid = $('lgCls').value, seat = $('lgSeat').value, pw = $('lgPw').value.trim();
      if (!cid) { $('lgErrS').textContent = '請選擇班級'; return; }
      if (!pw) { $('lgErrS').textContent = '請輸入密碼（在老師發的帳號卡上）'; return; }
      $('lgErrS').textContent = '登入中…';
      let r;
      try { r = await NET.call('login', { cid, seat, pw }); } catch (er) { r = { ok: false, error: '連不到班級伺服器，請檢查網路，或請老師確認伺服器網址' }; }
      if (!r.ok) { $('lgErrS').textContent = r.error; AU.sfx('deny'); return; }
      Object.assign(NET.cfg, { role: 'student', sid: r.me.sid, token: r.token, cid, seat, pass: '' }); NET.saveCfg();
      ACCT.take(r);
      enterStudent();
    };
    if (!$('lgT')) return loadClasses(c);
    let capId = '';
    async function newCap() {
      $('lgCapImg').innerHTML = '…'; $('lgCap').value = '';
      const r = await NET.call('captcha', {}).catch(() => ({ ok: false }));
      if (r.ok) { capId = r.id; $('lgCapImg').innerHTML = r.svg; } else $('lgCapImg').textContent = '連不到伺服器';
    }
    $('lgCapNew').onclick = newCap;
    newCap();
    $('lgT').onsubmit = async (e) => {
      e.preventDefault();
      const user = $('lgUser').value.trim(), pass = $('lgPass').value, capAns = $('lgCap').value.trim();
      if (capAns.length < 4) { $('lgErrT').textContent = '請輸入圖片裡的 4 個字'; return; }
      $('lgErrT').textContent = '登入中…';
      const r = await NET.call('tlogin', { cid: NET.cfg.tcid, user, pass, cap: capId, capAns }).catch(() => ({ ok: false, error: '連不到班級伺服器', recap: true }));
      if (!r.ok) { $('lgErrT').textContent = r.error; AU.sfx('deny'); newCap(); return; }
      Object.assign(NET.cfg, { role: 'teacher', sid: '', token: '', user, ttoken: r.ttoken }); NET.saveCfg();
      enterTeacher(r);
    };
    loadClasses(c);
  }
  function bindSettings() {
    $('lgSaveUrl').onclick = () => { const u = $('lgUrl').value.trim(); if (u && !/\/exec(\?|$)/.test(u) && !/^(https:\/\/[^\s]+)?\/api$/.test(u)) { toast('網址要以 /exec（Apps Script）或 /api（Firebase）結尾'); return; } NET.cfg.url = u; NET.cfg.mode = u ? 'gas' : 'demo'; NET.saveCfg(); toast(u ? '已設定班級伺服器' : '已切換為示範模式'); show(); };
    $('lgResetDemo').onclick = () => UI.confirmBox('要清除示範模式的所有資料（班級、學生、金幣、塔防）嗎？', '清除', '取消', (ok) => { if (ok) { NET.resetDemo(); toast('已重設'); show(); } });
  }
  // class list from the server (student sign-in only)
  async function loadClasses(c) {
    bindSettings();
    if (!$('lgCls')) return;
    try {
      const r = await NET.call('classes', {});
      const list = (r.classes || []);
      $('lgCls').innerHTML = list.length ? list.map((k) => '<option value="' + esc(k.cid) + '"' + (k.cid === c.cid ? ' selected' : '') + '>' + esc(k.name) + '（' + esc(k.cid) + '）</option>').join('') : '<option value="">（還沒有班級，請老師建立）</option>';
    } catch (er) { $('lgCls').innerHTML = '<option value="">連不到伺服器</option>'; $('lgErrS').textContent = '連不到班級伺服器：請檢查網路，或請老師確認伺服器網址。'; }
  }
  function enterStudent() {
    setRole('student');
    $('whoAmI').innerHTML = '<span class="clsDot" style="background:' + classColor(ACCT.A.cls && ACCT.A.cls.cid) + '"></span>' + esc((ACCT.A.cls ? ACCT.A.cls.name + '・' : '') + ACCT.A.me.seat + ' 號 ' + ACCT.A.me.name);
    UI.enterStudent();
  }
  function enterTeacher(r) {
    setRole('teacher');
    $('whoAmI').textContent = '🧑‍🏫 ' + NET.cfg.user + (NET.isDemo() ? '（示範）' : '');
    TEACH.enter(r);
  }
  // teacher test play (see ACCT.startTest): looks like the student screen, with a way back
  function enterTest(l, withSol) {
    ACCT.startTest(l.track.id);
    setRole('student'); document.body.classList.add('testing');
    $('whoAmI').textContent = '🧪 教師試玩';
    UI.testLevel(l, withSol);
  }
  async function exitTest() {
    document.body.classList.remove('testing');
    if (TDUI.open) TDUI.show(false);
    ACCT.signOut(); UI.leave(); UI.closeModal();
    const r = await NET.call('tsync', { cid: NET.cfg.tcid }).catch(() => ({ ok: false }));
    if (r.ok) enterTeacher(r); else logout('請重新登入');
  }
  function logout(msg) {
    document.body.classList.remove('testing');
    const wasTeacher = document.body.classList.contains('teacher');
    if (wasTeacher && NET.cfg.ttoken) NET.call('tlogout', {}).catch(() => {});
    Object.assign(NET.cfg, wasTeacher ? { role: '', ttoken: '' } : { role: '', pass: '', sid: '', token: '' }); NET.saveCfg();
    ACCT.signOut(); UI.leave(); UI.closeModal();
    show(msg);
  }
  async function boot() {
    UI.init();
    const c = NET.cfg;
    if (!TEACHER_PAGE && c.role === 'student' && c.sid && c.token) { const r = await ACCT.call('sync'); if (r.ok) return enterStudent(); }
    if (TEACHER_PAGE && c.role === 'teacher' && c.ttoken) { const r = await NET.call('tsync', { cid: c.tcid }).catch(() => ({ ok: false })); if (r.ok) return enterTeacher(r); }
    show();
  }
  $('btnLogout').onclick = () => (document.body.classList.contains('testing') ? exitTest() : UI.confirmBox('要登出嗎？', '登出', '取消', (ok) => ok && logout()));
  BUS.on('relogin', (m) => { if (document.body.classList.contains('student')) { toast(m || '請重新登入', 3500); logout(m); } });
  $('btnTestExit').onclick = () => exitTest();
  return { boot, show, logout, enterTest, exitTest };
})();
