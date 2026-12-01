// 我的塔防 (turn-based). Each student defends their own castle, one wave at a time:
//   build — buy, place, upgrade or sell towers with the coins earned in the coding levels (weapons unlock
//           as more levels are cleared);
//   fight — the wave plays out by itself; nothing can be changed until it is over.
// Free mode: every cleared level gives one wave to fight. Teacher mode: the whole class fights together
// when the teacher's deadline has passed and the build time is over.
const TDUI = (() => {
  const { TOWERS, TOWER_ORDER, ENEMIES, WAVES, BASE_HP, TPS } = TDD;
  const coinIco = '<i class="coinIco"></i>';
  const timg = (k, s, lvl, br) => '<img src="' + ART.icon(k, lvl, br) + '" alt="" style="width:' + (s || 32) + 'px;height:' + Math.round((s || 32) * 1.375) + 'px;image-rendering:pixelated">';
  const eimg = (k) => '<img src="' + ART.eicon(k) + '" alt="" style="width:26px;height:26px;image-rendering:pixelated">';
  const st = (tw) => TDD.statsOf(tw.type, tw.lvl || 1, tw.br);
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const setH = (node, html) => { if (node && node._h !== html) { node.innerHTML = html; node._h = html; } };
  let open = false, pick = null, hover = null, sel = null, busy = false, lastPoll = 0, lastSide = 0;
  // playback of a fought wave: { res, S, acc, speed, done }
  let play = null;
  const played = new Set();
  const cv = $('tdCanvas');
  // the HD-2D 3D view sits on top of the 2D canvas; the 2D one stays as the fallback
  const cv3 = el('canvas', { id: 'td3d' });
  cv.parentNode.insertBefore(cv3, cv.nextSibling);
  let use3d = false;
  const pickTile = (e) => (use3d ? TD3.tileAt(e) : TDR.tileAt(cv, e));
  const fxAdd = (S, byId) => (use3d ? TD3.addEvents(S, byId) : TDR.addEvents(S, byId));
  const fxClear = () => { TDR.clearFx(); if (use3d) TD3.clearFx(); };
  const A = ACCT.A;
  const td = () => (A.me ? A.me.td : null);
  const towers = () => (td() ? td().towers : []);
  const locked = () => !!play || (ACCT.teacherMode() && ACCT.phase() === 'battle');
  const mapId = () => (ACCT.A && ACCT.A.cls ? ACCT.A.cls.track : 'topdown');
  const canPlaceAt = (x, y) => TDD.map(mapId()).buildable(x, y) && !towers().some((t) => t.x === x && t.y === y);

  async function act(action, payload) {
    if (busy) return null; busy = true;
    const r = await ACCT.call(action, payload);
    busy = false;
    if (!r.ok) { toast(r.error); AU.sfx('deny'); } else if (action !== 'fight') TDM.sfx(action === 'sell' ? 'sell' : action === 'place' ? 'place' : action === 'upgrade' ? 'upgrade' : 'place');
    renderSide(true);
    return r;
  }
  let held = false;
  const onMove = (e) => {
    if (held) return;
    if (!pick) { hover = null; return; }
    const p = pickTile(e);
    hover = { x: p.x, y: p.y, ok: canPlaceAt(p.x, p.y), r: TDD.statsOf(pick, 1).r || 0.6, type: pick };
  };
  [cv, cv3].forEach((c) => { c.addEventListener('pointermove', onMove); c.addEventListener('pointerleave', () => { if (!held) hover = null; }); c.addEventListener('click', (e) => onClick(e)); });
  function onClick(e) {
    AU.unlock();
    if (play) return;
    if (bubble) { held = false; closeBubble(); }
    const p = pickTile(e), hit = towers().find((t) => t.x === p.x && t.y === p.y);
    if (hit && !pick) { sel = sel === hit.id ? null : hit.id; renderSide(true); return; }
    if (!pick) { if (sel) { sel = null; renderSide(true); } return; }
    if (locked()) { toast('戰鬥中不能改防禦'); return; }
    if (!canPlaceAt(p.x, p.y)) { AU.sfx('deny'); return; }
    const type = pick;
    hover = { x: p.x, y: p.y, ok: true, r: TDD.statsOf(type, 1).r || 0.6, type, pending: true }; held = true;
    askPlace(e, p, type);
  }

  // Small confirm bubble beside the clicked tile, no dark overlay: the tower preview and its range stay visible.
  // Clicking another free tile while it is open moves the preview there.
  let bubble = null;
  function closeBubble() { if (bubble) { bubble.remove(); bubble = null; } document.removeEventListener('keydown', bubbleKey); }
  function bubbleKey(ev) { if (ev.key === 'Escape') cancelPlace(); if (ev.key === 'Enter' && bubble) bubble.querySelector('.pbYes').click(); }
  function cancelPlace() { closeBubble(); held = false; hover = null; renderSide(true); }
  function askPlace(e, p, type) {
    closeBubble();
    const T = TOWERS[type], c0 = ACCT.coins();
    const b = bubble = document.createElement('div');
    b.className = 'placeBubble';
    b.innerHTML = '<div class="pbHead">' + timg(type, 30) + '<span><b>放在這裡？</b><small>' + esc(T.name) + '・' + coinIco + T.price + ' → 剩 ' + coinIco + fmt(c0 - T.price) + '</small></span></div>' +
      '<div class="pbRow"><button class="mbtn pbNo">✕ 取消</button><button class="mbtn primary pbYes">✔ 放置</button></div>';
    document.body.appendChild(b);
    const W = b.offsetWidth, H = b.offsetHeight, gap = 95; // above the tower's roof, so the whole preview stays visible
    const cvR = (use3d ? cv3 : cv).getBoundingClientRect();
    let top = e.clientY - gap - H, below = false;
    if (top < cvR.top + 4) { top = e.clientY + 40; below = true; }
    const left = Math.max(8, Math.min(window.innerWidth - W - 8, e.clientX - W / 2));
    b.style.left = left + 'px'; b.style.top = top + 'px';
    b.classList.add(below ? 'below' : 'above');
    b.style.setProperty('--tip', Math.max(14, Math.min(W - 14, e.clientX - left)) + 'px');
    b.querySelector('.pbNo').onclick = cancelPlace;
    b.querySelector('.pbYes').onclick = () => { closeBubble(); held = false; hover = null; pick = null; act('place', { x: p.x, y: p.y, type }); };
    document.addEventListener('keydown', bubbleKey);
  }

  // ---------------- playback ----------------
  function startPlayback(res, offsetMs) {
    const sched = TDD.waveSched(res.n, res.boss, res.seed);
    play = { res, S: TDS.create(sched, res.towers, res.hpBefore, BASE_HP, res.seed, res.map || mapId()), acc: 0, speed: ACCT.teacherMode() ? 1 : 2, done: false, sched };
    fxClear();
    if (offsetMs > 0) { const n = Math.floor(offsetMs / 1000 * TPS); for (let i = 0; i < n && !play.S.done; i++) { play.S.events.length = 0; TDS.step(play.S); } }
    sel = null; pick = null;
    if (!open) show(true);
    const boss = res.n === 10 || res.n === WAVES;
    TDM.stinger(boss ? 'boss' : 'wave'); TDM.play(boss ? 'boss' : 'battle', theme());
    renderSide(true);
  }
  function stepPlayback(dt) {
    if (!play || play.done) return;
    play.acc += dt * play.speed;
    const byId = Object.fromEntries(play.S.towers.map((t) => [t.id, t]));
    let n = 0;
    while (play.acc >= 1000 / TPS && !play.S.done && n < 400) {
      play.acc -= 1000 / TPS; play.S.events.length = 0; TDS.step(play.S); n++;
      if (n < 8) { fxAdd(play.S, byId); TDM.events(play.S, byId); }
    }
    if (play.S.done) { play.done = true; TDM.stinger(play.res.result === 'win' ? 'win' : 'lose'); setTimeout(() => { if (open && (!play || play.done)) TDM.play('build', theme()); }, 2600); renderSide(true); askSoon(); }
  }
  function finishPlayback() {
    if (!play) return;
    while (!play.S.done) { play.S.events.length = 0; TDS.step(play.S); }
    play.done = true; renderSide(true); askSoon();
  }
  const askSoon = () => { if (!ACCT.teacherMode()) setTimeout(() => { if (play && play.done && !play.asked && open) afterBattle(); }, 1600); };
  // After a wave in free mode: go on to the next coding level, or replay one for a smaller reward to save up for towers.
  function afterBattle() {
    if (!play || play.asked) return;
    play.asked = true;
    const res = play.res, tr = ACCT.track(), lv = tr.levels;
    const next = lv.find((l) => !ACCT.prog(l.id) && ACCT.unlocked(l));
    const cur = UI.level && !UI.level.special && UI.level.track === tr && ACCT.prog(UI.level.id) ? UI.level : lv.slice().reverse().find((l) => ACCT.prog(l.id));
    const replayAmt = cur ? NET.reward(ACCT.A.me, cur.id, false).amt : 0, firstAmt = next ? Math.round(next.base * 1.5) : 0;
    const head = res.result === 'win' ? '<div class="trophy">🏆</div><h3>守住第 ' + res.n + ' 波！</h3>' : '<div class="trophy">💥</div><h3>第 ' + res.n + ' 波失守</h3>';
    const opt = (id, cls, icon, title, sub) => '<button class="mbtn ' + cls + '" id="' + id + '" style="display:flex;gap:12px;align-items:center;text-align:left;width:100%;padding:12px 14px;margin-top:8px;height:auto"><span style="font-size:28px">' + icon + '</span><span><b style="font-size:16px">' + title + '</b><br><small>' + sub + '</small></span></button>';
    UI.modal('<div class="win">' + head +
      '<div style="color:#666;margin-bottom:6px">' + (res.result === 'win' ? '' : '城堡已經修好，下次再挑戰第 ' + res.n + ' 波。') + '你現在有 ' + coinIco + fmt(ACCT.coins()) + '</div>' +
      (next ? opt('abNext', 'primary', '▶', '前進下一關：第 ' + next.idx + ' 關・' + esc(next.title), '第一次過關最多 ' + coinIco + fmt(firstAmt) + '，過關後再打下一波塔防') : '<p class="note">這條路線的關卡都過了！</p>') +
      (cur ? opt('abReplay', '', '🔁', '重玩第 ' + cur.idx + ' 關・' + esc(cur.title), '重玩只拿 ' + coinIco + fmt(replayAmt) + '，但可以存錢買塔（重玩不會多打一波）') : '') +
      opt('abStay', '', '🏰', '留在塔防', '調整防禦塔：升級、換位置或賣掉') + '</div>', { width: '480px' });
    const go = (l) => { UI.closeModal(); closePlayback(); show(false); if (l) UI.startLevel(l); };
    if ($('abNext')) $('abNext').onclick = () => go(next);
    if ($('abReplay')) $('abReplay').onclick = () => go(cur);
    $('abStay').onclick = () => { UI.closeModal(); closePlayback(); };
  }
  function closePlayback() { play = null; fxClear(); renderSide(true); BUS.emit('wave-done'); }

  // ---------------- class board (also shown before every level) ----------------
  function boardHtml(board, mySeat) {
    const rows = board.slice().sort((a, b) => b.wave - a.wave || b.hp - a.hp || a.seat - b.seat);
    return '<div class="board">' + rows.map((b) => {
      const pct = b.wave / WAVES * 100, hp = b.hp / BASE_HP * 100;
      const lost = b.last && b.last.result === 'lose' && b.last.n === b.wave + 1;
      return '<div class="brow' + (b.seat === mySeat ? ' me' : '') + '" title="' + (lost ? '上一次第 ' + b.last.n + ' 波失守' : '') + '"><span class="bseat"><span class="dot' + (b.on ? ' on' : '') + '"></span>' + String(b.seat).padStart(2, '0') + '</span><span class="bname">' + esc(b.name) + '</span>' +
        '<span class="bwave"><i style="width:' + pct + '%"></i><em>' + (b.wave >= WAVES ? '👑 打倒魔王' : '第 ' + b.wave + ' / ' + WAVES + ' 波' + (lost ? ' 💥' : '')) + '</em></span>' +
        '<span class="bhp" title="基地血量 ' + b.hp + '"><i style="width:' + hp + '%;background:' + (hp < 35 ? '#ff7a2f' : '#20bf6b') + '"></i></span><span class="btw">🏯' + b.towers + '</span></div>';
    }).join('') + '</div>';
  }

  // ---------------- side panel ----------------
  function gauge(name, v, max, c, txt) { return '<div class="gauge"><div class="gl"><span>' + name + '</span><b>' + (txt || fmt(v) + ' / ' + fmt(max)) + '</b></div><div class="gb"><i style="width:' + clamp(v / max * 100, 0, 100) + '%;background:' + c + '"></i></div></div>'; }
  // ---- tower info helpers ----
  const lvName = (t) => { const T = TOWERS[t.type]; return t.lvl >= 2 && T.br[t.br] ? T.br[t.br][2][t.lvl - 2] : T.name; };
  const fullName = (t) => (t.lvl >= 2 ? TOWERS[t.type].name + '・' : '') + lvName(t) + ' Lv' + t.lvl;
  const sheet = (type, lvl, br) => '<div class="tstats">' + TDD.statRows(type, lvl, br).map(([k, v]) => '<span>' + k + '</span><b>' + esc(String(v)) + '</b>').join('') + '</div>';
  function barHtml(type, lvl, br) {
    const b = TDD.bars(type, lvl, br); if (!b) return '';
    const bar = (k, v, c) => '<div class="sbar"><span>' + k + '</span><i><em style="width:' + Math.round(8 + v * 92) + '%;background:' + c + '"></em></i></div>';
    return '<div class="sbars">' + bar('射程', b.r, '#4b7bec') + bar('火力', b.dps, '#e0503a') + bar('範圍', b.area, '#f0a020') + bar('控制', b.ctl, '#3fb6d8') + '</div>';
  }
  // what changes from one level to the next ("old → new" for every stat that changes)
  function diffHtml(type, lvl, br, lvl2, br2) {
    const a = new Map(TDD.statRows(type, lvl, br)), out = [];
    TDD.statRows(type, lvl2, br2).forEach(([k, v]) => { const o = a.get(k); if (String(o) !== String(v)) out.push('<span>' + k + '</span><b>' + (o === undefined ? '<em class="new">新</em> ' : esc(String(o)) + ' → ') + '<em class="up">' + esc(String(v)) + '</em></b>'); });
    return out.length ? '<div class="tstats diff">' + out.join('') + '</div>' : '';
  }
  function pathTree(type, lvl, br) {
    const T = TOWERS[type];
    return '<div class="ptree">' + ['A', 'B'].map((k) => '<div class="prow' + (lvl >= 2 && br !== k ? ' off' : '') + '"><b>' + (k === 'A' ? '🅰' : '🅱') + ' ' + T.br[k][0] + '</b>' +
      T.br[k][2].map((nm, i) => '<span class="' + (lvl >= i + 2 && br === k ? 'got' : '') + '">' + nm + '</span>').join('<i>›</i>') + '</div>').join('') + '</div>';
  }
  // damage dealt by each tower in the wave just played (the most useful feedback for the next build)
  function dmgTable(pl) {
    const bt = pl.S.byTower || {}, list = pl.S.towers.filter((t) => bt[t.id]).sort((a, b) => bt[b.id] - bt[a.id]).slice(0, 5);
    if (!list.length) return '';
    const max = bt[list[0].id];
    return '<div class="dmgT">' + list.map((t) => '<div>' + timg(t.type, 16, t.lvl, t.br) + '<span>' + lvName(t) + ' Lv' + t.lvl + '</span><i style="width:' + Math.round(bt[t.id] / max * 100) + '%"></i><b>' + fmt(Math.round(bt[t.id])) + '</b></div>').join('') + '</div>';
  }
  // which enemies the next wave brings
  function nextWave(n) {
    const plan = TDD.PLAN[n - 1] || [];
    return '<div class="nextW"><small>第 ' + n + ' 波敵人</small>' + plan.map(([k, c]) => '<span title="' + esc(ENEMIES[k].name + '：' + ENEMIES[k].desc) + '">' + eimg(k) + '×' + c + '</span>').join('') + '</div>';
  }
  function waveCard() {
    const t = td(), boss = TDD.BOSS[A.cls.boss] || TDD.BOSS.normal, next = Math.min(WAVES, t.wave + 1);
    if (play) {
      const S = play.S, pl = TDS.pool(S);
      const head = play.done ? (play.res.result === 'win' ? '<span class="pill ok">🏆 守住了！</span>' : '<span class="pill bad">💥 失守</span>') : '<span class="pill ok">戰鬥中</span>';
      return '<div class="card"><h4>⚔ 第 ' + play.res.n + ' 波' + (play.res.n === WAVES ? '・魔王' : '') + ' ' + head + '</h4>' +
        gauge('基地血量', Math.ceil(S.base), BASE_HP, S.base / BASE_HP < 0.3 ? '#ff7a2f' : '#20bf6b') + gauge('敵方攻擊總量', Math.ceil(pl), S.total, '#e02020') +
        (play.done ? '<p class="note" style="margin:6px 0">' + (play.res.result === 'win' ? '敵方攻擊歸零，基地還有 ' + play.res.hpAfter + ' 血。' + (play.res.bonus ? '守城獎勵 ' + coinIco + play.res.bonus + (play.res.mined ? '（含金礦 ' + play.res.mined + '）' : '') + '！' : '') + (play.res.healed ? '修理工坊修好 ' + play.res.healed + ' 血。' : '') : '基地被攻破了。城堡會修好，下次再挑戰第 ' + play.res.n + ' 波。多闖關賺金幣、換個塔的位置或專精試試！') + '</p>' + dmgTable(play) + '<button class="bigBtn" id="tdPlayOk">' + (ACCT.teacherMode() ? '好的' : '接下來要做什麼？ ▶') + '</button>'
          : '<div class="mrow" style="margin-top:8px">' + [1, 2, 4].map((k) => '<button class="mbtn' + (play.speed === k ? ' primary' : '') + '" data-spd="' + k + '"' + (ACCT.teacherMode() ? ' disabled' : '') + '>' + k + '×</button>').join('') + (ACCT.teacherMode() ? '' : '<button class="mbtn" id="tdSkip">略過 ⏭</button>') + '</div>') + '</div>';
    }
    let act2 = '';
    if (t.wave >= WAVES) act2 = '<p class="note" style="margin:6px 0 0">👑 你已經打倒魔王，完成全部 ' + WAVES + ' 波！</p>';
    else if (ACCT.teacherMode()) {
      const ph = ACCT.phase(), se = A.sess, now = ACCT.sNow();
      act2 = '<p class="note" style="margin:6px 0 0">' + (ph === 'code' ? '老師控制模式：第 ' + se.level + ' 關進行中，還剩 <b>' + mmss(se.codeEnd - now) + '</b>。截止後依完成的任務發金幣，再一起開戰。' : ph === 'build' ? '⏳ <b>' + mmss(se.battleAt - now) + '</b> 後全班一起開戰！現在快佈置防禦。' : ph === 'battle' ? '這一回合的戰鬥結束了，等老師開始下一回合。' : '等老師開始回合。現在可以先佈置防禦。') + '</p>';
    } else if (ACCT.canFight()) act2 = '<button class="bigBtn" id="tdFight" style="margin-top:8px;background:#e02020;box-shadow:0 4px 0 #8a1010">⚔ 開始第 ' + next + ' 波' + (next === WAVES ? '（魔王）' : '') + '</button><p class="note" style="margin:6px 0 0">開戰後就不能改了，先確認塔都放好！</p>';
    else act2 = '<p class="note" style="margin:6px 0 0">再過 ' + Math.max(1, next * NET.PER_WAVE - ACCT.cleared()) + ' 關就能挑戰第 ' + next + ' 波。</p>';
    return '<div class="card"><h4>🏰 我的塔防 <span class="pill" style="margin-left:auto">魔王：' + boss.name + '</span></h4>' +
      gauge('已守住', t.wave, WAVES, '#4b7bec', '第 ' + t.wave + ' / ' + WAVES + ' 波') + gauge('基地血量', t.hp, BASE_HP, t.hp / BASE_HP < 0.3 ? '#ff7a2f' : '#20bf6b') + (t.wave < WAVES ? nextWave(next) : '') + act2 + '</div>';
  }
  function renderSide(force) {
    if (!open || !A.me) return;
    if (!force && performance.now() - lastSide < 300) return;
    lastSide = performance.now();
    const side = $('tdSide'), coins = ACCT.coins(), n = ACCT.cleared(), lock = locked();
    const selT = towers().find((t) => t.id === sel);
    let selHtml = '';
    if (selT && !play) {
      const T = TOWERS[selT.type], S2 = st(selT), lvl = selT.lvl, br = selT.br;
      let ups = '';
      if (!lock) {
        if (lvl === 1) {
          const c = T.up[1];
          ups = '<div class="brPick"><small>⬆ 升到 Lv2：選一條升級路線（' + coinIco + c + '，選了就不能換）</small>' + ['A', 'B'].map((k) => '<button class="mbtn" data-br="' + k + '"' + (coins < c ? ' disabled' : '') + '>' + timg(selT.type, 22, 2, k) + '<b>' + (k === 'A' ? '🅰 ' : '🅱 ') + T.br[k][0] + '：' + T.br[k][2][0] + '</b><small>' + T.br[k][1] + '</small>' + diffHtml(selT.type, 1, '', 2, k) + '</button>').join('') + '</div>';
        } else if (lvl < 4) {
          const c = T.up[lvl];
          ups = '<button class="mbtn primary upBtn" id="tdUp"' + (coins < c ? ' disabled' : '') + '><b>⬆ 升到 Lv' + (lvl + 1) + '：' + T.br[br][2][lvl - 1] + '　' + coinIco + c + '</b>' + diffHtml(selT.type, lvl, br, lvl + 1, br) + '</button>';
        } else ups = '<p class="note" style="margin:0">⭐ 已經是最高等級！</p>';
      }
      const canTarget = ['single', 'splash', 'beam', 'chain', 'mortar'].indexOf(S2.kind) >= 0;
      selHtml = '<div class="card"><h4>' + timg(selT.type, 28, lvl, br) + '<span>' + fullName(selT) + '<small class="role">' + T.role + '</small></span></h4>' +
        barHtml(selT.type, lvl, br) + sheet(selT.type, lvl, br) + pathTree(selT.type, lvl, br) +
        (canTarget && !lock ? '<div class="tgt"><small>攻擊目標</small>' + TDD.TARGETS.map(([k, n2]) => '<button class="' + ((selT.tgt || 'first') === k ? 'on' : '') + '" data-tgt="' + k + '">' + n2 + '</button>').join('') + '</div>' : '') +
        (!lock ? '<div class="mrow" style="margin-top:10px;flex-direction:column;align-items:stretch">' + ups + '<button class="mbtn" id="tdSell">💰 賣掉 +' + coinIco + TDD.sellValue(selT) + '</button></div>' : '') + '</div>';
    }
    // picked a tower in the shop: show what it does before placing it
    if (pick && !play && !selT) {
      const T = TOWERS[pick];
      selHtml = '<div class="card"><h4>' + timg(pick, 28) + '<span>' + T.name + ' Lv1<small class="role">' + T.role + '</small></span></h4><p class="note" style="margin:0 0 6px">' + esc(T.desc) + '</p>' +
        barHtml(pick, 1, '') + sheet(pick, 1, '') + '<small class="note">升級路線（Lv2 二選一）：</small>' + pathTree(pick, 1, '') + '<p class="note" style="margin:6px 0 0">👉 點地圖上的草地放下。</p></div>';
    }
    const shop = play ? '' : '<div class="card"><h4>🛒 買防禦塔 <span class="note" style="margin:0 0 0 auto">' + towers().length + ' / ' + TDD.MAX_TOWERS + ' 座</span></h4><div class="deck">' +
      TOWER_ORDER.map((k) => {
        const T = TOWERS[k], need = T.unlock * NET.PER_WAVE - n;
        return '<button data-pick="' + k + '" class="' + (pick === k ? 'on' : '') + (need > 0 ? ' lockd' : '') + (T.unlock === 0 ? ' starter' : '') + '"' + (need > 0 || lock || coins < T.price || towers().length >= TDD.MAX_TOWERS ? ' disabled' : '') + ' title="' + esc(T.desc) + '">' + timg(k, 26) + T.name + '<small class="role">' + T.role + '</small>' +
          '<span class="lvt">' + (need > 0 ? '🔒 再過 ' + need + ' 關' : coinIco.replace('class="coinIco"', 'class="coinIco" style="width:12px;height:12px;vertical-align:-2px"') + T.price) + '</span></button>';
      }).join('') + '</div><p class="note">一開始就能用 4 種攻擊塔，其他的跟著闖關進度解鎖。點塔再點草地放下；點地圖上的塔可以升級：<b>Lv2 時選一條路線</b>，再升到 Lv4。<br>相剋小提示：鐵甲蟲怕加農砲、毒菇、雷射和狙擊；隱形幽靈只有雷射、魔法、狙擊或鷹眼旗旁的塔看得見；疾風狼用冰霜塔拖慢；蘑菇祭司會補血，要先打它或用毒壓過去。</p></div>';
    setH(side, waveCard() +
      '<div class="card"><h4>' + coinIco + ' 我的金幣 <b style="margin-left:auto;font-size:20px">' + fmt(coins) + '</b></h4>' + '</div>' +
      selHtml + shop +
      '<div class="card"><h4>👥 全班塔防進度</h4>' + boardHtml(A.board, A.me.seat) + '</div>');
    side.querySelectorAll('[data-pick]').forEach((b) => b.onclick = () => { if (bubble) { closeBubble(); held = false; hover = null; } pick = pick === b.dataset.pick ? null : b.dataset.pick; sel = null; renderSide(true); });
    side.querySelectorAll('[data-spd]').forEach((b) => b.onclick = () => { play.speed = +b.dataset.spd; renderSide(true); });
    $('tdUp') && ($('tdUp').onclick = () => act('upgrade', { tid: sel }));
    side.querySelectorAll('[data-br]').forEach((b) => b.onclick = () => act('upgrade', { tid: sel, b: b.dataset.br }));
    side.querySelectorAll('[data-tgt]').forEach((b) => b.onclick = () => act('target', { tid: sel, mode: b.dataset.tgt }));
    $('tdSell') && ($('tdSell').onclick = () => {
      const id = sel, t = towers().find((x) => x.id === id); if (!t) return;
      const v = TDD.sellValue(t);
      UI.confirmBox('<div style="display:flex;gap:12px;align-items:center">' + timg(t.type, 44, t.lvl, t.br) + '<b style="font-size:18px">賣掉這座 ' + esc(TOWERS[t.type].name) + (t.lvl >= 4 ? '・' + esc(TOWERS[t.type].br[t.br][0]) : ' Lv' + t.lvl) + '？</b></div>' +
        '<div style="margin-top:10px">花費 ' + coinIco + fmt(t.spent) + '，賣掉退回 <b>' + Math.round(TDD.SELL_RATE * 100) + '%</b>：' + coinIco + '<b>' + fmt(v) + '</b>（少 ' + fmt(t.spent - v) + '）</div>',
        '💰 賣掉', '不賣', (yes) => { if (yes) { sel = null; act('sell', { tid: id }); } });
    });
    $('tdSkip') && ($('tdSkip').onclick = () => finishPlayback());
    $('tdPlayOk') && ($('tdPlayOk').onclick = () => { if (ACCT.teacherMode()) closePlayback(); else afterBattle(); });
    $('tdFight') && ($('tdFight').onclick = () => fight());
  }
  async function fight() {
    if (!towers().length && !(await new Promise((r) => UI.confirmBox('你還沒有放任何防禦塔，確定要開戰嗎？', '開戰', '先放塔', r)))) return;
    const r = await act('fight', {});
    if (r && r.ok && r.fight) startPlayback(r.fight, 0);
  }
  function banner() {
    if (play) return play.done ? '' : '第 ' + play.res.n + ' 波' + (play.res.n === WAVES ? '・👹 魔王' : '') + '<small>戰鬥中，不能改防禦</small>';
    if (ACCT.teacherMode()) {
      const ph = ACCT.phase(), se = A.sess, now = ACCT.sNow();
      if (ph === 'build') return '佈置時間 ' + mmss(se.battleAt - now) + '<small>時間到全班一起開戰</small>';
      if (ph === 'code') return '截止前 ' + mmss(se.codeEnd - now) + '<small>先去完成第 ' + se.level + ' 關的任務</small>';
    }
    return '';
  }
  function overlay() {
    const wrap = document.querySelector('.tdMapWrap');
    let o = wrap.querySelector('.tdBig');
    const html = play && play.done ? (play.res.result === 'win' ? '<h3>🏆 守住第 ' + play.res.n + ' 波！</h3><p>' + (play.res.n === WAVES ? '你打倒了魔王！' : '基地還有 ' + play.res.hpAfter + ' 血') + '</p>' : '<h3>💥 基地被攻破</h3><p>下次再挑戰第 ' + play.res.n + ' 波</p>') : '';
    if (!html) { if (o) o.remove(); return; }
    if (!o) { o = el('div', { class: 'tdBig' }); wrap.appendChild(o); }
    if (o.innerHTML !== html) o.innerHTML = html;
  }
  // runs every frame (open or not): polls the server and starts the class battle in teacher mode
  function tick(dt) {
    if (!A.me) return;
    const tm = ACCT.teacherMode(), ph = ACCT.phase();
    const gap = tm ? (ph === 'battle' && !(A.sess && A.sess.result) && !(A.sess && A.sess.resolved) ? 1500 : 3000) : 8000;
    if (Date.now() - lastPoll > gap + Math.random() * 400) { lastPoll = Date.now(); ACCT.call('sync'); }
    if (tm && ph === 'battle' && A.sess && A.sess.result && !played.has(A.sess.id)) {
      played.add(A.sess.id);
      startPlayback(A.sess.result, Math.max(0, ACCT.sNow() - A.sess.battleAt - 1500));
    }
    stepPlayback(dt || 16);
    const btn = $('btnTD'), t = td();
    btn.classList.toggle('pulse', (!tm && ACCT.canFight()) || (tm && (ph === 'build' || ph === 'battle')));
    $('tdBtnTxt').textContent = '塔防 ' + t.wave + '/' + WAVES;
  }
  function frame(dt) {
    tick(dt);
    if (!open) return;
    const view = { sim: play ? play.S : null, towers: towers(), hover, sel, map: play ? (play.res.map || mapId()) : mapId() };
    if (use3d) TD3.draw(view); else TDR.draw(cv, view);
    $('tdBanner').innerHTML = banner();
    const bk = $('tdBack'), wait = !!play && !play.done; if (bk.classList.contains('wait') !== wait) { bk.classList.toggle('wait', wait); bk.querySelector('small').textContent = wait ? '戰鬥中，看完這一波再回去' : '寫積木、完成任務，賺更多金幣'; }
    overlay();
    const ae = document.activeElement; if (!ae || ae.tagName !== 'INPUT') renderSide(false);
  }
  function audioBtns() { $('tdMusic').classList.toggle('off', !TDM.musicOn); $('tdSfx').classList.toggle('off', !TDM.sfxOn); }
  setTimeout(() => {
    audioBtns();
    $('tdMusic').onclick = () => { TDM.setMusic(!TDM.musicOn); audioBtns(); toast(TDM.musicOn ? '🎵 背景音樂：開' : '🎵 背景音樂：關'); };
    $('tdSfx').onclick = () => { TDM.setSfx(!TDM.sfxOn); audioBtns(); toast(TDM.sfxOn ? '🔊 音效：開' : '🔊 音效：關'); };
  }, 0);
  const theme = () => TDD.map(play ? (play.res.map || mapId()) : mapId()).theme;
  function show(on) {
    if (bubble) cancelPlace();
    if (!on && play && !play.done) { toast('戰鬥中，看完這一波再回去'); return; }
    if (!on && play && play.done) closePlayback();
    open = on;
    document.body.classList.toggle('td', on);
    $('tdView').classList.toggle('hidden', !on);
    if (!on) setTimeout(() => Blockly.svgResize(UI.ws), 0);
    if (on && !use3d && !FLAGS.flat && TD3.mount(cv3, mapId())) use3d = true;
    cv.style.display = use3d ? 'none' : ''; cv3.style.display = use3d ? '' : 'none';
    if (on) { Blockly.hideChaff(); pick = null; sel = null; lastPoll = 0; $('tdSide')._h = ''; renderSide(true); }
    if (on) TDM.play(play && !play.done ? ((play.res.n === 10 || play.res.n === WAVES) ? 'boss' : 'battle') : 'build', theme()); else TDM.stop();
    BUS.emit('td-open', on);
  }
  $('tdBack').onclick = () => show(false);
  $('btnTD').onclick = () => show(!open);
  return { frame, tick, show, boardHtml, startPlayback, get is3d() { return use3d; }, get open() { return open; }, get playing() { return !!play && !play.done; } };
})();
