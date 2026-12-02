// Teacher dashboard.
//   課堂   — pick the class, free / teacher-controlled mode, track and boss; in teacher mode run rounds:
//            level + deadline → automatic pay for finished tasks → build time → the whole class fights.
//   帳號   — class roster: import names, automatic passwords, export, A4 account cards, reset passwords.
//   成績   — every student's levels, tasks, stars, waves and coins; CSV export and the activity log.
//   設定   — admin password, coins, delete class.
const TEACH = (() => {
  const seatCell = (n) => '<td><span class="seatTag" style="background:' + seatGroup(n).color + '">' + String(n).padStart(2, '0') + '</span></td>';
  const T = { data: null, off: 0, lastPoll: 0, tab: 'live', grades: null, sims: {}, showPw: false };
  const coinIco = '<i class="coinIco"></i>';
  const setH = (node, html) => { if (node && node._h !== html) { node.innerHTML = html; node._h = html; } };
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const sNow = () => Date.now() + T.off;
  const cid = () => (T.data && T.data.cls ? T.data.cls.cid : '');
  async function call(action, payload) {
    const t0 = Date.now();
    let r;
    try { r = await NET.call(action, Object.assign({ cid: NET.cfg.tcid }, payload || {})); } catch (e) { r = { ok: false, error: '連不到班級伺服器' }; }
    if (!r.ok && r.trelogin) { toast('教師登入已過期，請重新登入', 3000); LOGIN.logout('教師登入已過期（12 小時），請重新登入'); return r; }
    if (r.ok && r.classes) {
      const off = r.now - (t0 + Date.now()) / 2; T.off = T.data ? T.off * 0.7 + off * 0.3 : off;
      T.data = r;
      if (r.cls && NET.cfg.tcid !== r.cls.cid) { NET.cfg.tcid = r.cls.cid; NET.saveCfg(); }
      if (r.logs) T.grades = r.logs;
      if (r.games) T.games = r.games;
      update();
    } else if (!r.ok) toast(r.error);
    return r;
  }
  const download = (name, text, type) => { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: type || 'text/csv;charset=utf-8' })), download: name }); document.body.appendChild(a); a.click(); a.remove(); };
  const csv = (rows) => '﻿' + rows.map((r) => r.map((x) => { const s = String(x === undefined || x === null ? '' : x); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');

  function enter(r) {
    T.data = r; T.off = r.now - Date.now();
    if (r.cls) { NET.cfg.tcid = r.cls.cid; NET.saveCfg(); }
    $('teacherView').innerHTML =
      '<div class="tTop"><div class="field" style="margin:0"><label>班級</label><select id="tCls"></select></div><button class="mbtn" id="tNewCls">＋ 新增班級</button>' +
      '<div class="tTabs" id="tTabs">' + [['live', '🎮 課堂'], ['roster', '👥 帳號'], ['grades', '📊 成績'], ['test', '🧪 試玩關卡'], ['games', '🎨 作品'], ['set', '⚙ 設定']].map(([k, n]) => '<button data-tab="' + k + '">' + n + '</button>').join('') + '</div></div>' +
      '<div id="tBody"></div>';
    $('tCls').onchange = () => { NET.cfg.tcid = $('tCls').value; NET.saveCfg(); T.grades = null; T.sims = {}; call('tsync').then(render); };
    $('tNewCls').onclick = newClass;
    document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { T.tab = b.dataset.tab; if (T.tab === 'grades') call('tgrades'); if (T.tab === 'games') { T.games = null; call('tgames').then((r) => { if (r.ok) { T.games = r.games; render(); } }); } render(); });
    render();
  }
  function newClass() {
    UI.modal(UI.titled('新增班級', '<div class="grid2"><div class="field"><label>班級代碼（英文或數字）</label><input id="ncId" placeholder="501"></div><div class="field"><label>班級名稱</label><input id="ncName" placeholder="五年一班"></div></div><div class="mrow"><button class="mbtn primary" id="ncOk">建立</button></div>'), { width: '480px' });
    $('ncOk').onclick = async () => {
      const id = $('ncId').value.trim();
      const r = await NET.call('tclass', { op: 'create', cid: id, name: $('ncName').value.trim() || id }).catch(() => ({ ok: false, error: '連不到伺服器' }));
      if (!r.ok) { toast(r.error); return; }
      UI.closeModal(); NET.cfg.tcid = id; NET.saveCfg(); T.tab = 'roster'; await call('tsync'); render();
      toast('已建立班級，接著匯入學生名冊');
    };
  }
  // ---------------- render ----------------
  function render() {
    const d = T.data, body = $('tBody'); if (!body) return;
    if (d.cls) $('tCls').style.setProperty('--clsc', classColor(d.cls.cid));
    $('tCls').innerHTML = d.classes.map((c) => '<option value="' + esc(c.cid) + '"' + (d.cls && c.cid === d.cls.cid ? ' selected' : '') + ' style="color:' + classColor(c.cid) + '">■ ' + esc(c.name) + '（' + esc(c.cid) + '，' + c.n + ' 人）</option>').join('') || '<option>（還沒有班級）</option>';
    document.querySelectorAll('[data-tab]').forEach((b) => { b.classList.toggle('on', b.dataset.tab === T.tab); if (b.dataset.tab === 'games') { const c = d.cls && (d.classes.find((x) => x.cid === d.cls.cid) || {}).pending; b.innerHTML = '🎨 作品' + (c ? ' <span class="pill bad">' + c + '</span>' : ''); } });
    body._h = '';
    if (!d.cls) { body.innerHTML = '<div class="card"><h4>開始使用</h4><p>還沒有班級。按上面的「＋ 新增班級」，再到「帳號」匯入學生名冊。</p></div>' + importHtml(); bindImport(); return; }
    if (T.tab === 'live') renderLive(body);
    else if (T.tab === 'roster') renderRoster(body);
    else if (T.tab === 'grades') renderGrades(body);
    else if (T.tab === 'games') renderGames(body);
    else if (T.tab === 'test') renderTest(body);
    else renderSet(body);
    update();
  }
  // ---- 試玩關卡: the teacher can play every level (all unlocked, hints and solutions free, nothing recorded) ----
  function renderTest(body) {
    const tid = T.testTrack || (T.data.cls && T.data.cls.track) || 'topdown', tr = LV.track(tid);
    body.innerHTML = '<div class="card"><h4>🧪 試玩關卡與解答</h4><p class="note" style="margin-top:0">老師可以直接進入任何一關試玩：所有關卡都開放，提示和解答免費，<b>不會記錄成績、也不影響學生</b>。按「📘 解答」會直接載入解答積木並執行；也可以展開看解答說明。</p>' +
      '<div class="tTracks" style="margin-bottom:8px">' + LV.TRACKS.map((t) => '<button class="mbtn' + (t.id === tid ? ' primary' : '') + '" data-ttr="' + t.id + '">' + t.icon + ' ' + esc(t.name) + '</button>').join('') + '</div>' +
      '<div class="testGrid">' + tr.levels.map((l) => '<div class="testLv' + (l.review ? ' rv' : '') + '"><b>' + l.idx + '</b><span>' + esc(l.title) + '</span><small>' + (l.adds.length ? '新積木：' + l.adds.length + ' 種' : '複習') + '・' + LV.prepare(l).checks.length + ' 項任務</small>' +
        '<div class="mrow"><button class="mbtn" data-play="' + l.id + '">▶ 試玩</button><button class="mbtn" data-sol="' + l.id + '">📘 解答</button></div></div>').join('') + '</div></div>';
    body.querySelectorAll('[data-ttr]').forEach((b) => b.onclick = () => { T.testTrack = b.dataset.ttr; render(); });
    body.querySelectorAll('[data-play]').forEach((b) => b.onclick = () => LOGIN.enterTest(LV.byId(b.dataset.play), false));
    body.querySelectorAll('[data-sol]').forEach((b) => b.onclick = () => LOGIN.enterTest(LV.byId(b.dataset.sol), true));
  }
  // ---- 課堂 ----
  function renderLive(body) {
    const c = T.data.cls;
    body.innerHTML = '<div class="tGrid"><div>' +
      '<div class="card"><h4>🧭 闖關模式</h4><div class="seg2" id="tMode"><button data-mode="free"><b>🗺 自由闖關</b><small>學生自己的步調：每過一關就領金幣，每過兩關（新概念＋複習）打一波塔防</small></button><button data-mode="teacher"><b>🧑‍🏫 老師控制</b><small>老師指定關卡和截止時間，到點依完成任務發金幣，全班同時開戰</small></button></div></div>' +
      '<div class="card" id="tRound" style="margin-top:12px"></div>' +
      '<div class="card" style="margin-top:12px"><h4>📺 全班塔防 <span id="tGridInfo" class="note" style="margin:0 0 0 8px"></span><button class="mbtn" id="tHealAll" style="margin-left:auto;flex:none">❤ 全班補滿血</button><button class="mbtn" id="tProj" style="flex:none">⛶ 投影</button></h4><div class="miniGrid" id="tMinis"></div></div>' +
      '</div><div>' +
      '<div class="card"><h4>🎮 闖關類型</h4><div class="tracks" id="tTracks"></div></div>' +
      '<div class="card" style="margin-top:12px"><h4>👹 魔王難易度</h4><div class="seg4" id="tBoss">' + Object.keys(TDD.BOSS).map((k) => '<button data-boss="' + k + '">' + TDD.BOSS[k].name + '</button>').join('') + '</div><p class="note">影響每一波敵人的血量和第 10、20 波魔王。每位學生有自己的地圖和城堡（血量 ' + TDD.BASE_HP + '），失守時城堡會修好，下次重打同一波。學生表格的 ❤ 可幫單一學生補滿血。</p></div>' +
      '<div class="card" style="margin-top:12px"><h4>👥 學生 <span id="tCount" class="note" style="margin:0 0 0 6px"></span></h4><div class="tblWrap"><table class="stbl"><thead><tr><th>座號</th><th>姓名</th><th id="tColTask">闖關</th><th class="n">金幣</th><th>塔防</th></tr></thead><tbody id="tStudents"></tbody></table></div></div>' +
      '</div></div>';
    body.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => {
      if (b.dataset.mode === c.mode) return;
      UI.confirmBox(b.dataset.mode === 'teacher' ? '切換到「老師控制」？學生要等你開始回合，才知道要做哪一關。' : '切換到「自由闖關」？進行中的回合會結束。', '切換', '取消', (ok) => ok && call('tset', { mode: b.dataset.mode }).then(render));
    });
    body.querySelectorAll('[data-boss]').forEach((b) => b.onclick = () => call('tset', { boss: b.dataset.boss }).then((x) => x.ok && toast('魔王難易度：' + TDD.BOSS[b.dataset.boss].name)));
    const heal = (sid, msg) => UI.confirmBox(msg, '補滿', '取消', (ok) => ok && call('theal', { sid }).then((x) => x.ok && toast(x.healed ? '已補滿 ' + x.healed + ' 人的城堡血量（' + TDD.BASE_HP + '❤）' : '大家的血量本來就是滿的')));
    $('tHealAll').onclick = () => heal('*', '把全班每個人的城堡血量都補滿到 ' + TDD.BASE_HP + '❤？');
    $('tStudents').onclick = (e) => { const b = e.target.closest('[data-heal]'); if (b) heal(b.dataset.heal, '把 ' + b.dataset.nm + ' 的城堡血量補滿到 ' + TDD.BASE_HP + '❤？'); };
    $('tProj').onclick = () => { const w = $('tMinis'); if (document.fullscreenElement) document.exitFullscreen(); else if (w.requestFullscreen) w.requestFullscreen().catch(() => toast('這個瀏覽器不支援全螢幕')); };
    T.miniKey = '';
  }
  function roundHtml() {
    const d = T.data, c = d.cls, se = d.sess, now = sNow();
    // level gate: students cannot clear (or earn coins for) any level above this
    const tr0 = LV.track(c.track), lim = Math.min(c.maxLevel || tr0.levels.length, tr0.levels.length);
    const gate = '<div class="gate"><div class="field"><label>🔓 開放到第幾關（學生不能做更後面的關卡）</label><div class="mrow" style="margin:0"><select id="gLim">' +
      tr0.levels.map((l) => '<option value="' + l.idx + '"' + (l.idx === lim ? ' selected' : '') + '>第 ' + l.idx + ' 關：' + esc(l.title) + (l.idx === tr0.levels.length ? '（全部開放）' : '') + '</option>').join('') +
      '</select><button class="mbtn" id="gPrev">− 1</button><button class="mbtn" id="gNext">+ 1</button><button class="mbtn" id="gAll">全部開放</button></div></div>' +
      '<p class="note" style="margin:4px 0 0">' + (c.mode === 'teacher' ? '回合進行中以「這一回合的關卡」為準；回合結束後學生可以複習到這一關。' : '學生要一關一關過，最多只能做到這一關；伺服器也會擋，不會多拿金幣。') + '</p></div>';
    if (c.mode !== 'teacher') return gate + '<h4>🗺 自由闖關中</h4><p class="note" style="margin:0">學生自己闖關：每過一關領金幣，每過兩關在自己的地圖打一波（共 ' + TDD.WAVES + ' 波，第 10、20 波有魔王）。要統一進度時，切換到「老师控制」。</p>'.replace('老师', '老師');
    const lvOpts = LV.track(c.track).levels.map((l) => '<option value="' + l.idx + '"' + (se && se.level === l.idx ? ' selected' : '') + '>第 ' + l.idx + ' 關：' + esc(l.title) + '</option>').join('');
    const ph = se ? se.phase : 'none';
    const steps = [['code', '① 闖關'], ['build', '② 結算＋佈置'], ['battle', '③ 全班開戰']].map(([k, n]) => '<span class="' + (ph === k ? 'on' : '') + '">' + n + '</span>').join('<i>›</i>');
    let status = '';
    if (ph === 'code') status = '<div class="bigclock">第 ' + se.level + ' 關　截止倒數 <b>' + mmss(se.codeEnd - now) + '</b></div>';
    else if (ph === 'build') status = '<div class="bigclock">已結算金幣　開戰倒數 <b>' + mmss(se.battleAt - now) + '</b></div>';
    else if (ph === 'battle') { const res = se.results ? Object.values(se.results) : []; status = '<div class="bigclock">⚔ 開戰！守住 <b>' + res.filter((x) => x.result === 'win').length + '</b> 人・失守 <b>' + res.filter((x) => x.result === 'lose').length + '</b> 人</div>'; }
    return gate + '<h4>🧑‍🏫 回合控制 <span class="steps">' + steps + '</span></h4>' + status +
      '<div class="grid3"><div class="field"><label>這一回合的關卡</label><select id="rLevel">' + lvOpts + '</select></div><div class="field"><label>闖關時間（分鐘）</label><input id="rMin" type="number" value="' + (T.rMin || 10) + '" min="1" max="120"></div><div class="field"><label>佈置時間（秒）</label><input id="rBuild" type="number" value="' + (T.rBuild || 90) + '" min="10" max="1800"></div></div>' +
      '<div class="mrow">' + (ph === 'none' || ph === 'battle' ? '<button class="mbtn primary" id="rStart">▶ 開始' + (ph === 'battle' ? '下一' : '') + '回合</button>' : '') +
      (ph === 'code' ? '<button class="mbtn primary" id="rSettle">⏰ 立即截止並結算</button>' : '') +
      (ph === 'code' || ph === 'build' ? '<button class="mbtn" id="rFight">⚔ 立即開戰</button>' : '') +
      (se ? '<button class="mbtn" id="rEnd">結束回合</button>' : '') + '</div>' +
      '<p class="note">流程：學生在時間內做這一關 → 截止時<b>依每人完成的任務數</b>發金幣（全部完成＝完整獎勵）→ 佈置時間 → 全班同時打自己的下一波。</p>';
  }
  function bindRound() {
    const g = (id) => $(id);
    const setLim = (n) => { const max = LV.track(T.data.cls.track).levels.length; n = Math.max(1, Math.min(max, n)); call('tset', { maxLevel: n }).then((x) => x.ok && toast(n >= max ? '已全部開放' : '學生現在可以做到第 ' + n + ' 關')); };
    g('gLim') && (g('gLim').onchange = () => setLim(+g('gLim').value));
    g('gPrev') && (g('gPrev').onclick = () => setLim(+g('gLim').value - 1));
    g('gNext') && (g('gNext').onclick = () => setLim(+g('gLim').value + 1));
    g('gAll') && (g('gAll').onclick = () => setLim(99));
    const params = () => { T.rMin = +g('rMin').value || 10; T.rBuild = +g('rBuild').value || 90; return { level: +g('rLevel').value, minutes: T.rMin, build: T.rBuild }; };
    g('rStart') && (g('rStart').onclick = () => call('round', Object.assign({ op: 'start' }, params())).then((x) => x.ok && toast('回合開始！學生畫面會切到第 ' + params().level + ' 關')));
    g('rSettle') && (g('rSettle').onclick = () => UI.confirmBox('現在就截止，依學生完成的任務發金幣？', '截止結算', '取消', (ok) => ok && call('round', Object.assign({ op: 'settle' }, params()))));
    g('rFight') && (g('rFight').onclick = () => call('round', { op: 'fight' }));
    g('rEnd') && (g('rEnd').onclick = () => UI.confirmBox('結束這個回合？（已發的金幣和塔防結果都會保留）', '結束', '取消', (ok) => ok && call('round', { op: 'end' })));
  }
  // mini maps: in a teacher-mode battle every student's wave is replayed in step with the clock
  function minis() {
    const d = T.data, grid = $('tMinis'); if (!grid) return;
    const key = d.students.map((s) => s.sid).join(',');
    if (T.miniKey !== key) {
      T.miniKey = key;
      grid.innerHTML = d.students.map((s) => '<div class="mini" data-sid="' + s.sid + '"><canvas width="240" height="144"></canvas><div class="mcap"><b>' + String(s.seat).padStart(2, '0') + ' ' + esc(s.name) + '</b><span></span></div></div>').join('') || '<p class="note">還沒有學生</p>';
    }
    const se = d.sess, battle = se && se.phase === 'battle' && se.results, now = sNow();
    let fighting = 0;
    d.students.forEach((s) => {
      const box = grid.querySelector('[data-sid="' + s.sid + '"]'); if (!box) return;
      let sim = null, cap;
      const res = battle ? se.results[s.sid] : null;
      if (res) {
        let m = T.sims[s.sid];
        if (!m || m.id !== se.id) { m = T.sims[s.sid] = { id: se.id, S: TDS.create(TDD.waveSched(res.n, res.boss, res.seed), res.towers, res.hpBefore, TDD.BASE_HP, res.seed, res.map || (d.cls && d.cls.track)) }; }
        const target = Math.floor(Math.max(0, now - se.battleAt - 1500) / 1000 * TDD.TPS);
        let k = 0; while (m.S.tick < target && !m.S.done && k++ < 600) { m.S.events.length = 0; TDS.step(m.S); }
        sim = m.S; if (!sim.done) fighting++;
        cap = sim.done ? (res.result === 'win' ? '🏆 守住第 ' + res.n + ' 波' : '💥 第 ' + res.n + ' 波失守') : '⚔ 第 ' + res.n + ' 波 ' + Math.ceil(sim.base) + '❤';
      } else cap = '第 ' + s.td.wave + '/' + TDD.WAVES + ' 波・' + s.td.hp + '❤';
      TDR.drawMini(box.querySelector('canvas'), s.td.towers, sim, (res && res.map) || (d.cls && d.cls.track));
      const sp = box.querySelector('.mcap span'); if (sp.textContent !== cap) sp.textContent = cap;
      box.classList.toggle('off', !s.on);
    });
    setH($('tGridInfo'), battle ? (fighting ? '戰鬥中…' : '這一回合打完了') : '每位學生自己的地圖');
  }
  function update() {
    const d = T.data; if (!d || !d.cls) return;
    if (T.tab === 'live' && $('tTracks')) {
      const c = d.cls, now = sNow(), se = d.sess;
      document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === c.mode));
      document.querySelectorAll('[data-boss]').forEach((b) => b.classList.toggle('on', b.dataset.boss === c.boss));
      setH($('tTracks'), LV.TRACKS.map((t) => '<button class="trk' + (t.id === c.track ? ' on' : '') + '" data-trk="' + t.id + '"><b>' + t.icon + ' ' + esc(t.name) + '</b><small>' + esc(t.desc) + '</small></button>').join(''));
      document.querySelectorAll('[data-trk]').forEach((b) => b.onclick = () => b.dataset.trk !== c.track && call('tset', { track: b.dataset.trk }).then((x) => x.ok && toast('闖關類型換成「' + LV.track(b.dataset.trk).name + '」')));
      const r = $('tRound'), html = roundHtml();
      const ae = document.activeElement;
      if (r && !(ae && r.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'SELECT')) && r._h !== html) { r.innerHTML = html; r._h = html; bindRound(); }
      const tm = c.mode === 'teacher' && se, lid = tm ? c.track + '-' + se.level : '';
      setH($('tColTask'), tm ? '第 ' + se.level + ' 關任務' : '闖關進度');
      setH($('tCount'), '（' + d.students.length + ' 人，' + d.students.filter((s) => s.on).length + ' 人在線）');
      const tr = LV.track(c.track);
      setH($('tStudents'), d.students.map((s) => {
        let prog;
        if (tm) {
          const p = s.prog[lid], tk = s.tasks[lid] || { best: 0, total: tr.levels[se.level - 1].checks.length }, pay = se.pay && se.pay[s.sid];
          const full = p && p.n && p.last >= se.start, done = full ? tk.total : tk.best;
          prog = '<span class="pbar">' + Array.from({ length: tk.total }, (_, i) => '<i class="' + (i < done ? 'on' : '') + '"></i>').join('') + '</span> ' + done + '/' + tk.total + (full ? ' ✔' : '') + (pay ? ' <span class="pill ok">+' + pay.amt + '</span>' : '');
        } else {
          const done = tr.levels.map((l) => !!(s.prog[l.id] && s.prog[l.id].n));
          prog = '<span class="pbar">' + done.map((x) => '<i class="' + (x ? 'on' : '') + '"></i>').join('') + '</span> ' + done.filter(Boolean).length + '/' + done.length;
        }
        return '<tr>' + seatCell(s.seat) + '<td><span class="dot' + (s.on ? ' on' : '') + '"></span>' + esc(s.name) + '</td><td>' + prog + '</td><td class="n">' + fmt(s.coins) + '</td><td>' + s.td.wave + '/' + TDD.WAVES + '・' + s.td.hp + '❤・🏯' + s.td.towers.length + (s.td.hp < TDD.BASE_HP ? ' <button class="tiny" data-heal="' + s.sid + '" data-nm="' + esc(s.name) + '" title="幫他補滿血量">❤+</button>' : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="5" class="note">還沒有學生帳號，請到「帳號」匯入名冊。</td></tr>');
      if (performance.now() - (T.lastMini || 0) > 100) { T.lastMini = performance.now(); minis(); }
    }
  }
  // ---- 帳號 ----
  function renderRoster(body) {
    const d = T.data;
    const taken = new Set(d.students.map((x) => x.seat)); let nextSeat = 1; while (taken.has(nextSeat) && nextSeat < 60) nextSeat++;
    body.innerHTML = '<div class="tGrid"><div>' +
      '<div class="card addOne"><h4>➕ 新增一位學生</h4>' +
      '<div class="grid3"><div class="field"><label>座號</label><input id="aoSeat" type="number" min="1" max="60" value="' + nextSeat + '"></div><div class="field"><label>姓名</label><input id="aoName" maxlength="12" placeholder="例如：王小明"></div><div class="field"><label>密碼（可空白）</label><input id="aoPw" maxlength="12" placeholder="空白＝自動 4 碼"></div></div>' +
      '<div class="mrow"><button class="mbtn primary" id="aoGo">➕ 新增學生</button></div><p class="note" style="margin:6px 0 0">轉學生或漏掉的同學用這裡加；座號會自動帶入下一個空號。加好後可以單獨印這位同學的帳號卡。</p></div>' +
      '<div class="card"><h4>📥 匯入名冊</h4><p class="note" style="margin-top:0">每行一位：<b>座號,姓名</b>（可加第三欄密碼）。也可以只貼姓名，一行一個，座號會從 1 號依序編。可直接從 Excel 複製兩欄貼上。</p>' +
      '<textarea id="rsTxt" rows="9" placeholder="1,王小明&#10;2,李小華&#10;3,陳大同"></textarea>' +
      '<div class="grid2"><div class="field"><label>密碼</label><select id="rsPw"><option value="keep">用名冊上的密碼（空白自動產生 4 碼）</option><option value="4">自動產生 4 碼數字</option><option value="6">自動產生 6 碼英數</option></select></div><div class="field"><label>&nbsp;</label><label class="chk"><input type="checkbox" id="rsReset"> 已有的學生也重設密碼</label></div></div>' +
      '<div class="mrow"><button class="mbtn" id="rsFile">開啟 CSV 檔…</button><button class="mbtn primary" id="rsGo">匯入</button></div><input type="file" id="rsIn" accept=".csv,.txt" hidden></div>' +
      '</div><div>' +
      '<div class="card"><h4>🪪 帳號 <span class="note h4note"><i class="clsDot" style="background:' + classColor(d.cls.cid) + '"></i>班級 <b>' + esc(d.cls.name) + '</b>・代碼 <b>' + esc(d.cls.cid) + '</b></span></h4>' +
      '<div class="cardLegend"><span><i style="background:' + classColor(d.cls.cid) + '"></i>班級顏色</span>' + SEAT_GROUPS.map((x) => '<span><i style="background:' + x[0] + '"></i>' + x[1] + ' 號</span>').join('') + '</div>' +
      '<div class="mrow" style="margin:0 0 8px"><button class="mbtn primary" id="rsCards">🖨 A4 帳號卡</button><button class="mbtn" id="rsCsv">⬇ 帳號清單 CSV</button><button class="mbtn" id="rsShow">' + (T.showPw ? '隱藏密碼' : '顯示密碼') + '</button><button class="mbtn" id="rsResetAll">全班重設密碼</button></div>' +
      '<table class="stbl"><thead><tr><th>座號</th><th>姓名</th><th>密碼</th><th></th></tr></thead><tbody>' +
      d.students.map((s) => '<tr>' + seatCell(s.seat) + '<td>' + esc(s.name) + '</td><td style="font-family:Consolas,monospace">' + (T.showPw ? esc(s.pw) : '••••') + '</td><td><button class="tiny" data-rp="' + s.sid + '">重設密碼</button> <button class="tiny" data-rm="' + s.sid + '" title="刪除">✕</button></td></tr>').join('') +
      '</tbody></table>' + (d.students.length ? '' : '<p class="note">還沒有學生。</p>') + '</div></div></div>';
    // add one student (fails safe: an existing seat is only replaced after the teacher confirms)
    $('aoGo').onclick = async () => {
      const seat = parseInt($('aoSeat').value, 10), name = $('aoName').value.trim(), pw = $('aoPw').value.trim();
      if (!seat || seat < 1 || seat > 60) { toast('座號請填 1–60'); return; }
      if (!name) { toast('請填姓名'); $('aoName').focus(); return; }
      if (pw && !/^[0-9A-Za-z]{3,12}$/.test(pw)) { toast('密碼請用 3–12 個英文字母或數字'); return; }
      const go = async () => {
        const r = await call('troster', { rows: [{ seat, name, pw }], pwMode: 'keep' });
        if (!r.ok) return;
        const s2 = (r.students || T.data.students).find((x) => x.seat === seat);
        T.showPw = true; render();
        if (s2) UI.confirmBox('已新增 <b>' + String(seat).padStart(2, '0') + ' 號 ' + esc(s2.name) + '</b><br>密碼：<b style="font:800 22px Consolas,monospace">' + esc(s2.pw) + '</b>', '🖨 印這位同學的帳號卡', '完成', (ok) => ok && cards([s2.sid]));
      };
      const old = d.students.find((x) => x.seat === seat);
      if (old) UI.confirmBox(String(seat).padStart(2, '0') + ' 號已經是「' + esc(old.name) + '」。要把姓名改成「' + esc(name) + '」嗎？<br><small>他的金幣、進度和塔防都會保留' + (pw ? '，密碼會改成新的' : '，密碼不變') + '。</small>', '改成新姓名', '取消', (ok) => ok && go());
      else go();
    };
    $('aoName').onkeydown = (e) => { if (e.key === 'Enter') $('aoGo').click(); };
    $('rsFile').onclick = () => $('rsIn').click();
    $('rsIn').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) $('rsTxt').value = (await f.text()).replace(/^﻿/, ''); };
    $('rsGo').onclick = async () => {
      const lines = $('rsTxt').value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      let auto = 1;
      const rows = lines.map((ln) => {
        const p = ln.split(/[,\t，]/).map((x) => x.trim());
        if (p.length >= 2 && /^\d+$/.test(p[0])) return { seat: +p[0], name: p[1], pw: p[2] || '' };
        if (/^(座號|seat)/i.test(p[0])) return null;
        return { seat: auto++, name: p[0], pw: '' };
      }).filter((r) => r && r.name);
      if (!rows.length) { toast('沒有可以匯入的資料'); return; }
      const r = await call('troster', { rows, pwMode: $('rsPw').value, resetPw: $('rsReset').checked });
      if (r.ok) { toast('已匯入 ' + r.imported + ' 位學生'); T.showPw = true; render(); }
    };
    $('rsShow').onclick = () => { T.showPw = !T.showPw; render(); };
    $('rsCsv').onclick = () => download('帳號_' + d.cls.cid + '.csv', csv([['班級代碼', '班級', '座號', '姓名', '密碼']].concat(d.students.map((s) => [d.cls.cid, d.cls.name, s.seat, s.name, s.pw]))));
    $('rsCards').onclick = () => cards();
    $('rsResetAll').onclick = () => UI.confirmBox('全班重新產生 4 碼密碼？舊的帳號卡就不能用了。', '重設', '取消', (ok) => ok && call('tresetpw', { sid: '*', pwMode: '4' }).then((x) => { if (x.ok) { T.showPw = true; render(); toast('已重設，記得重新列印帳號卡'); } }));
    body.querySelectorAll('[data-rp]').forEach((b) => b.onclick = () => call('tresetpw', { sid: b.dataset.rp }).then((x) => { if (x.ok) { T.showPw = true; render(); } }));
    body.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => UI.confirmBox('刪除這位學生？他的金幣、進度和塔防都會刪除。', '刪除', '取消', (ok) => ok && call('tremove', { sid: b.dataset.rm }).then(render)));
  }
  // A4 account cards: 2480×3508 PNG pages (300 dpi), 3 × 8 cards with dashed cut lines
  function cards(only) {
    const d = T.data, list = only ? d.students.filter((x) => only.indexOf(x.sid) >= 0) : d.students;
    if (!list.length) { toast('還沒有學生'); return; }
    const W = 2480, H = 3508, M = 90, COLS = 3, ROWS = 8, cw = (W - M * 2) / COLS, ch = (H - M * 2) / ROWS, per = COLS * ROWS;
    const pages = [];
    for (let p = 0; p * per < list.length; p++) {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      const cc = classColor(d.cls.cid);
      const url = /^https?:/.test(location.protocol) ? location.href.split('#')[0].replace(/teacher\.html$/, 'index.html') : '';
      const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
      const fit = (txt, max, size, weight, fam) => { let f = size; do { g.font = weight + ' ' + f + 'px ' + fam; f -= 2; } while (g.measureText(txt).width > max && f > 20); };
      const FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
      list.slice(p * per, p * per + per).forEach((s, i) => {
        const x = M + (i % COLS) * cw + 18, y = M + Math.floor(i / COLS) * ch + 18, w = cw - 36, h = ch - 36, sg = seatGroup(s.seat);
        // card body: class colour frame and header
        g.save(); rr(x, y, w, h, 26); g.clip();
        g.fillStyle = '#ffffff'; g.fillRect(x, y, w, h);
        g.fillStyle = cc; g.globalAlpha = 0.07; g.fillRect(x, y, w, h); g.globalAlpha = 1;
        const grd = g.createLinearGradient(x, y, x + w, y); grd.addColorStop(0, cc); grd.addColorStop(1, shadeHex(cc, -0.25));
        g.fillStyle = grd; g.fillRect(x, y, w, 78);
        // seat-group stripe along the left edge and the bottom
        g.fillStyle = sg.color; g.fillRect(x, y + 78, 16, h - 78); g.fillRect(x, y + h - 40, w, 40);
        g.restore();
        g.lineWidth = 6; g.strokeStyle = cc; rr(x, y, w, h, 26); g.stroke();
        g.textBaseline = 'middle'; g.fillStyle = '#fff';
        g.font = '800 34px ' + FONT; g.fillText('Arcade 積木學院', x + 30, y + 40);
        fit(d.cls.name, 300, 34, '800', FONT); const cn = d.cls.name, cnw = g.measureText(cn).width;
        g.fillStyle = 'rgba(255,255,255,.22)'; rr(x + w - cnw - 56, y + 16, cnw + 32, 48, 24); g.fill();
        g.fillStyle = '#fff'; g.fillText(cn, x + w - cnw - 40, y + 41);
        // seat badge (colour = seat group)
        const bx = x + 130, by = y + 78 + (h - 78 - 40) / 2;
        g.fillStyle = sg.color; g.beginPath(); g.arc(bx, by, 86, 0, Math.PI * 2); g.fill();
        g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke();
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 92px ' + FONT; g.fillText(String(s.seat).padStart(2, '0'), bx, by - 6);
        g.font = '800 28px ' + FONT; g.fillText('號', bx, by + 56); g.textAlign = 'left';
        // name, class, password
        const tx = x + 248, tw = w - 248 - 28;
        g.fillStyle = '#1f1a33'; fit(s.name, tw, 60, '900', FONT); g.fillText(s.name, tx, y + 128);
        g.fillStyle = '#6b6680'; g.font = '600 28px ' + FONT; g.fillText('班級代碼 ' + d.cls.cid + '　座號 ' + String(s.seat).padStart(2, '0'), tx, y + 178);
        g.fillStyle = '#ffffff'; rr(tx, y + 204, tw, 104, 18); g.fill();
        g.setLineDash([10, 8]); g.lineWidth = 4; g.strokeStyle = cc; rr(tx, y + 204, tw, 104, 18); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#6b6680'; g.font = '700 26px ' + FONT; g.fillText('密碼', tx + 20, y + 256);
        g.fillStyle = '#111'; fit(s.pw, tw - 120, 66, '900', 'Consolas,"Courier New",monospace'); g.fillText(s.pw, tx + 96, y + 258);
        // bottom bar: seat group + sign-in address
        g.fillStyle = '#fff'; g.font = '800 24px ' + FONT; g.fillText('🎒 ' + sg.label, x + 28, y + h - 20);
        if (url) { g.textAlign = 'right'; fit(url, w - 220, 22, '600', FONT); g.fillText(url, x + w - 24, y + h - 20); g.textAlign = 'left'; }
      });
      g.setLineDash([22, 16]); g.strokeStyle = '#999'; g.lineWidth = 3;
      for (let k = 0; k <= COLS; k++) { g.beginPath(); g.moveTo(M + k * cw, M - 40); g.lineTo(M + k * cw, H - M + 40); g.stroke(); }
      for (let k = 0; k <= ROWS; k++) { g.beginPath(); g.moveTo(M - 40, M + k * ch); g.lineTo(W - M + 40, M + k * ch); g.stroke(); }
      pages.push(c);
    }
    UI.modal(UI.titled('🖨 A4 帳號卡（' + list.length + ' 張，' + pages.length + ' 頁）', '<p class="note" style="margin-top:0">每頁 3 × 8 張，沿虛線剪開。下載 PNG 後用 A4、「符合頁面大小」列印。<br>外框與標題顏色＝班級顏色（' + '<b style="color:' + classColor(d.cls.cid) + '">■ ' + esc(d.cls.name) + '</b>）；座號圓章與左側、底部色條＝每十號一種顏色：' + SEAT_GROUPS.map((x) => '<b style="color:' + x[0] + '">■ ' + x[1] + '</b>').join('　') + '。</p><div class="cardPrev">' + pages.map((c, i) => '<figure><img src="' + c.toDataURL('image/png') + '" alt=""><figcaption><button class="mbtn" data-pg="' + i + '">⬇ 第 ' + (i + 1) + ' 頁</button></figcaption></figure>').join('') + '</div>'), { wide: true });
    document.querySelectorAll('[data-pg]').forEach((b) => b.onclick = () => { const c = pages[+b.dataset.pg]; const a = el('a', { href: c.toDataURL('image/png'), download: '帳號卡_' + d.cls.cid + '_' + (+b.dataset.pg + 1) + '.png' }); document.body.appendChild(a); a.click(); a.remove(); });
  }
  // ---- 成績 ----
  function renderGrades(body) {
    const d = T.data, tr = LV.track(d.cls.track);
    const cell = (s, l) => {
      const p = s.prog[l.id], tk = s.tasks[l.id];
      if (p && p.n) return '<span class="stars">' + '★'.repeat(p.stars || 1) + '</span>';
      if (tk && tk.best) return '<span class="note">' + tk.best + '/' + tk.total + '</span>';
      return '<span class="note">–</span>';
    };
    const logs = (T.grades || []).slice(-200).reverse();
    body.innerHTML = '<div class="card"><h4>📊 成績（' + tr.icon + ' ' + esc(tr.name) + '） <span style="margin-left:auto;display:flex;gap:6px"><button class="mbtn" id="gCsv">⬇ 成績 CSV</button><button class="mbtn" id="gLog">⬇ 紀錄 CSV</button><button class="mbtn" id="gRef">重新整理</button></span></h4>' +
      '<p class="note" style="margin-top:0">★ = 過關星等（3 星：沒用提示；2 星：看了提示；1 星：用了解答）；x/y = 還沒過關，完成的任務數。</p>' +
      '<div style="overflow:auto"><table class="stbl grades"><thead><tr><th>座號</th><th>姓名</th>' + tr.levels.map((l) => '<th title="' + esc(l.title) + '">' + l.idx + '</th>').join('') + '<th>過關</th><th>塔防</th><th class="n">累計賺</th><th class="n">金幣</th></tr></thead><tbody>' +
      d.students.map((s) => '<tr>' + seatCell(s.seat) + '<td>' + esc(s.name) + '</td>' + tr.levels.map((l) => '<td>' + cell(s, l) + '</td>').join('') + '<td>' + s.cleared + '/' + tr.levels.length + '</td><td>' + s.td.wave + '/' + TDD.WAVES + '</td><td class="n">' + fmt(s.earned) + '</td><td class="n">' + fmt(s.coins) + '</td></tr>').join('') +
      '</tbody></table></div></div>' +
      '<div class="card" style="margin-top:12px"><h4>🕒 最近紀錄</h4><table class="stbl"><thead><tr><th>時間</th><th>座號</th><th>姓名</th><th>事件</th><th>內容</th></tr></thead><tbody>' +
      (logs.length ? logs.map((l) => '<tr><td>' + new Date(l.t).toLocaleString('zh-TW', { hour12: false }) + '</td><td>' + (l.seat || '') + '</td><td>' + esc(l.name || '') + '</td><td>' + esc(l.ev) + '</td><td>' + esc(logText(l)) + '</td></tr>').join('') : '<tr><td colspan="5" class="note">' + (T.grades ? '還沒有紀錄' : '載入中…') + '</td></tr>') + '</tbody></table></div>';
    $('gRef').onclick = () => call('tgrades').then(render);
    $('gCsv').onclick = () => download('成績_' + d.cls.cid + '_' + tr.id + '.csv', csv([['座號', '姓名'].concat(tr.levels.map((l) => '第' + l.idx + '關 ' + l.title), ['過關數', '塔防波數', '基地血量', '累計賺金幣', '目前金幣'])].concat(d.students.map((s) => [s.seat, s.name].concat(tr.levels.map((l) => { const p = s.prog[l.id], tk = s.tasks[l.id]; return p && p.n ? p.stars + '星' : tk && tk.best ? tk.best + '/' + tk.total : ''; }), [s.cleared, s.td.wave, s.td.hp, s.earned, s.coins])))));
    $('gLog').onclick = () => download('紀錄_' + d.cls.cid + '.csv', csv([['時間', '座號', '姓名', '事件', '內容', '金幣']].concat((T.grades || []).map((l) => [new Date(l.t).toLocaleString('zh-TW', { hour12: false }), l.seat || '', l.name || '', l.ev, logText(l), l.coins || '']))));
  }
  function logText(l) {
    const lv = (id) => { const L = LV.byId(id); return L ? L.track.short + '第' + L.idx + '關' : id; };
    if (l.ev === '過關') return lv(l.level) + (l.stars ? ' ' + l.stars + '星' : '') + (l.coins ? ' +' + l.coins : '');
    if (l.ev === '截止結算') return lv(l.level) + ' 完成 ' + l.done + '/' + l.total + ' 項 +' + l.coins;
    if (l.ev === '塔防') return '第 ' + l.wave + ' 波 ' + l.result + (l.coins ? ' +' + l.coins : '');
    if (l.ev === '開始回合') return lv(l.level) + ' ' + l.minutes + ' 分鐘';
    return '';
  }
  // ---- 🎨 作品審核 ----
  // what a student game contains: every text and picture, plus the program as JavaScript
  function gamePreview(code) {
    const imgs = new Set(), texts = new Set();
    const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { o.forEach(walk); return; } if (o.fields) { if (typeof o.fields.IMG === 'string') imgs.add(o.fields.IMG); if (typeof o.fields.TEXT === 'string' && o.fields.TEXT.trim()) texts.add(o.fields.TEXT); } Object.values(o).forEach(walk); };
    let js = '', json = null;
    try { json = JSON.parse(code); walk(json); const w = new Blockly.Workspace(); Blockly.serialization.workspaces.load(json, w); js = GEN.build(w, true); w.dispose(); } catch (e) { js = '// 無法讀取：' + e.message; }
    return '<div class="gPrev">' + [...imgs].slice(0, 30).map((im) => '<img src="' + IMG.dataURL(im, 40) + '" alt="">').join('') + '</div>' +
      '<div class="gPrev">' + ([...texts].map((t) => '<span>' + esc(t) + '</span>').join('') || '<small class="note">（沒有文字）</small>') + '</div>' +
      '<details><summary>看程式（JavaScript）</summary><pre id="gJs">' + esc(js) + '</pre></details>';
  }
  function renderGames(body) {
    const list = T.games;
    if (!list) { body.innerHTML = '<div class="card"><p class="note">載入中…</p></div>'; return; }
    const st = (g) => (g.status === 'approved' ? '<span class="pill ok">已公開</span>' : g.status === 'pending' ? '<span class="pill">待審核</span>' : '<span class="pill bad">已退回</span>');
    body.innerHTML = '<div class="card"><h4>🎨 學生自製遊戲</h4><p class="note" style="margin-top:0">學生把一條路線 40 關全部過關後，可以用學過的積木做自己的遊戲並發佈。你通過後，全破的同學就能在「遊戲廣場」玩。請檢查遊戲裡的文字和圖片是否適當。</p>' +
      (list.length ? list.map((g) => '<div class="card" style="margin-top:10px;background:#faf9ff"><h4>' + st(g) + '<span style="margin-left:8px">「' + esc(g.title) + '」<small class="role">' + g.seat + ' 號 ' + esc(g.name) + '・' + LV.track(g.track).icon + ' ' + esc(LV.track(g.track).name) + '・▶ ' + g.plays + '・❤ ' + g.likes + '</small></span></h4>' +
        (g.desc ? '<p style="margin:4px 0">' + esc(g.desc) + '</p>' : '') + gamePreview(g.code) +
        '<div class="mrow" style="margin-top:8px">' + (g.status !== 'approved' ? '<button class="mbtn primary" data-ok="' + g.gid + '">✔ 通過，公開到遊戲廣場</button>' : '') + (g.status !== 'rejected' ? '<button class="mbtn" data-no="' + g.gid + '">↩ 退回</button>' : '') + '<button class="mbtn" data-del="' + g.gid + '" style="color:#c00">刪除</button></div></div>').join('') : '<p class="note">還沒有學生發佈遊戲。</p>') + '</div>';
    const after = (r) => { if (r.ok) { T.games = r.games; render(); } };
    body.querySelectorAll('[data-ok]').forEach((b) => b.onclick = () => call('treview', { gid: b.dataset.ok, ok: true }).then(after));
    body.querySelectorAll('[data-no]').forEach((b) => b.onclick = async () => { const reason = await new Promise((res) => UI.prompt('退回的原因（學生會看到）：', '', res)); if (reason === null) return; call('treview', { gid: b.dataset.no, ok: false, reason }).then(after); });
    body.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => UI.confirmBox('刪除這個遊戲？學生的作品會消失。', '刪除', '取消', (ok) => ok && call('treview', { gid: b.dataset.del, op: 'delete' }).then(after)));
  }
  // ---- 設定 ----
  function renderSet(body) {
    const d = T.data;
    body.innerHTML = '<div class="tGrid"><div>' +
      '<div class="card"><h4>🏫 班級</h4><div class="grid2"><div class="field"><label>班級名稱</label><input id="sName" value="' + esc(d.cls.name) + '"></div><div class="field"><label>&nbsp;</label><button class="mbtn" id="sSave">儲存</button></div></div>' +
      '<div class="mrow"><input id="sAmt" type="number" value="100" style="width:90px;padding:6px;border:2px solid #d7d3e6;border-radius:8px"><button class="mbtn" id="sGrant">全班加金幣</button><button class="mbtn" id="sHeal">全班補滿血</button><button class="mbtn" id="sTd">全班塔防重來</button></div>' +
      '<div class="mrow"><button class="mbtn" id="sDel" style="color:#c00">刪除這個班級</button></div></div>' +
      '</div><div>' +
      importHtml() +
      '<div class="card"><h4>🔑 教師帳號</h4><p class="note" style="margin-top:0">預設是 admin / 8888，上線前請一定要修改。</p><div class="field"><label>目前的密碼</label><input id="sOld" type="password"></div><div class="grid2"><div class="field"><label>新帳號</label><input id="sUser" value="' + esc(NET.cfg.user) + '"></div><div class="field"><label>新密碼</label><input id="sPass" type="password"></div></div><button class="mbtn primary" id="sPw">修改</button><p class="note">登入保護：要輸入圖片驗證碼；連續錯 5 次會鎖定教師登入 10 分鐘；登入憑證 12 小時後失效。</p></div>' +
      '</div></div>';
    bindImport();
    $('sSave').onclick = () => call('tset', { name: $('sName').value.trim() }).then((x) => x.ok && (toast('已儲存'), render()));
    $('sGrant').onclick = () => { const n = +$('sAmt').value || 0; UI.confirmBox('全班每人加 ' + n + ' 金幣？', '確定', '取消', (ok) => ok && call('grant', { sid: '*', amount: n }).then((x) => x.ok && toast('已發放'))); };
    $('sHeal').onclick = () => UI.confirmBox('把全班每個人的城堡血量都補滿到 ' + TDD.BASE_HP + '❤？（波數、塔、金幣不變）', '補滿', '取消', (ok) => ok && call('theal', { sid: '*' }).then((x) => x.ok && toast('已補滿 ' + (x.healed || 0) + ' 人')));
    $('sTd').onclick = () => UI.confirmBox('全班的塔防都從第 1 波重新開始？（塔會清空，不退金幣）', '重來', '取消', (ok) => ok && call('tresettd', { sid: '*' }).then((x) => x.ok && toast('已重設')));
    $('sDel').onclick = () => UI.confirmBox('刪除班級「' + esc(d.cls.name) + '」和全部學生資料？無法復原。', '刪除', '取消', (ok) => ok && call('tclass', { op: 'delete', cid: d.cls.cid }).then(() => { NET.cfg.tcid = ''; NET.saveCfg(); call('tsync').then(render); }));
    $('sPw').onclick = async () => {
      const r = await call('tpass', { oldPass: $('sOld').value, newUser: $('sUser').value.trim(), newPass: $('sPass').value });
      if (r.ok) { NET.cfg.user = $('sUser').value.trim(); NET.saveCfg(); toast('已修改教師帳號密碼'); }
    };
  }
  // ---- moving from the Apps Script version (Google Sheets) to Firebase ----
  function importHtml() {
    return '<div class="card" style="margin-top:12px"><h4>📦 從舊伺服器搬資料</h4><p class="note" style="margin-top:0">從 Google 試算表版（Apps Script）搬到 Firebase 時使用：在舊的 Apps Script 編輯器執行 <b>exportJson</b>，把雲端硬碟裡的 <b>arcade-export.json</b> 下載後選在這裡。<b>這個伺服器現有的班級、學生和作品會被取代</b>（教師帳密不變）。</p>' +
      '<div class="mrow"><input type="file" id="sImpFile" accept=".json,application/json" style="flex:1"><button class="mbtn" id="sImp">匯入</button></div></div>';
  }
  function bindImport() {
    const b = $('sImp'); if (!b) return;
    b.onclick = () => {
      const f = $('sImpFile').files[0]; if (!f) { toast('先選擇 arcade-export.json'); return; }
      f.text().then((txt) => {
        let data; try { data = JSON.parse(txt); } catch (e) { toast('這不是正確的 JSON 檔'); return; }
        if (!data || !Array.isArray(data.classes) || !Array.isArray(data.students)) { toast('檔案格式不對：請用 exportJson 匯出的檔案'); return; }
        UI.confirmBox('匯入 ' + data.classes.length + ' 個班級、' + data.students.length + ' 位學生、' + (data.games || []).length + ' 個作品？<br><small>這個伺服器現有的班級、學生和作品會被取代。</small>', '匯入', '取消', (ok) => ok && call('timport', { data }).then((x) => {
          if (x.ok) { toast('已匯入 ' + x.imported.classes + ' 個班級、' + x.imported.students + ' 位學生'); NET.cfg.tcid = ''; NET.saveCfg(); call('tsync').then(render); }
          else if (x.error === 'unknown action') toast('這個伺服器不是 Firebase 版，不能匯入');
        }));
      });
    };
  }
  function frame() {
    const d = T.data; if (!d) return;
    if (T.tab === 'games' || T.tab === 'test' || document.body.classList.contains('testing')) return;
    const gap = d.sess && (d.sess.phase === 'code' || d.sess.phase === 'build') ? 2500 : 4000;
    if (Date.now() - T.lastPoll > gap) { T.lastPoll = Date.now(); call(T.tab === 'grades' && !T.grades ? 'tgrades' : 'tsync'); }
    if (T.tab === 'live') update();
  }
  return { enter, frame, call, T };
})();
