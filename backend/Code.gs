/**
 * Arcade 積木學院 — 班級伺服器（Google Apps Script + 試算表）
 * 這個檔案由 tools/build.py 產生：上半部的規則直接取自前端（src/55-td-data.js、src/56-td-sim.js、src/58-td-net.js），
 * 所以伺服器和瀏覽器的規則永遠一致。要改規則請改前端原始碼再重新建置。
 */
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const TDD = (() => {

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
    const TOWER_ORDER = ['archer', 'cannon', 'frost', 'poison', 'banner', 'laser', 'magic', 'mine', 'mortar'];
  return { MAPS, map, SELL_RATE, sellValue, COLS, ROWS, TPS, LEN, PATH, posAt, buildable, TSTAT, ESTAT, BOSS, WAVES, BASE_HP, MAX_TOWERS, PLAN, waveSched, statsOf, rng, TOWER_ORDER };
})();
const TDS = (() => {

  const TPS = TDD.TPS, ESTAT = TDD.ESTAT;
  const dist2 = (a, b) => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
  // towers: [{ id, x, y, type, lvl, br, tgt }]
  function create(sched, towers, baseHp, baseMax, seed, mapId) {
    const M = TDD.map(mapId);
    const T = towers.map((t) => ({ id: t.id, x: t.x, y: t.y, type: t.type, lvl: t.lvl || 1, br: t.br || '', tgt: t.tgt || 'first', cd: 0, ramp: 0, rampOn: 0 }))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    // support towers (戰鼓塔) change the stats of their neighbours for the whole wave
    T.forEach((t) => { t.st = TDD.statsOf(t.type, t.lvl, t.br); });
    T.forEach((t) => {
      if (t.st.kind === 'buff' || t.st.kind === 'econ') return;
      let rate = 0, dmgUp = 0, rangeUp = 0, see = false;
      T.forEach((b) => {
        if (b.st.kind !== 'buff' || dist2(b, t) > b.st.r * b.st.r + 0.01) return;
        rate = Math.max(rate, b.st.rate || 0); dmgUp = Math.max(dmgUp, b.st.dmgUp || 0); rangeUp = Math.max(rangeUp, b.st.rangeUp || 0); if (b.st.see) see = true;
      });
      t.buffed = rate > 0 || see;
      t.st = Object.assign({}, t.st, { cd: t.st.cd * (1 - rate), dmg: (t.st.dmg || 0) * (1 + dmgUp), r: t.st.r * (1 + rangeUp), see: t.st.see || see });
    });
    return {
      M, tick: 0, spawns: sched.list, si: 0, enemies: [], eid: 0, total: sched.total, towers: T, pending: [],
      base: baseHp, baseMax: baseMax || baseHp, leaks: 0, killed: 0, dmgDone: 0, byTower: {}, events: [], done: false, result: null,
      rng: TDD.rng((seed || 1) * 104729 + sched.n * 13),
    };
  }
  function addEnemy(S, sp, d) {
    const E = ESTAT[sp.k];
    const e = { id: ++S.eid, k: sp.k, hp: sp.hp, max: sp.hp, shield: sp.shield || 0, shieldMax: sp.shield || 0, dmg: sp.dmg, boss: !!sp.boss, d: d || 0, spd: E.spd,
      slowUntil: -1, slow: 0, stunUntil: -1, freezeUntil: -1, burnUntil: -1, burn: 0, poisonUntil: -1, poison: 0, vulnUntil: -1, vuln: 0, healAt: S.tick + Math.round((E.healCd || 0) * TPS), summonAt: S.tick + Math.round((E.summonCd || 0) * TPS), enraged: false, x: -1, y: 2 };
    const p = S.M.posAt(e.d); e.x = p.x; e.y = p.y;
    S.enemies.push(e);
    if (e.boss) S.events.push({ t: 'boss', k: e.k });
    return e;
  }
  function kill(S, e) {
    S.killed++; S.events.push({ t: 'die', x: e.x, y: e.y, k: e.k, boss: e.boss });
    const E = ESTAT[e.k];
    if (E.split) for (let i = 0; i < E.split; i++) { const c = addEnemy(S, { k: 'slime', hp: Math.max(1, Math.round(e.max * 0.3)), dmg: 1 }, Math.max(0, e.d - 0.25 * i)); c.max = c.hp; }
  }
  // damage from a tower (or from a damage-over-time effect when tw is null)
  function hit(S, tw, e, dmg) {
    if (e.hp <= 0 || dmg <= 0) return 0;
    let d = dmg;
    if (e.vulnUntil > S.tick) d *= 1 + e.vuln;
    if (tw && ESTAT[e.k].armored) d *= tw.st.armor;
    if (e.shield > 0) { const a = Math.min(e.shield, d); e.shield -= a; d -= a; if (e.shield <= 0) S.events.push({ t: 'shield', x: e.x, y: e.y }); }
    d = Math.min(e.hp, d);
    e.hp -= d; S.dmgDone += d;
    if (tw) S.byTower[tw.id] = (S.byTower[tw.id] || 0) + d;
    if (e.hp <= 0) kill(S, e);
    return d;
  }
  const visible = (tw, e) => !ESTAT[e.k].ghost || tw.st.see;
  const resist = (e) => (ESTAT[e.k].resist || 0);
  function pick(S, tw, r2, minR2) {
    let best = null, bv = 0;
    for (const e of S.enemies) {
      if (e.hp <= 0 || e.x < 0 || !visible(tw, e)) continue;
      const dd = dist2(e, tw);
      if (dd > r2 || (minR2 && dd < minR2)) continue;
      const v = tw.tgt === 'strong' ? e.hp + e.shield : tw.tgt === 'close' ? -dd : e.d;
      if (!best || v > bv) { best = e; bv = v; }
    }
    return best;
  }
  // lasting effects carried by a hit (poison, burn, stun, vulnerability, slow, freeze)
  function applyFx(S, e, st) {
    if (e.hp <= 0) return;
    const tick = S.tick;
    if (st.burn) { e.burn = Math.max(e.burnUntil > tick ? e.burn : 0, st.burn); e.burnUntil = tick + Math.round(st.burnT * TPS); }
    if (st.poison) { e.poison = Math.max(e.poisonUntil > tick ? e.poison : 0, st.poison); e.poisonUntil = tick + Math.round(st.poisonT * TPS); }
    if (st.stun) e.stunUntil = Math.max(e.stunUntil, tick + Math.round(st.stun * TPS * (1 - resist(e))));
    if (st.vuln && st.kind !== 'aura') { e.vuln = Math.max(e.vulnUntil > tick ? e.vuln : 0, st.vuln); e.vulnUntil = tick + Math.round(2 * TPS); }
  }
  function splash(S, tw, x, y, rad, dmg, st) {
    const r2 = rad * rad;
    for (const e of S.enemies) {
      if (e.hp <= 0 || e.x < 0 || !visible(tw, e)) continue;
      if ((e.x - x) * (e.x - x) + (e.y - y) * (e.y - y) > r2) continue;
      hit(S, tw, e, dmg);
      applyFx(S, e, st);
    }
  }
  function step(S) {
    if (S.done) return;
    const tick = S.tick;
    while (S.si < S.spawns.length && S.spawns[S.si].at <= tick) addEnemy(S, S.spawns[S.si++], 0);
    // enemy abilities, damage over time, movement
    const alive = S.enemies.filter((e) => e.hp > 0);
    for (const e of alive) {
      const E = ESTAT[e.k];
      if (e.burnUntil > tick) hit(S, null, e, e.burn / TPS);
      if (e.poisonUntil > tick && e.hp > 0) hit(S, null, e, e.poison / TPS);
      if (e.hp <= 0) continue;
      if (E.heal && tick >= e.healAt) {
        e.healAt = tick + Math.round(E.healCd * TPS);
        let any = false;
        for (const o of alive) if (o.hp > 0 && o !== e && dist2(o, e) <= E.healR * E.healR && o.hp < o.max) { o.hp = Math.min(o.max, o.hp + o.max * E.heal); any = true; }
        if (any) S.events.push({ t: 'heal', x: e.x, y: e.y });
      }
      if (E.summon && tick >= e.summonAt && e.x >= 0) { e.summonAt = tick + Math.round(E.summonCd * TPS); for (let i = 0; i < 2; i++) { const b = addEnemy(S, { k: E.summon, hp: Math.round(ESTAT[E.summon].hp * 3), dmg: 1 }, Math.max(0, e.d - 0.3 - i * 0.3)); b.max = b.hp; } S.events.push({ t: 'summon', x: e.x, y: e.y }); }
      if (E.enrage && !e.enraged && e.hp < e.max * E.enrage) { e.enraged = true; S.events.push({ t: 'enrage', x: e.x, y: e.y }); }
      let f = 1;
      if (e.stunUntil > tick || e.freezeUntil > tick) f = 0;
      else if (e.slowUntil > tick) f = 1 - e.slow * (1 - resist(e));
      if (e.enraged) f *= 1.5;
      e.d += e.spd * f / TPS;
      const p = S.M.posAt(e.d); e.x = p.x; e.y = p.y;
      if (e.d >= S.M.LEN) { e.hp = 0; S.leaks += e.dmg; S.base -= e.dmg; S.events.push({ t: 'leak', k: e.k, dmg: e.dmg }); }
    }
    // mortar shells landing
    for (let i = S.pending.length - 1; i >= 0; i--) {
      const p = S.pending[i];
      if (p.at > tick) continue;
      S.pending.splice(i, 1);
      const tw = S.towers.find((t) => t.id === p.id);
      if (tw) { splash(S, tw, p.x, p.y, p.r, p.dmg, tw.st); S.events.push({ t: 'boom', id: tw.id, x: p.x, y: p.y, r: p.r, big: true }); }
    }
    // towers
    for (const tw of S.towers) {
      const st = tw.st;
      if (st.kind === 'buff' || st.kind === 'econ') continue;
      if (tw.cd > 0) { tw.cd--; continue; }
      const r2 = st.r * st.r;
      if (st.kind === 'aura') {
        let any = false;
        for (const e of S.enemies) {
          if (e.hp <= 0 || e.x < 0 || dist2(e, tw) > r2) continue;
          any = true;
          const sl = st.slow * (e.boss ? 0.5 : 1);
          if (e.slowUntil <= tick || e.slow <= sl) { e.slow = sl; e.slowUntil = tick + TPS; }
          if (st.vuln) { e.vuln = st.vuln; e.vulnUntil = tick + TPS; }
          if (st.freeze && !e.boss && S.rng() < st.freeze) { e.freezeUntil = tick + Math.round(st.freezeT * TPS); S.events.push({ t: 'freeze', x: e.x, y: e.y }); }
          if (st.dmg) hit(S, tw, e, st.dmg);
        }
        if (any) { tw.cd = Math.round(st.cd * TPS); S.events.push({ t: 'ice', id: tw.id }); }
        continue;
      }
      const best = pick(S, tw, r2, st.minR ? st.minR * st.minR : 0);
      if (!best) { tw.rampOn = 0; continue; }
      tw.cd = Math.max(1, Math.round(st.cd * TPS));
      if (st.kind === 'splash') {
        splash(S, tw, best.x, best.y, st.splash, st.dmg, st);
        S.events.push({ t: 'boom', id: tw.id, x: best.x, y: best.y, r: st.splash, burn: !!st.burn, stun: !!st.stun, poison: !!st.poison, spore: tw.type === 'poison' });
      } else if (st.kind === 'mortar') {
        const n = st.shells || 1;
        for (let i = 0; i < n; i++) {
          const ox = n > 1 ? (i - 1) * 0.8 : 0;
          S.pending.push({ id: tw.id, at: tick + Math.round(0.8 * TPS), x: best.x + ox, y: best.y + (n > 1 ? (i % 2 ? 0.5 : -0.3) : 0), r: st.splash, dmg: st.dmg });
        }
        S.events.push({ t: 'shell', id: tw.id, x: best.x, y: best.y, n });
      } else if (st.kind === 'chain') {
        const chain = [best]; let cur = best;
        while (chain.length < st.chain) {
          let nx = null, nd = 2.25;
          for (const e of S.enemies) {
            if (e.hp <= 0 || e.x < 0 || chain.indexOf(e) >= 0 || !visible(tw, e)) continue;
            const d2 = dist2(e, cur);
            if (d2 < nd || (d2 === nd && nx && e.id < nx.id)) { nd = d2; nx = e; }
          }
          if (!nx) break; chain.push(nx); cur = nx;
        }
        S.events.push({ t: 'zap', id: tw.id, pts: chain.map((e) => [e.x, e.y]), poison: !!st.poison });
        chain.forEach((e) => { hit(S, tw, e, st.dmg); applyFx(S, e, st); });
      } else if (st.kind === 'beam' && st.pierce) {
        const dx = best.x - tw.x, dy = best.y - tw.y, L0 = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / L0, uy = dy / L0;
        const ex = tw.x + ux * st.r, ey = tw.y + uy * st.r;
        for (const e of S.enemies) {
          if (e.hp <= 0 || e.x < 0 || !visible(tw, e)) continue;
          const px = e.x - tw.x, py = e.y - tw.y, along = px * ux + py * uy;
          if (along < 0 || along > st.r) continue;
          const off = Math.abs(px * uy - py * ux);
          if (off <= 0.45) hit(S, tw, e, st.dmg);
        }
        S.events.push({ t: 'beam', id: tw.id, x: ex, y: ey, wide: true });
      } else if (st.kind === 'beam' && st.ramp) {
        if (tw.rampOn !== best.id) { tw.rampOn = best.id; tw.ramp = 0; }
        tw.ramp = Math.min(st.rampMax, tw.ramp + st.ramp);
        hit(S, tw, best, st.dmg + tw.ramp);
        S.events.push({ t: 'ray', id: tw.id, x: best.x, y: best.y, p: tw.ramp / st.rampMax });
      } else {
        S.events.push({ t: st.kind === 'beam' ? 'beam' : tw.type === 'archer' && tw.br === 'B' && tw.lvl >= 3 ? 'snipe' : 'arrow', id: tw.id, x: best.x, y: best.y });
        hit(S, tw, best, st.dmg); applyFx(S, best, st);
      }
    }
    if (S.tick % TPS === 0) S.enemies = S.enemies.filter((e) => e.hp > 0);
    S.tick++;
    if (S.base <= 0) { S.base = 0; S.done = true; S.result = 'lose'; }
    else if (S.si >= S.spawns.length && !S.pending.length && S.enemies.every((e) => e.hp <= 0)) { S.done = true; S.result = 'win'; }
  }
  // enemy attack still to come = HP (+ shields) of enemies alive + not yet spawned
  function pool(S) {
    let p = 0;
    for (const e of S.enemies) if (e.hp > 0) p += e.hp + e.shield;
    for (let i = S.si; i < S.spawns.length; i++) p += S.spawns[i].hp + (S.spawns[i].shield || 0);
    return p;
  }
  // gold and repairs from the economy towers after a wave that was held
  function economy(towers) {
    let gold = 0, heal = 0;
    towers.forEach((t) => { const st = TDD.statsOf(t.type, t.lvl || 1, t.br); if (st.kind === 'econ') { gold += st.gold || 0; heal += st.heal || 0; } });
    return { gold, heal };
  }
  // Fight one whole wave. hp = the base HP before the wave (damage carries over between waves).
  function runWave(towers, n, bossKey, seed, hp, baseMax, mapId) {
    const sched = TDD.waveSched(n, bossKey, seed), S = create(sched, towers, hp, baseMax, seed, mapId);
    let guard = 0;
    while (!S.done && guard++ < 30 * TPS * 60) { S.events.length = 0; step(S); }
    if (!S.done) { S.done = true; S.result = S.base > 0 ? 'win' : 'lose'; }
    return { n, result: S.result, hpBefore: hp, hpAfter: Math.max(0, Math.round(S.base)), killed: S.killed, leaks: S.leaks, ticks: S.tick, total: sched.total, byTower: S.byTower };
  }
    return { create, step, pool, runWave, economy };
})();

// ---- shared rules (from src/58-td-net.js) ----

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
