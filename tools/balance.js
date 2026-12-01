// Balance check for the personal tower defence: a simulated "student" earns the coins of each level, spends them
// on towers, upgrades and specialisations, and fights waves 1..20 (retrying a lost wave up to 2 more times with a
// little replay income). Usage: node tools/balance.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'Code.gs'), 'utf8');
const ctx = {}; vm.createContext(ctx); vm.runInContext(src + '\nthis.TDD=TDD;this.TDS=TDS;this.levelBase=levelBase;this.waveBonus=waveBonus;this.START_COINS=START_COINS;', ctx);
const { TDD, TDS } = ctx;
const T = TDD.TSTAT;
// spots ranked by how much path a 3-tile range covers
const spots = [];
const MAP = TDD.map(process.argv[2] || 'topdown'); // node tools/balance.js [topdown|shooter|sideshoot|platform]
console.log('map', MAP.id, MAP.name, 'path length', MAP.LEN);
for (let y = 0; y < TDD.ROWS; y++) for (let x = 0; x < TDD.COLS; x++) {
  if (!MAP.buildable(x, y)) continue;
  let c = 0; MAP.PATH.forEach((k) => { const [px, py] = k.split(',').map(Number); if ((px - x) ** 2 + (py - y) ** 2 <= 9) c++; });
  spots.push({ x, y, c });
}
spots.sort((a, b) => b.c - a.c);
const BR = { archer: 'B', cannon: 'A', frost: 'B', poison: 'A', banner: 'A', laser: 'B', magic: 'A', mine: 'B', mortar: 'B' };
function play(boss, income, skill) {
  let coins = ctx.START_COINS, towers = [], hp = TDD.BASE_HP, id = 0, out = [];
  const free = (pref) => { const f = spots.filter((s) => !towers.some((t) => t.x === s.x && t.y === s.y)); return skill > 0.5 ? f[0] : f[Math.min(f.length - 1, 6 + (id * 3) % 10)]; };
  for (let n = 1; n <= 20; n++) {
    coins += Math.round((ctx.levelBase('x-' + (2 * n - 1)) + ctx.levelBase('x-' + 2 * n)) * income); // 2 levels (concept + review) per wave
    const unlocked = Object.keys(T).filter((k) => T[k].unlock <= n);
    for (let g = 0; g < 60; g++) {
      const want = [];
      if (towers.length < 2) want.push('archer');
      if (n >= 7 && !towers.some((t) => t.type === 'mine') && skill > 0.5) want.push('mine');
      if (n >= 3 && towers.filter((t) => t.type === 'cannon').length < 2) want.push('cannon');
      if (n >= 3 && !towers.some((t) => t.type === 'frost')) want.push('frost');
      if (n >= 4 && towers.filter((t) => t.type === 'poison').length < (skill > 0.5 ? 2 : 1)) want.push('poison');
      if (n >= 5 && towers.filter((t) => t.type === 'laser').length < 2) want.push('laser');
      if (n >= 6 && !towers.some((t) => t.type === 'magic')) want.push('magic');
      if (n >= 4 && skill > 0.5 && !towers.some((t) => t.type === 'banner') && towers.length >= 4) want.push('banner');
      if (n >= 8 && !towers.some((t) => t.type === 'mortar')) want.push('mortar');
      const pick = want.find((k) => unlocked.includes(k) && T[k].price <= coins);
      const up = towers.filter((t) => t.lvl < 4 && t.type !== 'mine').sort((a, b) => a.lvl - b.lvl || T[b.type].price - T[a.type].price).find((t) => T[t.type].up[t.lvl] <= coins);
      if (pick && towers.length < TDD.MAX_TOWERS) { const s = free(); towers.push({ id: 'T' + String(++id).padStart(4, '0'), x: s.x, y: s.y, type: pick, lvl: 1, br: '', tgt: 'first' }); coins -= T[pick].price; continue; }
      if (up) { coins -= T[up.type].up[up.lvl]; if (up.lvl === 1) up.br = skill > 0.5 ? BR[up.type] : 'A'; up.lvl++; continue; }
      if (towers.length < TDD.MAX_TOWERS && coins >= T.archer.price && n > 12) { const s = free(); towers.push({ id: 'T' + String(++id).padStart(4, '0'), x: s.x, y: s.y, type: n >= 5 ? 'laser' : 'archer', lvl: 1, br: '', tgt: 'first' }); coins -= T[n >= 5 ? 'laser' : 'archer'].price; if (coins < 0) { towers.pop(); coins += T.laser.price; break; } continue; }
      break;
    }
    let r = TDS.runWave(towers, n, boss, 1000 + n * 7, hp, TDD.BASE_HP, MAP.id), tries = 1;
    while (r.result === 'lose' && tries < 3) { hp = TDD.BASE_HP; coins += Math.round((ctx.levelBase('x-' + (2 * n - 1)) + ctx.levelBase('x-' + 2 * n)) * 0.4); r = TDS.runWave(towers, n, boss, 1000 + n * 7 + tries, hp, TDD.BASE_HP, MAP.id); tries++; }
    if (r.result === 'win') { const ec = TDS.economy(towers); hp = Math.min(TDD.BASE_HP, r.hpAfter + ec.heal); coins += ctx.waveBonus(n) + ec.gold; } else hp = TDD.BASE_HP;
    out.push((r.result === 'win' ? '' : '✗') + r.hpAfter + (tries > 1 ? '(' + tries + ')' : ''));
    if (r.result !== 'win') break;
  }
  return out.join(' ');
}
for (const boss of ['easy', 'normal', 'hard', 'hell']) {
  console.log(boss.padEnd(7), 'good  :', play(boss, 1.5, 1));
  console.log(''.padEnd(7), 'normal:', play(boss, 1.0, 1));
  console.log(''.padEnd(7), 'weak  :', play(boss, 1.0, 0));
}
