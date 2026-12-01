// 2D tower-defence renderer (fallback when WebGL is missing, and the teacher's small class maps).
// Draws the same HD pixel art as the 3D view from a top-down angle. Pure drawing; reads sim state only.
const TDR = (() => {
  const { COLS, ROWS, TOWERS } = TDD;
  const T = 16, S = 3; // 16px tiles drawn at 3x -> 960x576
  const bgs = {};
  function bake(mapId) {
    const MP = TDD.map(mapId), PATH = MP.PATH, BASE = MP.BASE, TH = THEMES[MP.theme] || THEMES.forest;
    if (bgs[MP.id]) return bgs[MP.id];
    const bg = bgs[MP.id] = document.createElement('canvas'); bg.width = COLS * T * S; bg.height = ROWS * T * S;
    const g = bg.getContext('2d'); g.imageSmoothingEnabled = false;
    const R = TDD.rng(42);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const path = PATH.has(x + ',' + y);
      g.fillStyle = path ? TH.path[(x + y) & 1] : TH.ground[(x + y) & 1];
      g.fillRect(x * T * S, y * T * S, T * S, T * S);
      for (let k = 0; k < 6; k++) {
        const px = Math.floor(R() * 16), py = Math.floor(R() * 16);
        g.fillStyle = path ? 'rgba(120,80,40,.2)' : (R() < 0.5 ? 'rgba(255,255,220,.16)' : 'rgba(0,50,0,.18)');
        g.fillRect((x * T + px) * S, (y * T + py) * S, S, S * (path ? 1 : 2));
      }
      if (!path && MP.theme === 'forest' && R() < 0.07) g.drawImage(ART.flower(Math.floor(R() * 3)), x * T * S + 10, y * T * S + 10, 24, 24);
    }
    g.fillStyle = 'rgba(70,45,20,.35)';
    PATH.forEach((k) => { const [x, y] = k.split(',').map(Number); if (!PATH.has(x + ',' + (y + 1))) g.fillRect(x * T * S, ((y + 1) * T - 2) * S, T * S, 2 * S); });
    g.drawImage(ART.castle(), BASE.x * T * S - 12, (BASE.y - 1.6) * T * S, 72, 84);
    return bg;
  }
  const fx = [];
  const statsOf = (tw) => TDD.statsOf(tw.type, tw.lvl || 1, tw.br);
  function addEvents(S2, towersById) {
    for (const ev of S2.events) {
      const tw = ev.id !== undefined ? towersById[ev.id] : null;
      if (ev.t === 'die') fx.push({ t: 'pop', x: ev.x, y: ev.y, ttl: 12, big: ev.boss });
      else if (tw && (ev.t === 'arrow' || ev.t === 'snipe' || ev.t === 'beam' || ev.t === 'ray')) fx.push({ t: ev.t, x0: tw.x, y0: tw.y, x: ev.x, y: ev.y, ttl: ev.t === 'beam' ? 7 : ev.t === 'ray' ? 2 : 4, wide: ev.wide });
      else if (ev.t === 'boom') fx.push({ t: 'boom', x: ev.x, y: ev.y, r: ev.r, ttl: 10, c: ev.burn ? '255,110,30' : ev.stun ? '255,230,80' : '255,150,60' });
      else if (tw && ev.t === 'zap') fx.push({ t: 'zap', x0: tw.x, y0: tw.y, pts: ev.pts, ttl: 6, c: ev.poison ? '#6be86b' : '#ffe14a' });
      else if (tw && ev.t === 'ice') fx.push({ t: 'ice', x: tw.x, y: tw.y, r: statsOf(tw).r, ttl: 10 });
      else if (ev.t === 'heal') fx.push({ t: 'heal', x: ev.x, y: ev.y, ttl: 14 });
      else if (ev.t === 'leak') fx.push({ t: 'leak', ttl: 12 });
    }
    if (fx.length > 400) fx.splice(0, fx.length - 400);
  }
  const C = (v) => (v + 0.5) * T * S;
  function drawTower(g, tw, alpha) {
    const im = ART.tower(tw.type, tw.lvl || 1, tw.br);
    g.globalAlpha = alpha || 1;
    g.drawImage(im, tw.x * T * S + 0, tw.y * T * S - 22, 48, 66);
    g.globalAlpha = 1;
  }
  // view: { sim, towers, hover, sel }
  function draw(cv, v) {
    const bg = bake(v.map);
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(bg, 0, 0);
    const towers = (v.sim ? v.sim.towers : v.towers).slice().sort((a, b) => a.y - b.y);
    if (v.hover) {
      g.fillStyle = v.hover.ok ? 'rgba(255,255,255,.35)' : 'rgba(255,33,33,.35)';
      g.fillRect(v.hover.x * T * S, v.hover.y * T * S, T * S, T * S);
      if (v.hover.r) { g.beginPath(); g.arc(C(v.hover.x), C(v.hover.y), v.hover.r * T * S, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.12)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.stroke(); }
      if (v.hover.type && v.hover.ok) drawTower(g, { type: v.hover.type, x: v.hover.x, y: v.hover.y, lvl: 1 }, v.hover.pending ? 0.85 : 0.55);
    }
    for (const tw of towers) {
      const st = statsOf(tw);
      if (v.sel && v.sel === tw.id && st.r) { g.beginPath(); g.arc(C(tw.x), C(tw.y), st.r * T * S, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.14)'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    }
    const items = towers.map((tw) => ({ y: tw.y + 0.4, f: () => drawTower(g, tw) }));
    if (v.sim) for (const e of v.sim.enemies) {
      if (e.hp <= 0 || e.x < -0.5) continue;
      items.push({ y: e.y, f: () => {
        const big = e.k === 'golem' || e.k === 'king', sz = big ? 2 : 1, frame = Math.floor(v.sim.tick / 8 + e.id) % 2;
        g.globalAlpha = e.k === 'ghost' ? 0.6 : 1;
        if (e.slowUntil > v.sim.tick || e.freezeUntil > v.sim.tick) { g.fillStyle = e.freezeUntil > v.sim.tick ? 'rgba(160,240,255,.8)' : 'rgba(135,242,255,.5)'; g.beginPath(); g.ellipse(C(e.x), C(e.y) + 12 * sz, 18 * sz, 6 * sz, 0, 0, Math.PI * 2); g.fill(); }
        g.drawImage(ART.enemy(e.k, frame), C(e.x) - 24 * sz, C(e.y) - 30 * sz, 48 * sz, 48 * sz);
        g.globalAlpha = 1;
        const w = 30 * sz, k = e.hp / e.max;
        g.fillStyle = '#000'; g.fillRect(C(e.x) - w / 2 - 2, C(e.y) - 32 * sz - 6, w + 4, 7);
        g.fillStyle = k > 0.5 ? '#78dc52' : k > 0.25 ? '#fff609' : '#ff2121'; g.fillRect(C(e.x) - w / 2, C(e.y) - 32 * sz - 4, w * k, 3);
        if (e.shield > 0) { g.fillStyle = '#5aa8ff'; g.fillRect(C(e.x) - w / 2, C(e.y) - 32 * sz - 1, w * e.shield / e.shieldMax, 2); }
      } });
    }
    items.sort((a, b) => a.y - b.y).forEach((it) => it.f());
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      if (f.t === 'arrow' || f.t === 'snipe') { g.strokeStyle = f.t === 'snipe' ? '#9fe0ff' : '#fff2c8'; g.lineWidth = f.t === 'snipe' ? 3 : 2; g.beginPath(); g.moveTo(C(f.x0), C(f.y0) - 18); g.lineTo(C(f.x), C(f.y)); g.stroke(); }
      else if (f.t === 'beam' || f.t === 'ray') { g.strokeStyle = f.t === 'ray' ? 'rgba(200,90,255,.85)' : 'rgba(80,170,255,' + f.ttl / 7 + ')'; g.lineWidth = f.wide ? 10 : 6; g.beginPath(); g.moveTo(C(f.x0), C(f.y0) - 20); g.lineTo(C(f.x), C(f.y)); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
      else if (f.t === 'boom') { g.fillStyle = 'rgba(' + f.c + ',' + f.ttl / 12 + ')'; g.beginPath(); g.arc(C(f.x), C(f.y), f.r * T * S * (1.2 - f.ttl / 18), 0, Math.PI * 2); g.fill(); }
      else if (f.t === 'zap') { g.strokeStyle = f.c; g.lineWidth = 3; g.beginPath(); g.moveTo(C(f.x0), C(f.y0) - 20); f.pts.forEach(([x, y], j) => g.lineTo(C(x) + (j % 2 ? 6 : -6), C(y))); g.stroke(); }
      else if (f.t === 'ice') { g.strokeStyle = 'rgba(135,242,255,' + f.ttl / 10 + ')'; g.lineWidth = 3; g.beginPath(); g.arc(C(f.x), C(f.y), f.r * T * S * (1 - f.ttl / 14), 0, Math.PI * 2); g.stroke(); }
      else if (f.t === 'heal') { g.fillStyle = 'rgba(90,230,110,' + f.ttl / 14 + ')'; g.beginPath(); g.arc(C(f.x), C(f.y), (16 - f.ttl) * 4, 0, Math.PI * 2); g.fill(); }
      else if (f.t === 'pop') { g.fillStyle = '#fff'; const r = (12 - f.ttl) * (f.big ? 6 : 3); for (let a = 0; a < 8; a++) g.fillRect(C(f.x) + Math.cos(a) * r - 3, C(f.y) + Math.sin(a) * r - 3, 6, 6); }
      else if (f.t === 'leak') { g.fillStyle = 'rgba(255,33,33,' + f.ttl / 30 + ')'; g.fillRect(0, 0, cv.width, cv.height); }
      if (--f.ttl <= 0) fx.splice(i, 1);
    }
  }
  function tileAt(cv, ev) {
    const r = cv.getBoundingClientRect();
    return { x: Math.floor((ev.clientX - r.left) / r.width * COLS), y: Math.floor((ev.clientY - r.top) / r.height * ROWS) };
  }
  // small map for the teacher's class grid
  function drawMini(cv, towers, sim, mapId) {
    const bg = bake(mapId);
    const g = cv.getContext('2d'), k = cv.width / (COLS * T * S), u = T * S * k;
    g.imageSmoothingEnabled = false;
    g.drawImage(bg, 0, 0, cv.width, cv.height);
    for (const tw of (sim ? sim.towers : towers)) g.drawImage(ART.tower(tw.type, tw.lvl || 1, tw.br), tw.x * u, tw.y * u - u * 0.45, u, u * 1.375);
    if (sim) for (const e of sim.enemies) {
      if (e.hp <= 0 || e.x < -0.5) continue;
      const sz = e.k === 'golem' || e.k === 'king' ? 2 : 1;
      g.drawImage(ART.enemy(e.k, 0), (e.x + 0.5) * u - u * sz / 2, (e.y + 0.5) * u - u * sz / 2, u * sz, u * sz);
    }
  }
  return { drawMini, draw, addEvents, tileAt, W: COLS * T * S, H: ROWS * T * S, clearFx: () => { fx.length = 0; } };
})();
