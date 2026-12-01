// Deterministic wave simulation (30 ticks per second). A wave is fully decided by the towers on the map,
// the wave number, the boss difficulty and a seed, so the server and the student's screen get the same
// result: the server decides, the screen replays it. Only + - * / and comparisons, fixed iteration order.
const TDS = (() => {
  /* @shared-begin (copied into backend/Code.gs by tools/build.py) */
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
  /* @shared-end */
  return { create, step, pool, runWave, economy };
})();
