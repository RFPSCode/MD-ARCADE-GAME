// Tower-defence rules data: map, 8 towers (attack, support and economy, each with a two-way specialisation
// at Lv4), 10 enemy types with abilities, and 20 hand-made waves (wave 10 mini-boss, wave 20 魔王).
// Everything between the shared markers is copied into backend/Code.gs, so the server resolves a wave
// with exactly the same numbers the student's screen animates.
const TDD = (() => {
  /* @shared-begin (copied into backend/Code.gs by tools/build.py) */
  const COLS = 20, ROWS = 12, TPS = 30; // ticks per second
  // One map per track (theme + path). Waypoints are tile centres; enemies enter at the left (x = -1) and attack the
  // base at the last waypoint. All paths are about the same length (37–39 tiles) so the waves stay balanced.
  const MAP_DEFS = {
    topdown: { name: '翠綠森林', theme: 'forest', WAY: [[-1, 2], [4, 2], [4, 9], [9, 9], [9, 3], [15, 3], [15, 9], [19, 9]] },
    shooter: { name: '星光月球', theme: 'space', WAY: [[-1, 9], [3, 9], [3, 2], [8, 2], [8, 8], [13, 8], [13, 3], [19, 3]] },
    sideshoot: { name: '珊瑚海灣', theme: 'ocean', WAY: [[-1, 5], [5, 5], [5, 1], [11, 1], [11, 10], [16, 10], [16, 6], [19, 6]] },
    platform: { name: '糖果火山', theme: 'volcano', WAY: [[-1, 1], [2, 1], [2, 6], [7, 6], [7, 10], [13, 10], [13, 4], [17, 4], [17, 8], [19, 8]] },
  };
  function mkMap(id) {
    const D = MAP_DEFS[id] || MAP_DEFS.topdown, WAY = D.WAY, last = WAY[WAY.length - 1], BASE = { x: last[0], y: last[1] };
    const SEG = []; let LEN = 0;
    for (let i = 0; i < WAY.length - 1; i++) {
      const ax = WAY[i][0], ay = WAY[i][1], bx = WAY[i + 1][0], by = WAY[i + 1][1], l = Math.abs(bx - ax) + Math.abs(by - ay);
      SEG.push({ ax, ay, bx, by, l, s: LEN }); LEN += l;
    }
    const PATH = new Set();
    SEG.forEach((g) => { for (let k = 0; k <= g.l; k++) { const x = g.ax + Math.sign(g.bx - g.ax) * k, y = g.ay + Math.sign(g.by - g.ay) * k; if (x >= 0) PATH.add(x + ',' + y); } });
    const buildable = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !PATH.has(x + ',' + y) && !(x === BASE.x && y === BASE.y) && !(x === BASE.x && y === BASE.y - 1);
    function posAt(d) {
      if (d <= 0) return { x: WAY[0][0] + d, y: WAY[0][1] };
      for (const g of SEG) if (d <= g.s + g.l) { const k = (d - g.s) / g.l; return { x: g.ax + (g.bx - g.ax) * k, y: g.ay + (g.by - g.ay) * k }; }
      return { x: BASE.x, y: BASE.y };
    }
    return { id: MAP_DEFS[id] ? id : 'topdown', name: D.name, theme: D.theme, WAY, BASE, SEG, LEN, PATH, buildable, posAt };
  }
  const MAPS = {};
  Object.keys(MAP_DEFS).forEach((k) => { MAPS[k] = mkMap(k); });
  const map = (id) => MAPS[id] || MAPS.topdown;
  const { WAY, BASE, LEN, PATH, buildable, posAt } = MAPS.topdown; // defaults (first track)
  // ---- towers ----
  // kind: single | splash | aura | beam | chain | mortar | buff | econ
  // lv[0..2] = Lv1..Lv3; br.A / br.B = the two Lv4 specialisations. armor = damage multiplier against armoured enemies.
  // Game design (遊戲總監):
  //  * 4 attack towers from the start, each with a clear job: 弓箭塔 (fast single target), 加農砲 (area blast),
  //    冰霜塔 (slow / freeze control), 毒菇塔 (poison damage over time — ignores armour). 5 more unlock with progress.
  //  * Every tower: Lv1 → at Lv2 the student picks one of two paths (A / B), then Lv3 and Lv4 on that path.
  //    Paths are real choices (more targets vs bigger hits, control vs damage) — never "A is just better".
  //  * Counters, so every wave is a small puzzle: 鐵甲 ← 加農/狙擊/雷射/毒; 隱形 ← 雷射/魔法/狙擊/鷹眼旗;
  //    快 ← 冰霜; 補血 ← 集火/毒; 護盾 ← 高傷害單發; 魔王 ← 聚能射線/易傷/毒.
  //  stats: r 射程 (tiles) · dmg 攻擊力 · cd 攻擊間隔 (s) · splash 爆炸半徑 · slow 減速 (+slowT 秒) · freeze 凍結機率 (+freezeT)
  //         burn/poison 每秒傷害 (+burnT/poisonT 秒) · stun 暈眩秒數 · vuln 易傷 · chain 連鎖數 · armor 對鐵甲的傷害倍率 · see 看見隱形
  const TSTAT = {
    archer: { price: 50, unlock: 0, kind: 'single', armor: 0.35,
      base: { r: 2.8, dmg: 3, cd: 0.5 },
      path: {
        A: [{ r: 2.9, dmg: 3, cd: 0.36 }, { r: 3.0, dmg: 4, cd: 0.26 }, { r: 3.2, dmg: 5, cd: 0.15 }],
        B: [{ r: 3.8, dmg: 9, cd: 0.95, armor: 0.7 }, { r: 4.6, dmg: 16, cd: 1.1, armor: 1, see: true }, { r: 5.5, dmg: 30, cd: 1.25, armor: 1, see: true }] } },
    cannon: { price: 100, unlock: 0, kind: 'splash', armor: 1,
      base: { r: 2.4, dmg: 5, cd: 1.4, splash: 0.9 },
      path: {
        A: [{ r: 2.5, dmg: 7, cd: 1.3, splash: 1.0, burn: 3, burnT: 2 }, { r: 2.6, dmg: 10, cd: 1.2, splash: 1.2, burn: 5, burnT: 2.5 }, { r: 2.7, dmg: 14, cd: 1.1, splash: 1.45, burn: 8, burnT: 3 }],
        B: [{ r: 2.5, dmg: 9, cd: 1.3, splash: 1.0, stun: 0.3 }, { r: 2.6, dmg: 13, cd: 1.2, splash: 1.05, stun: 0.45 }, { r: 2.7, dmg: 18, cd: 1.15, splash: 1.1, stun: 0.7 }] } },
    frost: { price: 80, unlock: 0, kind: 'aura', armor: 1,
      base: { r: 2.0, dmg: 1, cd: 0.8, slow: 0.35 },
      path: {
        A: [{ r: 2.2, dmg: 1, cd: 0.8, slow: 0.45, freeze: 0.06, freezeT: 1 }, { r: 2.4, dmg: 2, cd: 0.75, slow: 0.5, freeze: 0.1, freezeT: 1.2 }, { r: 2.6, dmg: 3, cd: 0.7, slow: 0.55, freeze: 0.15, freezeT: 1.4 }],
        B: [{ r: 2.3, dmg: 1, cd: 0.8, slow: 0.4, vuln: 0.15 }, { r: 2.6, dmg: 1, cd: 0.75, slow: 0.45, vuln: 0.25 }, { r: 3.0, dmg: 2, cd: 0.7, slow: 0.5, vuln: 0.35 }] } },
    poison: { price: 70, unlock: 0, kind: 'splash', armor: 1,
      base: { r: 2.6, dmg: 1, cd: 1.2, splash: 0.8, poison: 2.5, poisonT: 3 },
      path: {
        A: [{ r: 2.7, dmg: 1, cd: 1.15, splash: 0.85, poison: 4, poisonT: 3.5 }, { r: 2.8, dmg: 2, cd: 1.1, splash: 0.95, poison: 6.5, poisonT: 4 }, { r: 3.0, dmg: 2, cd: 1.0, splash: 1.1, poison: 10, poisonT: 5 }],
        B: [{ r: 2.7, dmg: 1, cd: 1.15, splash: 1.0, poison: 3, poisonT: 3, vuln: 0.1 }, { r: 2.8, dmg: 2, cd: 1.1, splash: 1.2, poison: 4, poisonT: 3, vuln: 0.2 }, { r: 3.0, dmg: 2, cd: 1.0, splash: 1.5, poison: 5.5, poisonT: 3.5, vuln: 0.3 }] } },
    banner: { price: 130, unlock: 2, kind: 'buff', armor: 1,
      base: { r: 2.2, rate: 0.15, dmgUp: 0.1 },
      path: {
        A: [{ r: 2.3, rate: 0.22, dmgUp: 0.12 }, { r: 2.5, rate: 0.3, dmgUp: 0.15 }, { r: 2.8, rate: 0.4, dmgUp: 0.2 }],
        B: [{ r: 2.4, rate: 0.15, dmgUp: 0.15, rangeUp: 0.12 }, { r: 2.6, rate: 0.18, dmgUp: 0.2, rangeUp: 0.18, see: true }, { r: 2.8, rate: 0.2, dmgUp: 0.25, rangeUp: 0.25, see: true }] } },
    laser: { price: 170, unlock: 3, kind: 'beam', armor: 1, see: true,
      base: { r: 3.6, dmg: 10, cd: 1.1 },
      path: {
        A: [{ r: 3.9, dmg: 15, cd: 1.0, pierce: true }, { r: 4.2, dmg: 20, cd: 0.9, pierce: true }, { r: 4.5, dmg: 28, cd: 0.8, pierce: true }],
        B: [{ r: 3.7, dmg: 2, cd: 0.12, ramp: 0.5, rampMax: 10 }, { r: 3.8, dmg: 2, cd: 0.1, ramp: 0.8, rampMax: 15 }, { r: 3.9, dmg: 3, cd: 0.1, ramp: 1, rampMax: 22 }] } },
    magic: { price: 180, unlock: 4, kind: 'chain', armor: 0.8, see: true,
      base: { r: 2.8, dmg: 4, cd: 0.9, chain: 3 },
      path: {
        A: [{ r: 3.0, dmg: 5, cd: 0.8, chain: 5 }, { r: 3.2, dmg: 7, cd: 0.72, chain: 7 }, { r: 3.4, dmg: 9, cd: 0.65, chain: 9 }],
        B: [{ r: 3.0, dmg: 5, cd: 0.85, chain: 3, poison: 3, poisonT: 3 }, { r: 3.1, dmg: 6, cd: 0.8, chain: 4, poison: 4.5, poisonT: 3.5 }, { r: 3.3, dmg: 7, cd: 0.7, chain: 5, poison: 6, poisonT: 4 }] } },
    mine: { price: 110, unlock: 5, kind: 'econ', armor: 1,
      base: { gold: 15 },
      path: { A: [{ gold: 28 }, { gold: 45 }, { gold: 75 }], B: [{ gold: 20, heal: 1 }, { gold: 25, heal: 2 }, { gold: 30, heal: 3 }] } },
    mortar: { price: 200, unlock: 6, kind: 'mortar', armor: 1,
      base: { r: 6.5, minR: 1.5, dmg: 10, cd: 2.6, splash: 1.2 },
      path: {
        A: [{ r: 6.5, minR: 1.5, dmg: 20, cd: 2.6, splash: 1.3 }, { r: 7, minR: 1.5, dmg: 34, cd: 2.6, splash: 1.45 }, { r: 7, minR: 1.5, dmg: 52, cd: 2.6, splash: 1.6 }],
        B: [{ r: 6.5, minR: 1.5, dmg: 11, cd: 2.4, splash: 1.1, shells: 2 }, { r: 7, minR: 1.5, dmg: 15, cd: 2.3, splash: 1.1, shells: 3 }, { r: 7, minR: 1.5, dmg: 20, cd: 2.2, splash: 1.15, shells: 3 }] } },
  };
  // upgrade prices: Lv2 (choose a path), Lv3, Lv4
  Object.keys(TSTAT).forEach((k) => { const p = TSTAT[k].price; TSTAT[k].up = [0, Math.round(p * 0.7), Math.round(p * 1.1), Math.round(p * 1.8)]; });
  // stats of a tower: lvl 1 = base; lvl 2..4 follow the chosen path (br = 'A' | 'B')
  function statsOf(type, lvl, br) {
    const T = TSTAT[type] || TSTAT.archer;
    const b = lvl >= 2 ? T.path[br === 'B' ? 'B' : 'A'][Math.min(4, lvl) - 2] : T.base;
    return Object.assign({ armor: T.armor, see: !!T.see, kind: T.kind }, b);
  }
  // ---- enemies ----
  const ESTAT = {
    slime: { hp: 10, spd: 1.2, dmg: 1 },
    bat: { hp: 6, spd: 2.3, dmg: 1, fly: true },
    runner: { hp: 9, spd: 3.0, dmg: 1 },
    beetle: { hp: 30, spd: 0.85, dmg: 2, armored: true },
    ghost: { hp: 14, spd: 1.6, dmg: 1, ghost: true },
    healer: { hp: 22, spd: 1.0, dmg: 1, heal: 0.12, healR: 1.6, healCd: 2 },
    splitter: { hp: 26, spd: 1.0, dmg: 2, split: 2 },
    knight: { hp: 20, spd: 1.0, dmg: 2, shield: 26 },
    golem: { hp: 700, spd: 0.5, dmg: 8, armored: true, boss: true, resist: 0.5 },
    king: { hp: 2500, spd: 0.55, dmg: 15, boss: true, resist: 0.3, summon: 'bat', summonCd: 5, enrage: 0.5 },
  };
  // 魔王難易度 (set by the teacher): scales every wave's health and the two bosses.
  const BOSS = {
    easy: { name: '簡單', mult: 0.75 }, normal: { name: '普通', mult: 1 },
    hard: { name: '困難', mult: 1.3 }, hell: { name: '地獄', mult: 1.7 },
  };
  const WAVES = 20, BASE_HP = 20, MAX_TOWERS = 16;
  // wave plans: [kind, count] groups, interleaved when spawning
  const PLAN = [
    [['slime', 8]], [['slime', 10], ['bat', 3]], [['slime', 8], ['bat', 6]], [['beetle', 2], ['slime', 8]], [['runner', 6], ['slime', 8]],
    [['ghost', 4], ['slime', 8], ['bat', 4]], [['beetle', 3], ['bat', 8]], [['healer', 2], ['slime', 12], ['beetle', 2]], [['splitter', 4], ['runner', 6]], [['slime', 10], ['golem', 1]],
    [['knight', 5], ['bat', 8]], [['ghost', 6], ['runner', 8]], [['healer', 3], ['beetle', 6], ['slime', 8]], [['splitter', 6], ['knight', 4]], [['runner', 12], ['bat', 10]],
    [['ghost', 8], ['healer', 3], ['beetle', 4]], [['knight', 8], ['splitter', 5]], [['beetle', 10], ['healer', 4], ['runner', 8]], [['slime', 6], ['bat', 6], ['beetle', 4], ['ghost', 4], ['knight', 4], ['splitter', 4]], [['knight', 4], ['ghost', 4], ['king', 1]],
  ];
  const hpScale = (n) => 1 + 0.06 * (n - 1) + 0.036 * (n - 1) * (n - 1);
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function waveSched(n, bossKey, seed) {
    n = Math.max(1, Math.min(WAVES, n | 0)); const B = BOSS[bossKey] || BOSS.normal;
    const R = rng((seed || 1) * 7919 + n * 31);
    const bag = [];
    PLAN[n - 1].forEach((g) => { for (let i = 0; i < g[1]; i++) bag.push(g[0]); });
    // shuffle normal enemies, bosses always come last
    const normal = bag.filter((k) => !ESTAT[k].boss), bosses = bag.filter((k) => ESTAT[k].boss);
    for (let i = normal.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const t = normal[i]; normal[i] = normal[j]; normal[j] = t; }
    const list = []; let at = TPS;
    normal.concat(bosses).forEach((k) => {
      const E = ESTAT[k], m = (E.boss ? 1 : hpScale(n)) * B.mult;
      list.push({ k, at: Math.round(at), hp: Math.max(1, Math.round(E.hp * m)), shield: E.shield ? Math.round(E.shield * m) : 0, dmg: E.dmg, boss: !!E.boss });
      at += TPS * (E.boss ? 2.5 : E.spd >= 2.3 ? 0.45 : 0.8);
    });
    return { n, list, total: list.reduce((a, e) => a + e.hp + e.shield, 0), boss: bosses.length ? bosses[0] : null };
  }
  // selling refunds 80% of everything spent on the tower (price + upgrades)
  const SELL_RATE = 0.8;
  const sellValue = (t) => Math.floor((t.spent || 0) * SELL_RATE);
  /* @shared-end */

  // ---- names, roles and descriptions (browser only) ----
  // br.X = [path name, what the path is for, [Lv2, Lv3, Lv4 names]]
  const LOOK = {
    archer: { name: '弓箭塔', color: '#c98a3c', role: '單體・射速快', desc: '便宜又射得快的基本塔，打鐵甲怪效果差。', br: { A: ['連弩', '射速越來越快，近距離火力壓制小怪。', ['雙弩手', '三連弩', '連弩大師']], B: ['狙擊', '射程超遠、一發很痛，之後無視鐵甲、看得見隱形。', ['長弓手', '神射手', '鷹眼狙擊']] } },
    cannon: { name: '加農砲', color: '#6d5a8a', role: '群體・爆炸', desc: '砲彈落地爆炸，傷害一整圈的敵人，鐵甲也怕它。', br: { A: ['燃燒', '爆炸範圍變大，敵人會持續燃燒扣血。', ['火藥砲', '燃燒彈', '烈焰砲']], B: ['震撼', '每一發都讓敵人暈眩，原地停住。', ['重砲', '震撼彈', '雷霆砲']] } },
    frost: { name: '冰霜塔', color: '#3fb6d8', role: '範圍・減速', desc: '範圍內所有敵人變慢，還會受到一點寒冷傷害。', br: { A: ['冰封', '有機率把敵人整個凍住，完全不能動。', ['寒冰', '冰封', '永凍結界']], B: ['寒霜', '範圍更大，被冰到的敵人受到的傷害增加。', ['霜印', '寒霜印記', '極地風暴']] } },
    poison: { name: '毒菇塔', color: '#6abf3a', role: '群體・中毒', desc: '噴出毒孢子，敵人中毒後持續扣血；毒傷無視鐵甲，越硬的怪越怕它。', br: { A: ['劇毒', '毒越來越強、持續越久，專門磨死血厚的怪。', ['毒菇', '劇毒菇', '瘟疫菇']], B: ['腐蝕', '毒霧範圍很大，還讓敵人受到的傷害增加。', ['腐蝕孢子', '酸霧', '腐蝕風暴']] } },
    banner: { name: '戰鼓塔', color: '#e0503a', role: '輔助・強化友軍', desc: '不會攻擊，但讓附近的塔射得更快、打得更痛。', br: { A: ['戰歌', '附近的塔攻速大幅提升。', ['軍鼓', '戰歌', '凱旋戰歌']], B: ['鷹眼旗', '附近的塔射程變遠，之後還能看見隱形幽靈。', ['號角', '鷹眼旗', '王者軍旗']] } },
    laser: { name: '雷射塔', color: '#2f7cf0', role: '單體・穿甲', desc: '射程遠、傷害高，無視鐵甲，看得見隱形幽靈。', br: { A: ['穿透', '光束打穿一整排敵人。', ['光束', '穿透光束', '極光砲']], B: ['聚能', '持續照射同一個敵人，傷害越來越高，專打魔王。', ['聚光', '聚能射線', '太陽射線']] } },
    magic: { name: '魔法塔', color: '#9b4dd6', role: '群體・連鎖', desc: '閃電在敵人之間彈跳，看得見隱形幽靈。', br: { A: ['雷暴', '連鎖的敵人越來越多。', ['雷擊', '雷暴', '天雷']], B: ['毒雷', '被閃電打到的敵人會中毒。', ['毒電', '毒霧閃電', '瘟疫風暴']] } },
    mine: { name: '金礦', color: '#e8b53a', role: '經濟', desc: '每守住一波就產出金幣。', br: { A: ['富礦', '產出的金幣越來越多。', ['礦坑', '金礦脈', '黃金礦山']], B: ['工坊', '少一點金幣，但每波修好基地的血。', ['修理棚', '修理工坊', '城堡工匠']] } },
    mortar: { name: '迫擊砲', color: '#5d7a4a', role: '群體・超遠程', desc: '射程覆蓋大半張地圖，砲彈飛行後爆炸；太近的敵人打不到。', br: { A: ['重砲', '一發超大傷害、大爆炸。', ['重型砲', '攻城砲', '末日砲']], B: ['集束', '一次落下好幾發砲彈。', ['雙發砲', '集束砲', '流星雨']] } },
  };
  // the stat sheet shown to students (label, value) for a tower level
  function statRows(type, lvl, br) {
    const S = statsOf(type, lvl, br), out = [];
    const kindName = { single: '單體', splash: '群體（爆炸）', aura: '範圍（光環）', beam: S.pierce ? '直線穿透' : '單體（光束）', chain: '連鎖 ' + (S.chain || 0) + ' 個', mortar: '群體（遠程砲彈）', buff: '輔助', econ: '經濟' }[S.kind];
    if (S.kind === 'econ') { out.push(['每波金幣', S.gold]); if (S.heal) out.push(['每波修理', S.heal + ' 血']); return out; }
    if (S.kind === 'buff') { out.push(['光環範圍', S.r.toFixed(1) + ' 格'], ['友軍攻速', '+' + Math.round(S.rate * 100) + '%'], ['友軍傷害', '+' + Math.round(S.dmgUp * 100) + '%']); if (S.rangeUp) out.push(['友軍射程', '+' + Math.round(S.rangeUp * 100) + '%']); if (S.see) out.push(['特性', '友軍看見隱形']); return out; }
    out.push(['攻擊方式', kindName], ['射程', S.r.toFixed(1) + ' 格' + (S.minR ? '（' + S.minR + ' 格內打不到）' : '')]);
    out.push(['攻擊力', S.ramp ? S.dmg + ' → ' + (S.dmg + S.rampMax) + '（越照越痛）' : S.dmg + (S.shells ? ' × ' + S.shells + ' 發' : '')]);
    if (S.cd) out.push(['攻擊速度', (1 / S.cd).toFixed(1) + ' 次/秒']);
    if (S.splash) out.push(['爆炸範圍', S.splash.toFixed(1) + ' 格']);
    if (S.slow) out.push(['減速', Math.round(S.slow * 100) + '%']);
    if (S.freeze) out.push(['結冰', Math.round(S.freeze * 100) + '% 機率凍 ' + S.freezeT + ' 秒']);
    if (S.poison) out.push(['中毒', S.poison + '/秒 × ' + S.poisonT + ' 秒（無視鐵甲）']);
    if (S.burn) out.push(['燃燒', S.burn + '/秒 × ' + S.burnT + ' 秒']);
    if (S.stun) out.push(['暈眩', S.stun + ' 秒']);
    if (S.vuln) out.push(['易傷', '受到傷害 +' + Math.round(S.vuln * 100) + '%']);
    const tags = [];
    if (S.armor >= 1) tags.push('打鐵甲不減傷'); else if (S.armor < 0.5) tags.push('打鐵甲很弱');
    if (S.see) tags.push('看見隱形');
    if (tags.length) out.push(['特性', tags.join('、')]);
    return out;
  }
  // 0..1 scores for the shop bars: 射程 / 攻擊力 (damage per second) / 範圍 / 控制
  function bars(type, lvl, br) {
    const S = statsOf(type, lvl, br);
    if (S.kind === 'econ' || S.kind === 'buff') return null;
    const dps = S.ramp ? (S.dmg + S.rampMax * 0.6) / S.cd : (S.dmg * (S.shells || 1) / (S.cd || 1)) + (S.poison || 0) * 0.8 + (S.burn || 0) * 0.8;
    const area = S.kind === 'splash' || S.kind === 'mortar' ? 0.3 + (S.splash || 0) * 0.4 : S.kind === 'aura' ? 0.6 : S.kind === 'chain' ? 0.25 + (S.chain || 0) * 0.07 : S.pierce ? 0.55 : 0.1;
    const ctl = Math.min(1, (S.slow || 0) * 1.3 + (S.freeze || 0) * 3 + (S.stun || 0) * 0.9 + (S.vuln || 0) * 1.5);
    return { r: Math.min(1, S.r / 7), dps: Math.min(1, dps / 40), area: Math.min(1, area), ctl };
  }
  const TOWERS = {};
  Object.keys(TSTAT).forEach((k) => { TOWERS[k] = Object.assign({}, TSTAT[k], LOOK[k]); });
  const TOWER_ORDER = ['archer', 'cannon', 'frost', 'poison', 'banner', 'laser', 'magic', 'mine', 'mortar'];
  const ENAMES = {
    slime: ['史萊姆', '最普通的敵人。'], bat: ['蝙蝠', '飛得很快。'], runner: ['疾風狼', '速度超快，血很少。用冰霜塔讓牠慢下來。'], beetle: ['鐵甲蟲', '鐵甲：弓箭和魔法打不太痛，用加農砲、毒菇、雷射或狙擊。'],
    ghost: ['隱形幽靈', '只有雷射、魔法、狙擊，或在鷹眼旗旁的塔看得見。'], healer: ['蘑菇祭司', '每 2 秒幫附近的敵人回血，先打它！中毒可以壓過補血。'], splitter: ['分裂史萊姆', '被打倒時分裂成 2 隻小史萊姆。'],
    knight: ['盾衛', '藍色護盾要先打破才會扣血。'], golem: ['岩石巨人', '第 10 波的中魔王：很硬，減速和暈眩只有一半效果。'], king: ['魔王', '第 20 波：會召喚蝙蝠，血量剩一半時暴怒加速！'],
  };
  const ENEMIES = {};
  Object.keys(ESTAT).forEach((k) => { ENEMIES[k] = Object.assign({ name: ENAMES[k][0], desc: ENAMES[k][1] }, ESTAT[k]); });
  const TARGETS = [['first', '最前面'], ['strong', '血最多'], ['close', '最近']];
  return { statRows, bars, MAPS, map, SELL_RATE, sellValue, COLS, ROWS, TPS, WAY, BASE, LEN, PATH, posAt, buildable, TSTAT, ESTAT, TOWERS, TOWER_ORDER, ENEMIES, BOSS, WAVES, BASE_HP, MAX_TOWERS, PLAN, waveSched, statsOf, rng, TARGETS };
})();
