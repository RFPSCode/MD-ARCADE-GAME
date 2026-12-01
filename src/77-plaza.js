// 創作工坊 & 遊戲廣場: a student who has cleared all 40 levels of a track can build their own game with every
// block of that track and publish it; the teacher approves it; classmates who have also finished a track can
// play it, read its blocks and give it a like.
const PLAZA = (() => {
  const coinIco = '<i class="coinIco"></i>';
  let data = { games: [], canPlay: false, canMake: [] };
  const draftKey = (tid) => 'arcade-academy.draft.' + (ACCT.A.me ? ACCT.A.me.sid : 'x') + '.' + tid;
  // a "level" with every block of the track and no checklist
  function workshop(trackId) {
    const tr = LV.track(trackId);
    return { id: 'workshop-' + tr.id, special: 'workshop', track: tr, idx: tr.levels.length + 1, title: '創作工坊', checks: [], adds: [], hint: '', story: '', steps: '',
      pname: '🎨 創作工坊・' + tr.name, start: () => ({ blocks: { languageVersion: 0, blocks: [{ type: 'mc_on_start', x: 20, y: 20 }] } }) };
  }
  function gameLevel(g) {
    const tr = LV.track(g.track);
    return { id: 'game-' + g.gid, special: 'game', game: g, track: tr, idx: tr.levels.length + 1, title: g.title, checks: [], adds: [], hint: '', story: '', steps: '',
      pname: '🎮 ' + g.title + '（' + g.seat + ' 號 ' + g.name + '）', start: () => JSON.parse(g.code) };
  }
  async function refresh() { const r = await ACCT.call('games', {}); if (r.ok) data = r; return r; }
  const tname = (id) => { const t = LV.track(id); return t.icon + ' ' + t.name; };
  const badge = (st) => (st === 'approved' ? '<span class="pill ok">已公開</span>' : st === 'pending' ? '<span class="pill">等老師審核</span>' : '<span class="pill bad">被退回</span>');
  async function open(tab) {
    const r = await refresh();
    if (!r.ok) { toast(r.error); return; }
    const mine = data.games.filter((g) => g.mine), pub = data.games.filter((g) => g.status === 'approved');
    const tracks = LV.TRACKS.map((t) => {
      const done = NET.clearedIn(ACCT.A.me, t.id), ok = data.canMake.indexOf(t.id) >= 0, g = mine.find((x) => x.track === t.id);
      return '<div class="mkRow"><span>' + t.icon + ' <b>' + esc(t.name) + '</b><small>' + done + ' / ' + t.levels.length + ' 關</small></span>' +
        (g ? '<span class="mkG">「' + esc(g.title) + '」' + badge(g.status) + (g.reason ? '<small>老師說：' + esc(g.reason) + '</small>' : '') + '</span>' : '<span></span>') +
        '<button class="mbtn' + (ok ? ' primary' : '') + '" data-make="' + t.id + '"' + (ok ? '' : ' disabled') + '>' + (ok ? (g ? '✏ 繼續修改' : '🎨 開始創作') : '🔒 ' + (t.levels.length - done) + ' 關後解鎖') + '</button></div>';
    }).join('');
    const cards = pub.length ? pub.map((g) => '<div class="gCard"><div class="gIco">' + LV.track(g.track).icon + '</div><div class="gInfo"><b>' + esc(g.title) + '</b><small>' + g.seat + ' 號 ' + esc(g.name) + '・' + tname(g.track) + '</small><p>' + esc(g.desc || '') + '</p></div>' +
      '<div class="gAct"><span>▶ ' + g.plays + '　❤ ' + g.likes + '</span><button class="mbtn primary" data-play="' + g.gid + '"' + (data.canPlay || g.mine ? '' : ' disabled') + '>▶ 遊玩</button></div></div>').join('') : '<p class="note">還沒有公開的遊戲。成為第一個發佈遊戲的人吧！</p>';
    UI.modal(UI.titled('🎨 創作工坊 ＆ 🎮 遊戲廣場',
      '<div class="pzTabs"><button data-pt="plaza" class="' + (tab !== 'make' ? 'on' : '') + '">🎮 遊戲廣場</button><button data-pt="make" class="' + (tab === 'make' ? 'on' : '') + '">🎨 我的創作</button></div>' +
      '<div class="pzBody" id="pzPlaza"' + (tab === 'make' ? ' hidden' : '') + '>' + (data.canPlay ? '' : '<p class="pzLock">🔒 任一條路線 40 關全部過關，就能玩同學做的遊戲。</p>') + cards + '</div>' +
      '<div class="pzBody" id="pzMake"' + (tab === 'make' ? '' : ' hidden') + '><p class="note" style="margin-top:0">一條路線 40 關全部過關，就能用這條路線學過的<b>所有積木</b>做自己的遊戲。做好後按「發佈」，老師審核通過就會出現在遊戲廣場。</p>' + tracks + '</div>'), { wide: true });
    document.querySelectorAll('[data-pt]').forEach((b) => b.onclick = () => { document.querySelectorAll('[data-pt]').forEach((x) => x.classList.toggle('on', x === b)); $('pzPlaza').hidden = b.dataset.pt !== 'plaza'; $('pzMake').hidden = b.dataset.pt !== 'make'; });
    document.querySelectorAll('[data-make]').forEach((b) => b.onclick = () => { UI.closeModal(); startWorkshop(b.dataset.make); });
    document.querySelectorAll('[data-play]').forEach((b) => b.onclick = () => play(b.dataset.play));
  }
  function startWorkshop(trackId) {
    const L = workshop(trackId), mine = data.games.find((g) => g.mine && g.track === trackId);
    // the first time, start from the student's published game (if any)
    if (mine && !ACCT.getCode(L.id)) { refreshCode(mine.gid, L); return; }
    UI.loadLevel(L);
  }
  async function refreshCode(gid, L) {
    const r = await ACCT.call('game', { gid });
    if (r.ok && r.game && r.game.code) { try { const json = JSON.parse(r.game.code); L.start = () => json; UI.loadLevel(L, true); return; } catch (e) { /* */ } }
    UI.loadLevel(L);
  }
  async function play(gid) {
    const r = await ACCT.call('game', { gid });
    if (!r.ok) { toast(r.error); AU.sfx('deny'); return; }
    UI.closeModal();
    UI.loadLevel(gameLevel(r.game), true);
    toast('開始玩「' + r.game.title + '」！也可以看看同學的積木是怎麼寫的。', 3500);
  }
  // mission card for the two special levels
  function card(l) {
    const el2 = $('mission');
    if (l.special === 'workshop') {
      const d = (() => { try { return JSON.parse(STORE.get(draftKey(l.track.id)) || '{}'); } catch (e) { return {}; } })();
      const mine = data.games.find((g) => g.mine && g.track === l.track.id);
      el2.innerHTML = '<div class="mhead"><small>' + l.track.icon + ' ' + esc(l.track.name) + '・全破獎勵</small><h2>🎨 創作工坊</h2></div><div class="mbody">' +
        '<p>工具箱裡有這條路線 40 關學過的<b>所有積木</b>。做一個你自己的遊戲吧！程式會自動儲存。</p>' +
        '<div class="field"><label>遊戲名稱</label><input id="wsTitle" maxlength="20" value="' + esc(d.title || (mine && mine.title) || '') + '" placeholder="例如：史萊姆大逃亡"></div>' +
        '<div class="field"><label>玩法說明（給同學看）</label><textarea id="wsDesc" maxlength="120" rows="3" placeholder="怎麼玩？按哪些按鍵？">' + esc(d.desc || (mine && mine.desc) || '') + '</textarea></div>' +
        (mine ? '<p class="note">目前狀態：' + badge(mine.status) + (mine.reason ? '　老師說：' + esc(mine.reason) : '') + '<br>再發佈一次會覆蓋舊版本，並重新送給老師審核。</p>' : '') +
        '<div class="mrow"><button class="mbtn" id="wsBack">◀ 回到遊戲廣場</button><button class="mbtn primary" id="wsPub">📤 發佈給老師審核</button></div></div>';
      const save = () => STORE.set(draftKey(l.track.id), JSON.stringify({ title: $('wsTitle').value, desc: $('wsDesc').value }));
      $('wsTitle').oninput = save; $('wsDesc').oninput = save;
      $('wsBack').onclick = () => open('make');
      $('wsPub').onclick = async () => {
        const code = JSON.stringify(Blockly.serialization.workspaces.save(UI.ws));
        const r = await ACCT.call('publish', { track: l.track.id, title: $('wsTitle').value, desc: $('wsDesc').value, code });
        if (!r.ok) { toast(r.error); AU.sfx('deny'); return; }
        AU.sfx('powerUp'); toast('已送給老師審核！通過後就會出現在遊戲廣場。', 3500);
        await refresh(); card(l);
      };
      return;
    }
    const g = l.game;
    el2.innerHTML = '<div class="mhead"><small>🎮 遊戲廣場・' + tname(g.track) + '</small><h2>' + esc(g.title) + '</h2></div><div class="mbody">' +
      '<p><b>' + g.seat + ' 號 ' + esc(g.name) + '</b> 做的遊戲。</p>' + (g.desc ? '<p>' + esc(g.desc) + '</p>' : '') +
      '<p class="note">右邊就是這個遊戲的積木，可以研究同學是怎麼做的（這裡的修改不會儲存）。</p>' +
      '<div class="mrow"><button class="mbtn" id="gBack">◀ 遊戲廣場</button>' + (g.mine ? '' : '<button class="mbtn' + (g.liked ? ' primary' : '') + '" id="gLike">' + (g.liked ? '❤ 已按讚' : '🤍 按讚') + '（' + g.likes + '）</button>') + '</div></div>';
    $('gBack').onclick = () => open('plaza');
    if ($('gLike')) $('gLike').onclick = async () => { const r = await ACCT.call('like', { gid: g.gid }); if (r.ok) { Object.assign(g, r.game); AU.sfx('coin'); card(l); } else toast(r.error); };
  }
  return { open, card, workshop, gameLevel, refresh };
})();
