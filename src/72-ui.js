// Editor shell: Blockly workspace, mission card, level map, shop, popups, simulator controls and input.
const UI = (() => {
  let ws, level = null, loading = false, lastCode = null, compileT = 0, wonRun = false, sessionWon = new Set(), checkSig = '', jsMode = false;
  const coinIco = '<i class="coinIco"></i>';

  // ---------------- modal / prompt ----------------
  let onClose = null;
  function modal(html, o) {
    o = o || {};
    const m = $('modal'), b = $('mbox');
    b.innerHTML = html; b.style.maxWidth = o.wide ? '920px' : (o.width || '560px');
    m.classList.remove('hidden'); onClose = o.onClose || null;
    return b;
  }
  function closeModal() { $('modal').classList.add('hidden'); $('mbox').innerHTML = ''; const f = onClose; onClose = null; if (f) f(); }
  $('modal').addEventListener('pointerdown', (e) => { if (e.target.id === 'modal') closeModal(); });
  const titled = (title, body) => '<div class="mtitle"><h3>' + title + '</h3><button class="x" data-close>✕</button></div><div class="mcontent">' + body + '</div>';
  document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });
  function prompt(msg, def, cb) {
    modal('<form class="pform" id="pf"><label>' + esc(msg) + '</label><input id="pin" autocomplete="off" value="' + esc(def || '') + '"><div class="mrow"><button type="button" class="mbtn" data-close>取消</button><button class="mbtn primary">確定</button></div></form>', { onClose: () => cb(null) });
    const i = $('pin'); setTimeout(() => { i.focus(); i.select(); }, 30);
    $('pf').onsubmit = (e) => { e.preventDefault(); const v = i.value; onClose = null; closeModal(); cb(v); };
  }
  function confirmBox(msg, yes, no, cb) {
    modal('<div class="pform"><label style="font-weight:600;line-height:1.6">' + msg + '</label><div class="mrow"><button class="mbtn" id="cNo">' + (no || '取消') + '</button><button class="mbtn primary" id="cYes">' + (yes || '確定') + '</button></div></div>', { onClose: () => cb(false) });
    $('cNo').onclick = () => closeModal();
    $('cYes').onclick = () => { onClose = null; closeModal(); cb(true); };
  }

  // ---------------- coins ----------------
  let shown = 0, coinRAF = 0;
  function renderCoins() {
    const target = ACCT.coins();
    cancelAnimationFrame(coinRAF);
    const from = shown, t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / 600); shown = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)));
      $('coinNum').textContent = fmt(shown); if (k < 1) coinRAF = requestAnimationFrame(tick);
    };
    coinRAF = requestAnimationFrame(tick);
    const box = $('coinBox'); box.classList.add('bump'); setTimeout(() => box.classList.remove('bump'), 160);
  }
  BUS.on('coins', () => renderCoins());
  function flyCoins(fromEl, n) {
    if (!fromEl) return;
    const a = fromEl.getBoundingClientRect(), b = $('coinBox').getBoundingClientRect();
    const layer = $('flyCoins');
    for (let i = 0; i < Math.min(14, n); i++) {
      const c = el('i', { class: 'coinIco' }); layer.appendChild(c);
      const sx = a.left + a.width / 2 + (Math.random() - .5) * 60, sy = a.top + a.height / 2 + (Math.random() - .5) * 30, ex = b.left + 14, ey = b.top + b.height / 2;
      const mx = (sx + ex) / 2 + (Math.random() - .5) * 200, my = Math.min(sy, ey) - 80 - Math.random() * 80;
      const anim = c.animate([{ transform: `translate(${sx}px,${sy}px) scale(.6)`, opacity: 0 }, { transform: `translate(${mx}px,${my}px) scale(1.2)`, opacity: 1, offset: .45 }, { transform: `translate(${ex}px,${ey}px) scale(.7)`, opacity: 1 }], { duration: 750 + i * 45, easing: 'cubic-bezier(.4,.0,.3,1)', delay: i * 35, fill: 'both' });
      c.style.left = c.style.top = '0px';
      anim.onfinish = () => { c.remove(); AU.sfx('coin'); };
    }
  }

  // ---------------- skins & themes ----------------
  function applyLook() {}

  // ---------------- workspace ----------------
  function initWorkspace() {
    Blockly.dialog.setPrompt((m, d, cb) => prompt(m, d, cb));
    Blockly.dialog.setAlert((m, cb) => { toast(m); cb && cb(); });
    Blockly.dialog.setConfirm((m, cb) => confirmBox(esc(m), '確定', '取消', cb));
    ws = Blockly.inject('blocklyDiv', {
      toolbox: LV.toolbox(LV.TRACKS[0].levels[0]), theme: LOOK.theme, renderer: 'makecode', media: '', sounds: false, trashcan: false,
      zoom: { controls: false, wheel: true, startScale: window.innerWidth < 600 ? 0.65 : window.innerWidth < 1000 ? 0.75 : 0.9, maxScale: 2, minScale: 0.4, scaleSpeed: 1.15 },
      grid: { spacing: 25, length: 3, colour: 'rgba(0,0,0,.10)', snap: false }, move: { scrollbars: true, drag: true, wheel: false },
    });
    allowAnyDragAngle();
    ws.addChangeListener(Blockly.Events.disableOrphans);
    ws.addChangeListener((e) => { if (loading || e.isUiEvent) return; scheduleCompile(); });
    BUS.on('block-expanded', () => scheduleCompile());
    $('wsUndo').onclick = () => ws.undo(false);
    $('wsRedo').onclick = () => ws.undo(true);
    $('wsZoomIn').onclick = () => ws.zoomCenter(1);
    $('wsZoomOut').onclick = () => ws.zoomCenter(-1);
    window.addEventListener('resize', () => Blockly.svgResize(ws));
    applyLook();
  }
  // Lay event blocks out in two columns without overlaps (like MakeCode's "Format code").
  function tidy() {
    const tops = ws.getTopBlocks(true), y = [20, 20], col = [];
    tops.forEach((b, i) => { const c = i > 0 && y[1] < y[0] ? 1 : 0; col.push(c); y[c] += b.getHeightWidth().height + 30; });
    const x2 = 20 + Math.max(0, ...tops.filter((b, i) => !col[i]).map((b) => b.getHeightWidth().width)) + 50;
    y[0] = y[1] = 20;
    tops.forEach((b, i) => {
      const c = col[i], xy = b.getRelativeToSurfaceXY();
      b.moveBy((c ? x2 : 20) - xy.x, y[c] - xy.y);
      y[c] += b.getHeightWidth().height + 30;
    });
  }
  // Blockly only pulls a block out of the flyout when the drag points sideways (within 70°);
  // dragging downward scrolls the flyout instead, which feels like "the block won't move".
  // MakeCode lets you drag a block out in any direction, so we do too (the flyout still scrolls
  // with the wheel, the scrollbar, or by dragging its empty background).
  function allowAnyDragAngle() { const f = ws && ws.getFlyout && ws.getFlyout(); if (f) f.dragAngleRange_ = 180; }
  function scheduleCompile() { clearTimeout(compileT); compileT = setTimeout(() => compile(false), 450); }
  function compile(force) {
    if (!level) return;
    const state = Blockly.serialization.workspaces.save(ws);
    if (level.special !== 'game') ACCT.setCode(level.id, state);
    LV.evalStatic(level, ws);
    let code;
    try { code = GEN.build(ws, false); } catch (e) { showError('程式轉換失敗：' + e.message); return; }
    if (jsMode) renderJs();
    if (force || code !== lastCode) { lastCode = code; restart(); }
    updateChecks();
  }
  function restart() {
    $('simOverlay').className = ''; $('simOverlay').textContent = '';
    LV.resetRun(); wonRun = false; checkSig = '';
    ENG.start(lastCode || '');
    $('simStop').classList.remove('on');
  }
  function showError(msg) { const o = $('simOverlay'); o.className = 'err'; o.innerHTML = '<div><b>⚠ 程式出錯了</b><br>' + esc(msg) + '</div>'; }
  BUS.on('sim-error', (m) => showError(m));

  function loadLevel(l, fresh) {
    if (typeof l === 'number') l = ACCT.track().levels[l];
    level = LV.prepare(l);
    LV.resetRun(true); wonRun = true; checkSig = ''; // no stale ticks from the previous level
    loading = true;
    Blockly.Events.disable();
    try {
      ws.clear();
      ws.updateToolbox(LV.toolbox(level));
      allowAnyDragAngle();
      const saved = !fresh && ACCT.getCode(level.id);
      Blockly.serialization.workspaces.load(saved || level.start(), ws);
      if (!saved) tidy();
    } catch (e) { console.error(e); ws.clear(); Blockly.serialization.workspaces.load(level.start(), ws); tidy(); }
    Blockly.Events.enable();
    ws.getAllBlocks(false).forEach((b) => { const r = b.getRootBlock(); b.setDisabledReason(!GEN.EVENTS.has(r.type), 'ORPHANED_BLOCK'); });
    loading = false;
    ws.clearUndo();
    ws.scroll(0, 0);
    $('pname').textContent = level.pname || level.track.name + '・第 ' + level.idx + ' 關：' + level.title;
    lastCode = null;
    renderMission();
    compile(true);
    if (ws.getToolbox()) ws.getToolbox().clearSelection();
  }

  // ---------------- mission card ----------------
  function checkList(l) {
    const grp = (k, title, sub) => {
      const items = l.checks.map((c, i) => [c, i]).filter(([c]) => c.k === k);
      if (!items.length) return '';
      return '<div class="ckgrp ' + k + '"><div class="ckh"><b>' + title + '</b><small>' + sub + '</small></div><ul class="checks">' + items.map(([c, i]) => '<li data-i="' + i + '"' + (c.bp ? ' class="bpi"' : '') + '><i></i><span>' + (c.html || esc(c.t)) + '</span></li>').join('') + '</ul></div>';
    };
    return '<div id="checks">' + grp('code', '🧩 程式任務', '把積木寫對，程式一執行就會自動打勾') + grp('play', '🎮 操作驗證', '在模擬器裡實際玩，證明你的程式真的有效') + '</div>';
  }
  function renderMission() {
    if (level.special) { PLAZA.card(level); return; }
    const l = level, used = ACCT.used(l.id), cleared = !!ACCT.prog(l.id);
    const hc = NET.hintCost(l.id, 'hint'), sc = NET.hintCost(l.id, 'sol'), r = ACCT.A.me ? NET.reward(ACCT.A.me, l.id) : { amt: 0, first: true };
    const next = l.track.levels[l.idx];
    $('mission').innerHTML =
      '<div class="mhead"><small>' + l.track.icon + ' ' + esc(l.track.name) + '・第 ' + l.idx + ' / ' + l.track.levels.length + ' 關' + (cleared ? '　✔ 已完成' : '') + '</small><h2>' + esc(l.title) + '</h2></div>' +
      '<div class="mbody"><p>' + l.story + '</p><p>' + l.steps + '</p>' +
      (used.hint ? '<div class="hintBox">💡 ' + l.hint + '</div>' : '') +
      checkList(l) +
      (ACCT.testing ? '<div class="reward testNote">🧪 <b>教師試玩模式</b>：所有關卡都開放，提示和解答免費，不會記錄成績。</div>' : ACCT.teacherMode() ? '<div class="reward">⏱ 老師控制模式：截止時依<b>完成的任務數</b>發金幣（全部完成最多 ' + coinIco + '<b>' + fmt(r.amt) + '</b>）</div>'
        : '<div class="reward">過關獎勵 ' + coinIco + '<b>' + fmt(r.amt) + '</b>' + (r.first ? (used.hint || used.sol ? '' : '（不看提示 ×1.5）') : '（重玩）') + '，過關後可以打一波塔防</div>') +
      '<div class="mrow">' +
      '<button class="mbtn" id="mHint"' + (used.hint ? ' disabled' : '') + '>💡 提示 ' + (used.hint ? '' : ACCT.testing ? '<span class="cost">免費</span>' : '<span class="cost">' + coinIco + hc + '</span>') + '</button>' +
      '<button class="mbtn" id="mSol">📘 解答 ' + (used.sol ? '' : ACCT.testing ? '<span class="cost">免費</span>' : '<span class="cost">' + coinIco + sc + '</span>') + '</button>' +
      '<button class="mbtn primary" id="mNext"' + (cleared && next ? '' : ' disabled') + '>下一關 ▶</button>' +
      '</div>' + (cleared && !l.special ? '<button class="mbtn replayBtn" id="mReplay">🔁 重玩練習' + (l.review ? '（複習關，想練幾次都可以）' : '') + '<small>積木重置成一開始的樣子，重玩獎勵 ' + coinIco + fmt(NET.reward(ACCT.A.me, l.id, false).amt) + '</small></button>' : '') + '</div>';
    $('mHint').onclick = () => buyHint('hint', hc);
    $('mSol').onclick = () => (used.sol || ACCT.testing ? (ACCT.testing && ACCT.call('buyhint', { level: l.id, kind: 'sol' }), loadSolution()) : buyHint('sol', sc));
    $('mNext').onclick = () => next && startLevel(next);
    if ($('mReplay')) $('mReplay').onclick = () => confirmBox('要重玩練習「' + esc(l.title) + '」嗎？<br><small>現在的積木會清掉，回到這一關一開始的樣子。</small>', '🔁 重玩練習', '取消', (ok) => { if (ok) replayLevel(l); });
    checkSig = '';
    updateChecks();
  }
  function buyHint(kind, cost) {
    if (ACCT.testing) { ACCT.call('buyhint', { level: level.id, kind }); if (kind === 'sol') loadSolution(); else renderMission(); return; }
    const label = kind === 'hint' ? '提示' : '解答';
    confirmBox('要花 ' + coinIco + ' <b>' + cost + '</b> 金幣購買這一關的' + label + '嗎？' + (kind === 'sol' ? '<br><small style="color:#888">使用解答後，第一次過關獎勵會減半，而且會取代目前的積木。</small>' : ''), '購買', '算了', async (ok) => {
      if (!ok) return;
      const r = await ACCT.call('buyhint', { level: level.id, kind });
      if (!r.ok) { toast(r.error); AU.sfx('deny'); return; }
      AU.sfx('buy');
      if (kind === 'sol') loadSolution(); else renderMission();
    });
  }
  function loadSolution() {
    loading = true; Blockly.Events.disable();
    ws.clear(); Blockly.serialization.workspaces.load(level.solution(), ws); tidy();
    Blockly.Events.enable(); loading = false;
    renderMission(); compile(true);
    toast('已載入解答，讀懂每一塊積木再玩玩看！');
  }
  function updateChecks() {
    if (!level) return;
    const st = LV.state(level);
    level.checks.forEach((c, i) => { if (!c.partsOk) return; const lis = document.querySelectorAll('#checks li[data-i="' + i + '"] ol.bp > li'); lis.forEach((li, j) => li.classList.toggle('have', !!c.partsOk[j])); });
    const sig = st.join();
    if (sig !== checkSig) {
      st.forEach((ok, i) => { const li = document.querySelector('#checks li[data-i="' + i + '"]'); if (li) { if (ok && !li.classList.contains('ok') && checkSig) AU.sfx('tick'); li.classList.toggle('ok', ok); } });
      checkSig = sig;
      reportTasks(st);
    }
    if (!wonRun && st.length && st.every(Boolean)) { wonRun = true; const l0 = level; setTimeout(() => { if (level === l0 && LV.state(l0).every(Boolean)) win(); else wonRun = false; }, 650); }
  }
  let reported = {};
  function reportTasks(st) {
    if (!level || !ACCT.A.me || level.special) return;
    const done = st.filter(Boolean).length, best = Math.max(reported[level.id] || 0, (ACCT.A.me.tasks[level.id] || {}).best || 0);
    if (done > best && done < st.length) { reported[level.id] = done; ACCT.call('tasks', { level: level.id, done, total: st.length }); }
  }
  async function win() {
    const l = level;
    if (sessionWon.has(l.id)) { toast('✔ 任務達成！'); return; }
    sessionWon.add(l.id);
    AU.sfx('fanfare');
    const r0 = await ACCT.call('clear', { level: l.id, total: l.checks.length });
    if (!r0.ok) { toast(r0.blocked ? '🔒 ' + r0.error + '，這一關先不算過關' : '過關了，但沒有存到：' + r0.error, 3500); sessionWon.delete(l.id); return; }
    const r = r0.reward, stars = ACCT.prog(l.id).stars;
    const next = l.track.levels[l.idx], tm = ACCT.teacherMode(), owes = ACCT.owesWave();
    const waveN = ACCT.A.me.td.wave + 1;
    modal('<div class="win"><canvas id="fw" width="520" height="160" style="width:100%;height:120px;display:block;margin:-10px 0 -50px"></canvas>' +
      '<div class="trophy">🏆</div><h3>任務全部完成！</h3><div style="color:#666">' + esc(l.track.name) + '・第 ' + l.idx + ' 關・' + esc(l.title) + '</div>' +
      '<div class="stars" style="font-size:26px;margin-top:6px">' + '★'.repeat(stars) + '<span style="color:#ddd">' + '★'.repeat(3 - stars) + '</span></div>' +
      (tm ? '<div class="breakdown" style="margin:12px 0">老師控制模式：金幣會在<b>老師截止時</b>一起結算，<br>然後全班同時開始塔防。現在可以先去佈置防禦塔！</div>'
        : r.test ? '<div class="breakdown" style="margin:10px 0">🧪 教師試玩：這一關可以過關（不會記錄、不發金幣）。</div>' : '<div class="big" id="winCoins">' + coinIco + '+' + fmt(r.amt) + '</div><div class="breakdown">' + (r.first ? '第一次過關' : '重玩獎勵（過關獎勵的 20%）') + (owes ? '　・　用金幣買武器，打第 ' + waveN + ' 波！' : '') + '</div>') +
      (l.idx === l.track.levels.length ? '<div class="breakdown" style="margin:10px 0;color:#4b2b8f;font-weight:800">🎉 這條路線 ' + l.idx + ' 關全部完成！你解鎖了 🎨 創作工坊，可以做自己的遊戲給同學玩！</div><div class="mrow"><button class="mbtn primary" id="wMake">🎨 去創作工坊</button></div>' : '') +
      '<div class="mrow"><button class="mbtn" id="wStay">留在這關</button><button class="mbtn" id="wAgain">🔁 再練一次</button>' +
      (owes ? '<button class="mbtn primary" id="wTD">🏰 進入塔防：第 ' + waveN + ' 波 ▶</button>' : '<button class="mbtn" id="wTD">🏰 我的塔防</button>' + (next && ACCT.unlocked(next) ? '<button class="mbtn primary" id="wNext">下一關 ▶</button>' : '')) + '</div></div>', { width: '540px' });
    if (!tm && !r.test) setTimeout(() => flyCoins($('winCoins'), Math.ceil(r.amt / 10)), 250);
    fireworks($('fw'));
    $('wStay').onclick = () => { closeModal(); renderMission(); };
    $('wAgain').onclick = () => replayLevel(l);
    if ($('wMake')) $('wMake').onclick = () => { closeModal(); PLAZA.open('make'); };
    $('wTD').onclick = () => { closeModal(); renderMission(); TDUI.show(true); };
    if ($('wNext')) $('wNext').onclick = () => { closeModal(); startLevel(next); };
    renderMission();
  }
  function fireworks(c) {
    const g = c.getContext('2d'), P = [];
    const cols = PAL.slice(2, 11);
    let n = 0;
    const burst = () => { const x = 60 + Math.random() * 400, y = 30 + Math.random() * 60, col = cols[rint(0, cols.length - 1)]; for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2, s = 1.5 + Math.random() * 2; P.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: 50 + Math.random() * 20, col }); } AU.sfx('pop'); };
    const tick = () => {
      if (!document.body.contains(c)) return;
      if (n++ % 22 === 0 && n < 160) burst();
      g.clearRect(0, 0, c.width, c.height);
      P.forEach((p) => { p.x += p.vx; p.y += p.vy; p.vy += 0.04; p.l--; g.fillStyle = p.col; g.globalAlpha = Math.max(0, p.l / 60); g.fillRect(Math.round(p.x / 4) * 4, Math.round(p.y / 4) * 4, 4, 4); });
      g.globalAlpha = 1;
      for (let i = P.length - 1; i >= 0; i--) if (P[i].l <= 0) P.splice(i, 1);
      requestAnimationFrame(tick);
    };
    tick();
  }

  // replay practice: reset the blocks to the level's start and play it again (review levels can be practised forever)
  function replayLevel(l) {
    closeModal();
    ACCT.setCode(l.id, null); sessionWon.delete(l.id);
    loadLevel(l, true);
    toast('🔁 重玩練習：積木已經重置，' + (l.review ? '憑記憶' : '') + '再拼一次吧！');
  }
  // ---------------- before a level: everyone's tower defence ----------------
  function startLevel(l) {
    if (!ACCT.unlocked(l)) { toast(ACCT.lockReason(l)); AU.sfx('deny'); return; }
    if (!ACCT.prog(l.id) && ACCT.owesWave()) { toast('先打完這一波塔防，再挑戰新的關卡！'); TDUI.show(true); return; }
    const me = ACCT.A.me;
    modal(titled('第 ' + l.idx + ' 關：' + esc(l.title), '<p class="note" style="margin:0 0 8px">開始之前，看看全班的塔防進度。你守住了 <b>' + me.td.wave + ' / ' + TDD.WAVES + '</b> 波，基地血量 <b>' + me.td.hp + '</b>。</p>' +
      TDUI.boardHtml(ACCT.A.board, me.seat) + (ACCT.prog(l.id) ? '<p class="note" style="margin:10px 0 0">🔁 這一關已經過了：重玩會把積木重置成一開始的樣子，重玩可以拿過關獎勵的 20%（' + coinIco + fmt(NET.reward(ACCT.A.me, l.id, false).amt) + '）。</p>' : '') + '<div class="mrow" style="margin-top:14px"><button class="mbtn" id="slTD">🏰 我的塔防</button><button class="mbtn primary" id="slGo">' + (ACCT.prog(l.id) ? '🔁 重玩 ▶' : '開始挑戰 ▶') + '</button></div>'), { width: '640px' });
    // replaying a cleared level starts again from the level's starting blocks, so the student drags them again
    const replay = !!ACCT.prog(l.id);
    $('slGo').onclick = () => { if (replay) replayLevel(l); else { closeModal(); loadLevel(l); } };
    $('slTD').onclick = () => { closeModal(); TDUI.show(true); };
  }

  // ---------------- level map ----------------
  function openMap() {
    const tr = ACCT.track();
    let html = '<p style="margin:0 0 12px;color:#555">' + tr.icon + ' <b>' + esc(tr.name) + '</b>：' + esc(tr.desc) + '<br><small style="color:#888">闖關類型由老師設定。' + (ACCT.teacherMode() ? '現在是<b>老師控制模式</b>，老師開放到第 ' + ACCT.limit() + ' 關。' : '自由模式：每過兩關（新概念＋🔁複習）打一波塔防。' + (ACCT.limit() < tr.levels.length ? '<b>老師目前開放到第 ' + ACCT.limit() + ' 關。</b>' : '')) + '</small></p><div class="lvgrid">';
    tr.levels.forEach((l) => {
      const done = ACCT.prog(l.id), open = ACCT.unlocked(l);
      html += '<button class="lv' + (done ? ' done' : '') + (open ? '' : ' locked') + (level === l ? ' cur' : '') + '" data-i="' + (l.idx - 1) + '"><span class="num">' + (open ? l.idx : '🔒') + '</span><span><div class="lt">' + esc(l.title) + '</div><div class="ls">' +
        (done ? '<span class="stars">' + '★'.repeat(done.stars || 1) + '</span>' + (l.review ? '<span class="rp">🔁 可重玩練習</span>' : '') : coinIco + fmt(NET.reward(ACCT.A.me, l.id).amt)) + '</div></span></button>';
    });
    html += '</div>';
    const total = tr.levels.filter((l) => ACCT.prog(l.id)).length;
    modal(titled('關卡地圖　<small style="font-size:13px;opacity:.8">已完成 ' + total + ' / ' + tr.levels.length + '</small>', html), { wide: true });
    document.querySelectorAll('.lv').forEach((b) => b.addEventListener('click', () => {
      const l = tr.levels[+b.dataset.i];
      if (!ACCT.unlocked(l)) { toast(ACCT.lockReason(l)); AU.sfx('deny'); return; }
      closeModal(); startLevel(l);
    }));
  }

  // ---------------- JavaScript tab ----------------
  function renderJs() {
    let src;
    try { src = GEN.build(ws, true); } catch (e) { src = '// ' + e.message; }
    if (!src.trim()) src = '// 工作區還沒有積木\n';
    const re = /(\/\/.*$)|(`[\s\S]*?`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\b(let|const|function|if|else|for|while|return|true|false|null|of|in)\b|\b(\d+(?:\.\d+)?)\b|\b(Sprite|SpriteKind|ControllerButtonEvent)\b|\b([A-Za-z_$][\w$]*)(?=\s*\()/gm;
    let out = '', last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index));
      const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'k' : m[4] ? 'n' : m[5] ? 't' : 'f';
      out += '<span class="' + cls + '">' + esc(m[0]) + '</span>'; last = re.lastIndex;
    }
    $('jsView').innerHTML = out + esc(src.slice(last));
  }
  function setMode(js) {
    jsMode = js;
    $('tabBlocks').classList.toggle('on', !js); $('tabJs').classList.toggle('on', js);
    $('jsView').classList.toggle('hidden', !js);
    $('blocklyDiv').style.visibility = js ? 'hidden' : 'visible';
    document.querySelector('.wsTools').style.display = js ? 'none' : '';
    if (js) renderJs(); else setTimeout(() => Blockly.svgResize(ws), 0);
  }

  // ---------------- input ----------------
  const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'A', KeyZ: 'A', KeyJ: 'A', KeyX: 'B', Enter: 'B', KeyK: 'B' };
  function typing(e) { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); }
  function setBtn(b, on) {
    ENG.E.input[b] = on;
    document.querySelectorAll('[data-btn="' + b + '"]').forEach((x) => x.classList.toggle('on', on));
  }
  function initInput() {
    window.addEventListener('keydown', (e) => {
      const b = KEYMAP[e.code];
      if (!b || typing(e) || !$('modal').classList.contains('hidden') || TDUI.open || !document.body.classList.contains('student')) return;
      if (Blockly.WidgetDiv.isVisible() || Blockly.DropDownDiv.isVisible()) return;
      e.preventDefault(); setBtn(b, true); AU.unlock();
    });
    window.addEventListener('keyup', (e) => { const b = KEYMAP[e.code]; if (b) setBtn(b, false); });
    window.addEventListener('blur', () => Object.keys(ENG.E.input).forEach((b) => setBtn(b, false)));
    document.querySelectorAll('[data-btn]').forEach((x) => {
      const b = x.dataset.btn;
      x.addEventListener('pointerdown', (e) => { e.preventDefault(); x.setPointerCapture(e.pointerId); setBtn(b, true); AU.unlock(); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => x.addEventListener(ev, () => setBtn(b, false)));
    });
    $('simStop').onclick = () => { if (ENG.E.running) { ENG.stop(); $('simStop').classList.add('on'); } else restart(); };
    $('simRestart').onclick = () => { AU.unlock(); restart(); };
    $('simSlow').onclick = () => { ENG.E.speed = ENG.E.speed === 1 ? 0.35 : 1; $('simSlow').classList.toggle('on', ENG.E.speed !== 1); toast(ENG.E.speed === 1 ? '正常速度' : '慢動作'); };
    $('simMute').onclick = () => { AU.setMuted(!AU.muted); $('simMute').classList.toggle('on', AU.muted); };
    $('simFull').onclick = () => { const c = $('console'); if (document.fullscreenElement) document.exitFullscreen(); else if (c.requestFullscreen) c.requestFullscreen().catch(() => toast('這個瀏覽器不支援全螢幕')); };
    $('tabBlocks').onclick = () => setMode(false);
    $('tabJs').onclick = () => setMode(true);
    $('btnMap').onclick = () => openMap();
    $('btnPlaza').onclick = () => PLAZA.open();
    $('btnHome').onclick = () => { if (document.body.classList.contains('student')) openMap(); };
    $('coinBox').onclick = () => TDUI.show(true);
    $('btnReset').onclick = () => confirmBox('要把這一關的積木重設回一開始的樣子嗎？', '重設', '取消', (ok) => { if (ok) { ACCT.setCode(level.id, null); loadLevel(level, true); } });
    $('btnExport').onclick = () => {
      const data = JSON.stringify({ app: 'arcade-academy', level: level.id, workspace: Blockly.serialization.workspaces.save(ws) });
      const name = 'arcade-' + level.id + '-' + level.title + '.json';
      modal(titled('下載程式', '<p style="margin:0 0 10px;font-size:14px;color:#555">按「下載檔案」存成 .json；如果瀏覽器擋下載，可以按「複製」貼到記事本存檔，之後用「匯入」載回來。</p><textarea id="expTxt" readonly style="width:100%;height:120px;font:12px Consolas,monospace;border:1px solid #ddd;border-radius:8px;padding:8px"></textarea><div class="mrow" style="margin-top:12px"><button class="mbtn" id="expCopy">📋 複製</button><button class="mbtn primary" id="expDl">⬇ 下載檔案</button></div>'), { width: '560px' });
      $('expTxt').value = data;
      $('expDl').onclick = () => { const a = el('a', { href: URL.createObjectURL(new Blob([data], { type: 'application/json' })), download: name }); document.body.appendChild(a); a.click(); a.remove(); toast('已開始下載'); };
      $('expCopy').onclick = () => { const t = $('expTxt'); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(data) : Promise.reject()).then(() => toast('已複製'), () => { try { document.execCommand('copy'); toast('已複製'); } catch (e) { toast('請手動選取文字複製'); } }); };
    };
    $('btnImport').onclick = () => $('fileIn').click();
    $('fileIn').onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        const o = JSON.parse(await f.text());
        loading = true; Blockly.Events.disable(); ws.clear(); Blockly.serialization.workspaces.load(o.workspace || o, ws); Blockly.Events.enable(); loading = false;
        compile(true); toast('匯入完成');
      } catch (err) { Blockly.Events.enable(); loading = false; toast('這個檔案無法匯入'); }
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) Object.keys(ENG.E.input).forEach((b) => setBtn(b, false)); });
  }

  let inited = false;
  function init() {
    if (inited) return; inited = true;
    initWorkspace();
    initInput();
    ENG.setCanvas($('sim'));
    let t0 = performance.now();
    const loop = (t) => {
      const dt = t - t0; t0 = t;
      if (!document.hidden) {
        if (TDUI.open) { TDUI.frame(dt); renderPhase(); }
        else if (document.body.classList.contains('student')) { TDUI.tick(dt); renderPhase(); if (level) { ENG.frame(dt); if (ENG.E.running) { LV.evalRun(level); updateChecks(); } } }
        else if (document.body.classList.contains('teacher')) TEACH.frame(dt);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    BUS.on('track', () => { toast('老師把闖關類型換成「' + ACCT.track().name + '」'); renderTrackChip(); loadLevel(firstOpen()); });
    BUS.on('acct', () => { if (level && $('mission').innerHTML) { renderTrackChip(); } });
    BUS.on('mode', (m) => { toast(m === 'teacher' ? '老師切換成「老師控制模式」' : '老師切換成「自由闖關模式」'); if (level) renderMission(); });
    BUS.on('phase', (ph, prev) => {
      if (!ACCT.teacherMode() || !ACCT.A.me) return;
      const se = ACCT.A.sess;
      if (ph === 'code' && prev !== 'code') {
        const l = ACCT.track().levels[se.level - 1];
        if (!TDUI.playing) { TDUI.show(false); closeModal(); }
        toast('老師開始了第 ' + se.level + ' 關！截止前完成越多任務，金幣越多', 3500);
        if (l && level !== l) startLevel(l);
      } else if (ph === 'build' && prev === 'code') {
        const pay = se.pay; closeModal();
        modal(titled('⏰ 時間到！', '<div style="font-size:16px;line-height:1.8;text-align:center">' + (pay ? '第 ' + se.level + ' 關完成 <b>' + pay.done + ' / ' + pay.total + '</b> 項任務<br>獲得 ' + coinIco + ' <b>' + fmt(pay.amt) + '</b>' : '結算完成') + '<br>快去佈置防禦塔，<b>' + Math.max(1, Math.round((se.battleAt - ACCT.sNow()) / 1000)) + ' 秒</b>後全班一起開戰！</div><div class="mrow" style="margin-top:14px"><button class="mbtn primary" id="goTD">🏰 去佈置 ▶</button></div>'), { width: '460px' });
        $('goTD').onclick = () => { closeModal(); TDUI.show(true); };
      }
    });
  }
  // header chip: what the class is doing right now (teacher mode)
  function renderPhase() {
    const c = $('phaseChip'); if (!c) return;
    let h = '';
    if (ACCT.teacherMode()) {
      const ph = ACCT.phase(), se = ACCT.A.sess, now = ACCT.sNow();
      const mm = (ms) => { const x = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
      h = ph === 'code' ? '⏱ 第 ' + se.level + ' 關 截止 ' + mm(se.codeEnd - now) : ph === 'build' ? '🏗 佈置 ' + mm(se.battleAt - now) : ph === 'battle' ? '⚔ 全班開戰' : '🧑‍🏫 等老師開始';
    } else h = '🗺 自由闖關';
    if (c._h !== h) { c.textContent = h; c._h = h; c.classList.toggle('hot', /截止|佈置|開戰/.test(h)); }
  }
  function firstOpen() { const tr = ACCT.track(); if (ACCT.teacherMode() && ACCT.A.sess) return tr.levels[ACCT.A.sess.level - 1]; return tr.levels.find((l) => !ACCT.prog(l.id) && ACCT.unlocked(l)) || tr.levels.filter((l) => ACCT.unlocked(l)).pop() || tr.levels[0]; }
  function renderTrackChip() { const tr = ACCT.track(); $('trackChip').innerHTML = tr.icon + ' ' + esc(tr.name); $('coinNum').textContent = fmt(ACCT.coins()); shown = ACCT.coins(); }
  // called by the login screen once a student is signed in
  function enterStudent() {
    init();
    ACCT.reloadCodes();
    sessionWon.clear();
    renderTrackChip();
    reported = {};
    if (FLAGS.level) loadLevel(ACCT.track().levels[clamp((+FLAGS.level || 1) - 1, 0, ACCT.track().levels.length - 1)]); else { loadLevel(firstOpen()); }
    if (ACCT.testing) return;
    setTimeout(() => Blockly.svgResize(ws), 0);
    const seenKey = 'arcade-academy.intro.' + ACCT.A.me.sid;
    if (!STORE.get(seenKey)) {
      STORE.set(seenKey, '1');
      const tr = ACCT.track();
      modal(titled('歡迎，' + esc(ACCT.A.me.name) + '！', '<div style="font-size:15px;line-height:1.8">老師幫你選的闖關類型是 <b>' + tr.icon + ' ' + esc(tr.name) + '</b>。<br>這裡的積木和 <b>MakeCode Arcade</b> 一樣：從左邊分類把積木拖到工作區，模擬器會<b>自動重新執行</b>你的遊戲。<ul style="padding-left:20px;margin:8px 0"><li>任務分兩種：<b>🧩 程式任務</b>（積木寫對就自動完成）和 <b>🎮 操作驗證</b>（要在模擬器裡實際玩）</li><li>全部完成就過關，賺 ' + coinIco + ' 金幣</li><li>每個人都有自己的 🏰 <b>塔防</b>：每過兩關打一波，用金幣買武器擋住敵人，第 10 波和第 20 波有魔王</li><li>闖關越多，能買的武器越強</li><li>卡關可以花金幣看提示或解答</li></ul>操作：方向鍵／WASD 移動，<kbd>空白鍵</kbd>或<kbd>Z</kbd> = A，<kbd>X</kbd> = B。</div><div class="mrow" style="margin-top:14px"><button class="mbtn primary" data-close>開始闖關 ▶</button></div>'), { width: '560px' });
    }
  }
  function leave() { level = null; ENG.stop(); }
  // teacher test play: open a level directly (optionally with its solution loaded)
  function testLevel(l, withSol) { init(); ACCT.reloadCodes(); sessionWon.clear(); renderTrackChip(); loadLevel(l, true); setTimeout(() => Blockly.svgResize(ws), 0); if (withSol) setTimeout(loadSolution, 50); }
  return { init, enterStudent, testLevel, leave, startLevel, modal, closeModal, prompt, confirmBox, titled, flyCoins, get ws() { return ws; }, get level() { return level; }, loadLevel, openMap, compile, renderTrackChip };
})();
