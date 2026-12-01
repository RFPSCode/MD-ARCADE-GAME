// HD pixel art for the tower defence, drawn in code: towers (8 types × Lv1–3 × two Lv4 specialisations),
// enemies (2-frame animations), castle, portal, trees and rocks. Every sprite is painted at low resolution,
// then outlined and lit from the top-left, the way HD-2D games treat their sprites.
const ART = (() => {
  const cache = new Map();
  // ---- tiny painter on a pixel grid ----
  function P(w, h) {
    const px = new Array(w * h).fill(null);
    const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h && c) px[y * w + x] = c; };
    return {
      w, h, px, set,
      rect(x, y, ww, hh, c) { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) set(x + i, y + j, typeof c === 'function' ? c(i, j) : c); },
      ell(cx, cy, rx, ry, c) { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (d <= 1) set(x, y, typeof c === 'function' ? c(x - cx, y - cy, d) : c); } },
      tri(x0, y0, x1, y1, x2, y2, c) { // filled triangle
        const minY = Math.floor(Math.min(y0, y1, y2)), maxY = Math.ceil(Math.max(y0, y1, y2));
        for (let y = minY; y <= maxY; y++) for (let x = Math.floor(Math.min(x0, x1, x2)); x <= Math.ceil(Math.max(x0, x1, x2)); x++) {
          const s = (a, b, c2, d, e, f) => (a - e) * (d - f) - (c2 - e) * (b - f);
          const d1 = s(x + 0.5, y + 0.5, x0, y0, x1, y1), d2 = s(x + 0.5, y + 0.5, x1, y1, x2, y2), d3 = s(x + 0.5, y + 0.5, x2, y2, x0, y0);
          if (!(((d1 < 0) || (d2 < 0) || (d3 < 0)) && ((d1 > 0) || (d2 > 0) || (d3 > 0)))) set(x, y, typeof c === 'function' ? c(x, y) : c);
        }
      },
      line(x0, y0, x1, y1, c) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0 || 1; for (let i = 0; i <= n; i++) set(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c); },
      get: (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? px[y * w + x] : null),
    };
  }
  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const mix = (a, b, k) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  const shade = (c, k) => (k > 0 ? mix(c, '#ffffff', k) : mix(c, '#000000', -k));
  // outline + top-left light, then to canvas
  function finish(p, opt) {
    opt = opt || {};
    const { w, h, px } = p, out = px.slice();
    if (!opt.noLight) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = px[y * w + x]; if (!c || c[0] !== '#' || c.length !== 7) continue;
      const up = p.get(x, y - 1), left = p.get(x - 1, y), dn = p.get(x, y + 1), rt = p.get(x + 1, y);
      if (!up || !left) out[y * w + x] = shade(c, 0.22); else if (!dn || !rt) out[y * w + x] = shade(c, -0.22);
    }
    const o2 = out.slice(), ol = opt.outline || '#1b1426';
    if (ol !== 'none') for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (out[y * w + x]) continue;
      if (p.get(x + 1, y) || p.get(x - 1, y) || p.get(x, y + 1) || p.get(x, y - 1)) o2[y * w + x] = ol;
    }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'), im = g.createImageData(w, h);
    o2.forEach((c, i) => { if (!c) return; let a = 255, col = c; if (c.length === 9) { a = parseInt(c.slice(7, 9), 16); col = c.slice(0, 7); } const [r, gg, b] = hex(col); im.data.set([r, gg, b, a], i * 4); });
    g.putImageData(im, 0, 0);
    return cv;
  }
  const memo = (key, f) => { if (!cache.has(key)) cache.set(key, f()); return cache.get(key); };

  // ---- towers: 32 × 44 ----
  const W = 32, H = 44;
  function plinth(p, lvl) {
    const stone = '#8a8fa3';
    p.rect(4, 36, 24, 8, (i, j) => ((j === 3 || j === 7) || ((i + (j > 3 ? 4 : 0)) % 8 === 0) ? '#5c6075' : (i + j) % 5 === 0 ? '#9ea3b6' : stone));
    p.rect(3, 34, 26, 2, '#a7acbf');
    for (let i = 0; i < Math.min(3, lvl); i++) p.rect(7 + i * 7, 39, 4, 3, '#ffd23f');
  }
  function stoneBody(p, x, y, w, h, c) { p.rect(x, y, w, h, (i, j) => (j % 5 === 4 || (i + (Math.floor(j / 5) % 2) * 3) % 6 === 0 ? shade(c, -0.3) : (i * 7 + j * 3) % 11 === 0 ? shade(c, 0.12) : c)); }
  function roof(p, x0, x1, y0, y1, c) { p.tri(x0, y1, (x0 + x1) / 2, y0, x1, y1, (x, y) => ((x + y) % 4 === 0 ? shade(c, -0.25) : c)); }
  function glowOrb(p, cx, cy, r, c) { p.ell(cx, cy, r, r, (dx, dy, d) => (d < 0.25 ? '#ffffff' : d < 0.6 ? shade(c, 0.4) : c)); }
  function flag(p, x, y, c) { p.rect(x, y, 1, 9, '#5a3b22'); p.tri(x + 1, y, x + 8, y + 2.5, x + 1, y + 5, c); }
  const TOWER = {
    archer(p, lvl, br) {
      const wood = br === 'B' ? '#4f6db0' : '#9a6234';
      p.rect(9, 16, 14, 19, (i, j) => (i % 4 === 0 ? shade(wood, -0.25) : wood));
      p.rect(8, 14, 16, 3, '#6b4423');
      p.rect(13, 21, 6, 6, '#2a1c30'); p.rect(14, 22, 4, 4, '#ffcf6b');
      if (lvl >= 2) { p.rect(9, 30, 14, 5, '#8a8fa3'); p.rect(9, 30, 14, 1, '#5c6075'); }
      roof(p, 6, 26, br === 'B' ? 0 : 4, 15, br === 'B' ? '#2d4b9a' : '#c43b3b');
      if (lvl >= 3) { p.rect(6, 14, 20, 1, '#ffd23f'); flag(p, 16, br === 'B' ? -1 : 0, '#ffd23f'); }
      if (br === 'A') { p.rect(19, 18, 10, 2, '#c9ccd6'); p.rect(26, 15, 2, 8, '#8d6040'); p.rect(28, 18, 3, 2, '#e9ecf4'); }
      if (br === 'B') { glowOrb(p, 16, 9, 2.5, '#6fd6ff'); }
    },
    cannon(p, lvl, br) {
      stoneBody(p, 7, 20, 18, 15, '#7d7f8f'); p.rect(6, 18, 20, 3, '#9a9cab');
      for (let i = 0; i < 4; i++) p.rect(7 + i * 5, 15, 3, 3, '#9a9cab');
      const barrel = br === 'A' ? '#5a2f1f' : br === 'B' ? '#3d4458' : '#2c2f3d';
      p.ell(16, 20, 5, 4, '#3b3e4f');
      for (let i = 0; i < 12; i++) p.rect(17 + i, 17 - i * 0.55, 4, 4, barrel);
      if (lvl >= 2) { p.rect(19, 15, 2, 5, '#c9a23a'); }
      if (lvl >= 3) { p.rect(24, 12, 2, 5, '#c9a23a'); }
      if (br === 'A') glowOrb(p, 29, 10, 2.5, '#ff8a2a');
      if (br === 'B') { p.rect(21, 11, 1, 8, '#ffe14a'); p.rect(25, 9, 1, 8, '#ffe14a'); glowOrb(p, 29, 10, 2, '#ffe14a'); }
    },
    frost(p, lvl, br) {
      stoneBody(p, 11, 22, 10, 13, '#b8c6d8');
      p.rect(9, 20, 14, 3, '#dfe8f2');
      const ice = br === 'B' ? '#7fa8ff' : '#7ee7ff';
      p.tri(16, 0 + (lvl >= 3 ? 0 : 3), 9, 12, 16, 20, (x, y) => (x < 14 ? shade(ice, 0.35) : ice));
      p.tri(16, 0 + (lvl >= 3 ? 0 : 3), 23, 12, 16, 20, (x, y) => shade(ice, -0.1));
      p.rect(15, 7, 2, 6, '#ffffff');
      if (lvl >= 2) { p.tri(8, 14, 6, 22, 11, 20, ice); p.tri(24, 14, 26, 22, 21, 20, ice); }
      if (br === 'A') { for (let i = 0; i < 4; i++) p.tri(5 + i * 7, 34, 7 + i * 7, 27, 9 + i * 7, 34, '#c9f6ff'); }
      if (br === 'B') { p.line(12, 26, 20, 32, '#ffffff'); p.line(20, 26, 12, 32, '#ffffff'); p.line(16, 25, 16, 33, '#ffffff'); }
    },
    poison(p, lvl, br) {
      p.rect(13, 22, 6, 13, '#f2e6c8'); p.rect(13, 22, 1, 13, '#d8c8a0');
      const cap = br === 'B' ? '#c8d63a' : '#8a3fd6';
      p.ell(16, 18, 11 + (lvl >= 3 ? 1 : 0), 7, (dx, dy, d) => (dy > 0.55 ? shade(cap, -0.3) : cap));
      [[10, 15], [20, 14], [15, 12], [23, 19], [8, 20]].slice(0, 3 + Math.min(2, lvl - 1)).forEach(([x, y]) => p.ell(x, y, 1.6, 1.3, '#9dff6a'));
      p.rect(14, 25, 1, 2, '#2a1c30'); p.rect(17, 25, 1, 2, '#2a1c30');
      if (lvl >= 2) { glowOrb(p, 6, 8, 2, '#9dff6a'); glowOrb(p, 26, 6, 1.6, '#9dff6a'); }
      if (lvl >= 4) glowOrb(p, 16, 4, 2.6, br === 'B' ? '#e8ff6a' : '#c48cff');
    },
    banner(p, lvl, br) {
      const cloth = br === 'B' ? '#2f6fd6' : br === 'A' ? '#e8a21f' : '#d63b2f';
      p.ell(16, 30, 9, 5, '#8a4f2a'); p.rect(7, 25, 18, 5, '#a8643a'); p.ell(16, 25, 9, 3, '#e8d1a4');
      p.line(8, 26, 24, 29, '#f2e6c8'); p.line(8, 29, 24, 26, '#f2e6c8');
      p.rect(23, 2, 2, 26, '#5a3b22');
      p.rect(25, 3, 6, 12, (i, j) => (j > 9 && i % 2 ? null : cloth));
      if (lvl >= 2) p.rect(26, 6, 4, 4, '#ffd23f');
      if (lvl >= 3) { p.rect(22, 1, 4, 2, '#ffd23f'); }
      if (br === 'B') { p.tri(26, 9, 28, 5, 30, 9, '#ffffff'); }
      if (br === 'A') { p.ell(16, 25, 4, 1.5, '#ffd23f'); }
    },
    laser(p, lvl, br) {
      const metal = '#9aa6bd', core = br === 'A' ? '#ffffff' : br === 'B' ? '#c45cff' : '#3aa0ff';
      p.rect(12, 16, 8, 19, (i, j) => (i === 0 || i === 7 ? '#6b7690' : j % 6 === 0 ? '#c3cde0' : metal));
      p.rect(9, 30, 14, 5, '#6b7690'); p.rect(10, 14, 12, 3, '#c3cde0');
      p.ell(16, 9, 6, 6, '#4b556d'); glowOrb(p, 16, 9, 4, core);
      if (lvl >= 2) { p.rect(7, 18, 4, 2, '#6b7690'); p.rect(21, 18, 4, 2, '#6b7690'); p.rect(6, 15, 2, 6, core); p.rect(24, 15, 2, 6, core); }
      if (lvl >= 3) { p.rect(15, 0, 2, 3, core); }
      if (br === 'A') { p.tri(10, 9, 16, 1, 22, 9, '#e6f4ff'); glowOrb(p, 16, 9, 3, '#ffffff'); }
    },
    magic(p, lvl, br) {
      const robe = '#6a3fa0', orb = br === 'A' ? '#ffe14a' : br === 'B' ? '#6be86b' : '#d78cff';
      stoneBody(p, 10, 18, 12, 17, '#7a6f93');
      p.rect(13, 24, 6, 6, '#1d1530'); p.rect(14, 25, 4, 4, shade(orb, -0.1));
      roof(p, 7, 25, 4, 19, robe);
      p.rect(7, 18, 18, 2, '#4a2a77');
      glowOrb(p, 16, 3, lvl >= 3 ? 3.5 : 2.5, orb);
      if (lvl >= 2) { p.set(9, 12, orb); p.set(23, 10, orb); p.set(25, 14, orb); }
      if (br === 'A') { p.line(20, 0, 23, 5, '#ffe14a'); p.line(23, 5, 21, 6, '#ffe14a'); p.line(21, 6, 25, 11, '#ffe14a'); }
      if (br === 'B') { p.ell(9, 33, 3, 1.5, '#6be86b'); p.ell(24, 33, 3, 1.5, '#6be86b'); }
    },
    mine(p, lvl, br) {
      p.tri(4, 34, 16, 14, 28, 34, (x, y) => ((x + y) % 5 === 0 ? '#6e5a44' : '#8a7356'));
      p.rect(11, 24, 10, 10, '#1d1520'); p.rect(10, 22, 12, 2, '#7a4a26'); p.rect(10, 22, 2, 12, '#7a4a26'); p.rect(20, 22, 2, 12, '#7a4a26');
      p.rect(19, 29, 10, 5, '#5a5f70'); p.ell(21, 34, 1.5, 1.5, '#2a2a33'); p.ell(27, 34, 1.5, 1.5, '#2a2a33');
      const gold = '#ffd23f';
      p.ell(24, 28, 4, 2, gold); if (lvl >= 2) p.ell(14, 33, 2, 1.5, gold); if (lvl >= 3) p.ell(8, 33, 2, 1.5, gold);
      if (br === 'A') { p.ell(24, 25, 3, 2, gold); p.set(23, 24, '#ffffff'); p.ell(16, 18, 2, 2, gold); }
      if (br === 'B') { p.rect(4, 14, 2, 12, '#8a8fa3'); p.rect(2, 12, 6, 3, '#c9ccd6'); p.rect(8, 16, 7, 4, '#2f6fd6'); }
    },
    mortar(p, lvl, br) {
      stoneBody(p, 5, 24, 22, 11, '#6e7a5a'); p.rect(4, 22, 24, 3, '#87946f');
      const bar = '#3b3e30';
      const one = (x, s) => { for (let i = 0; i < 9; i++) p.rect(x - s + i * 0.2, 22 - i, s * 2, 1, (k) => (k === 0 ? shade(bar, 0.25) : bar)); p.rect(x - s - 1, 13, s * 2 + 2, 2, '#55593f'); };
      if (br === 'B') { one(10, 2); one(16, 2); one(22, 2); } else one(16, br === 'A' ? 5 : 3);
      if (lvl >= 2) { p.rect(5, 30, 22, 1, '#c9a23a'); }
      if (lvl >= 3) { p.rect(4, 22, 24, 1, '#c9a23a'); }
      if (br === 'A') glowOrb(p, 16, 10, 2, '#ff8a2a');
    },
  };
  function tower(type, lvl, br) {
    lvl = lvl || 1;
    return memo('t:' + type + lvl + (br || ''), () => { const p = P(W, H); plinth(p, Math.min(lvl, 3)); (TOWER[type] || TOWER.archer)(p, lvl, lvl >= 2 ? br : ''); return finish(p); });
  }
  // ---- enemies (24 × 24, bosses 48 × 48), two frames ----
  const ENEMY = {
    slime(p, f, c1) { const c = c1 || '#58d64a'; const sq = f ? 1 : 0; p.ell(12, 16 + sq, 9 + sq, 7 - sq, (dx, dy, d) => (d > 0.8 ? shade(c, -0.25) : c)); p.ell(9, 12 + sq, 2, 1.5, '#ffffff99'); p.rect(8, 15 + sq, 2, 3, '#1b1426'); p.rect(14, 15 + sq, 2, 3, '#1b1426'); },
    bat(p, f) { const c = '#7a4fc4'; p.ell(12, 13, 5, 5, c); const wy = f ? 6 : 13; p.tri(7, 12, 0, wy, 4, 17, '#5a37a0'); p.tri(17, 12, 24, wy, 20, 17, '#5a37a0'); p.rect(9, 11, 2, 2, '#ffe14a'); p.rect(13, 11, 2, 2, '#ffe14a'); p.tri(9, 9, 10, 5, 11, 9, c); p.tri(13, 9, 14, 5, 15, 9, c); },
    runner(p, f) { const c = '#9aa0b4'; p.ell(11, 14, 8, 4, c); p.ell(18, 11, 4, 3.5, c); p.tri(17, 8, 18, 4, 20, 8, c); p.rect(20, 11, 2, 1, '#ff3b3b'); p.tri(3, 12, 0, 8 + f * 2, 5, 14, shade(c, -0.15)); const l = f ? 2 : 0; p.rect(6 + l, 17, 2, 5, shade(c, -0.25)); p.rect(15 - l, 17, 2, 5, shade(c, -0.25)); },
    beetle(p, f) { const c = '#5f7fa8'; p.ell(12, 15, 9, 7, (dx, dy, d) => (Math.abs(dx) < 0.6 ? '#2d3c55' : d > 0.75 ? shade(c, -0.25) : c)); p.ell(12, 8, 4, 3, '#2d3c55'); p.ell(8, 12, 2, 2, '#c3d4ee'); for (let i = 0; i < 3; i++) p.rect(1 + (f ? 1 : 0), 13 + i * 3, 3, 1, '#2d3c55'), p.rect(20 - (f ? 1 : 0), 13 + i * 3, 3, 1, '#2d3c55'); },
    ghost(p, f) { const c = '#e8f0ff'; p.ell(12, 11, 8, 8, c); p.rect(4, 11, 16, 8, c); for (let i = 0; i < 4; i++) p.tri(4 + i * 4, 19, 6 + i * 4, 23 - (f ^ (i & 1)) * 2, 8 + i * 4, 19, c); p.ell(9, 10, 1.5, 2.5, '#2a2a55'); p.ell(15, 10, 1.5, 2.5, '#2a2a55'); },
    healer(p, f) { p.rect(9, 13, 6, 9, '#f2e6c8'); p.ell(12, 10, 10, 6 + f * 0.5, (dx, dy, d) => (d > 0.8 ? '#a8231f' : '#e2453a')); p.ell(8, 8, 1.5, 1.5, '#ffffff'); p.ell(15, 7, 2, 1.5, '#ffffff'); p.ell(18, 11, 1, 1, '#ffffff'); p.rect(11, 15, 2, 5, '#3bd45a'); p.rect(9, 17, 6, 2, '#3bd45a'); },
    splitter(p, f) { ENEMY.slime(p, f, '#b45ce0'); p.line(12, 9, 12, 22, '#6a2a8a'); },
    knight(p, f) { const a = '#b7bfd1'; p.rect(8, 9, 9, 12, a); p.ell(12, 7, 5, 5, a); p.rect(9, 6, 7, 2, '#2a2e3d'); p.rect(15, 3, 2, 4, '#e2453a'); p.rect(8 + f, 20, 3, 4, '#5c6075'); p.rect(14 - f, 20, 3, 4, '#5c6075'); p.ell(18, 15, 5, 7, (dx, dy, d) => (d > 0.7 ? '#1f4fa8' : '#3a7cf0')); p.rect(17, 13, 2, 5, '#ffd23f'); },
    golem(p, f) { const c = '#8a7f72'; p.rect(12, 14, 24, 22, (i, j) => ((i * 3 + j * 5) % 13 === 0 ? shade(c, -0.3) : c)); p.ell(24, 12, 9, 8, c); p.rect(2 + f, 16, 10, 20, shade(c, -0.1)); p.rect(36 - f, 16, 10, 20, shade(c, -0.1)); p.rect(14, 36, 8, 10, shade(c, -0.2)); p.rect(26, 36, 8, 10, shade(c, -0.2)); p.rect(19, 10, 4, 3, '#ff9a2a'); p.rect(26, 10, 4, 3, '#ff9a2a'); p.ell(24, 26, 4, 4, '#7ee7ff'); p.rect(16, 20, 3, 3, '#5d5448'); },
    king(p, f) { const c = '#3a1f4f'; p.tri(4, 46, 24, 10, 44, 46, (x, y) => ((x + y) % 6 === 0 ? '#2a1238' : '#7a1f2f')); p.rect(15, 16, 18, 22, c); p.ell(24, 13, 8, 7, '#5a2f6f'); p.tri(15, 10, 11, 0, 19, 8, '#e8d1a4'); p.tri(33, 10, 37, 0, 29, 8, '#e8d1a4'); p.rect(18, 4, 12, 3, '#ffd23f'); p.rect(19, 1, 2, 3, '#ffd23f'); p.rect(23, 0, 2, 4, '#ffd23f'); p.rect(27, 1, 2, 3, '#ffd23f'); p.rect(20, 12, 3, 2, f ? '#ff3b3b' : '#ffe14a'); p.rect(26, 12, 3, 2, f ? '#ff3b3b' : '#ffe14a'); p.ell(24, 26, 3, 3, '#ff3b3b'); p.rect(34, 18 - f, 3, 20, '#c9ccd6'); p.tri(32, 18 - f, 35.5, 10 - f, 39, 18 - f, '#7ee7ff'); },
  };
  function enemy(k, f) {
    return memo('e:' + k + (f || 0), () => { const big = k === 'golem' || k === 'king', p = P(big ? 48 : 24, big ? 48 : 24); (ENEMY[k] || ENEMY.slime)(p, f || 0); return finish(p, { noLight: k === 'ghost' }); });
  }
  // ---- scenery ----
  const castle = () => memo('castle', () => {
    const p = P(48, 56);
    const st = '#c9c3b6';
    stoneBody(p, 6, 22, 36, 30, st);
    for (let i = 0; i < 6; i++) p.rect(6 + i * 6, 18, 4, 4, st);
    stoneBody(p, 2, 10, 10, 42, '#b8b2a5'); stoneBody(p, 36, 10, 10, 42, '#b8b2a5');
    roof(p, 0, 14, 0, 11, '#2f5fb0'); roof(p, 34, 48, 0, 11, '#2f5fb0');
    p.rect(19, 34, 10, 18, '#3a2416'); p.ell(24, 34, 5, 4, '#3a2416'); p.rect(19, 40, 10, 1, '#5c3a22');
    p.rect(9, 26, 2, 4, '#1b1426'); p.rect(37, 26, 2, 4, '#1b1426'); p.rect(23, 24, 2, 4, '#ffcf6b');
    flag(p, 7, 0, '#ff4d4d'); flag(p, 41, 0, '#ffd23f');
    return finish(p);
  });
  const tree = (v) => memo('tree' + v, () => {
    const p = P(24, 32), leaf = ['#3f9a3a', '#2f7f3f', '#5aa83a'][v % 3];
    p.rect(10, 20, 4, 12, '#6b4423');
    p.ell(12, 13, 10, 10, (dx, dy, d) => ((dx + dy) % 5 === 0 ? shade(leaf, -0.2) : d > 0.8 ? shade(leaf, -0.15) : leaf));
    p.ell(8, 9, 3, 2, shade(leaf, 0.25));
    if (v % 3 === 2) { p.set(14, 15, '#ff5a5a'); p.set(7, 14, '#ff5a5a'); p.set(16, 9, '#ff5a5a'); }
    return finish(p);
  });
  const rock = (v) => memo('rock' + v, () => { const p = P(20, 14); p.ell(10, 9, 9 - v % 2, 5, (dx, dy, d) => (d > 0.7 ? '#6b6f7f' : '#9a9fb0')); p.ell(7, 6, 2, 1, '#c3c8d6'); if (v % 2) p.ell(15, 10, 3, 2, '#4f8a3a'); return finish(p); });
  const flower = (v) => memo('flower' + v, () => { const p = P(8, 8), c = ['#ff6fae', '#ffe14a', '#7fb6ff'][v % 3]; p.rect(3, 4, 1, 4, '#3f9a3a'); p.set(3, 3, '#ffffff'); p.set(2, 3, c); p.set(4, 3, c); p.set(3, 2, c); p.set(3, 4, c); return finish(p, { outline: 'none' }); });
  const glow = (c) => memo('glow' + c, () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return cv;
  });
  const projectile = (k) => memo('pr' + k, () => {
    const p = P(12, 12);
    if (k === 'arrow') { p.line(1, 10, 10, 1, '#e8d1a4'); p.tri(8, 1, 11, 0, 10, 3, '#c9ccd6'); p.set(1, 9, '#ff5a5a'); p.set(2, 10, '#ff5a5a'); }
    else if (k === 'ball') p.ell(6, 6, 4, 4, (dx, dy, d) => (d < 0.3 ? '#8a8fa3' : '#2a2e3d'));
    else if (k === 'shell') p.ell(6, 6, 5, 4, (dx, dy, d) => (d < 0.3 ? '#a6ad86' : '#3b3e30'));
    else p.ell(6, 6, 3, 3, '#ffffff');
    return finish(p);
  });
  const dataURL = (cv, scale) => { const c = document.createElement('canvas'); c.width = cv.width * (scale || 2); c.height = cv.height * (scale || 2); const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(cv, 0, 0, c.width, c.height); return c.toDataURL(); };
  const icon = (type, lvl, br) => memo('i:' + type + (lvl || 1) + (br || ''), () => dataURL(tower(type, lvl || 1, br), 2));
  const eicon = (k) => memo('ei:' + k, () => dataURL(enemy(k, 0), k === 'golem' || k === 'king' ? 1 : 2));
  return { tower, enemy, castle, tree, rock, flower, glow, projectile, icon, eicon, TW: W, TH: H };
})();
