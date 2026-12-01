// Cute 3D models for the tower-defence diorama, built from three.js primitives: cel-shaded (toon) materials,
// soft dark outlines (inverted hulls), big shiny eyes and chunky proportions. Everything here is procedural —
// no model files — so the single-file build stays self-contained.
//   MODELS.tower(type, lvl, br)  -> Group (userData.turret rotates to aim, userData.kick() recoils)
//   MODELS.enemy(kind)           -> Group (userData.anim(t, moving) animates)
//   MODELS.prop(theme, kind, R)  -> Group (scenery)
//   MODELS.base(theme), MODELS.portal(theme), MODELS.projectile(kind)
//   THEMES[theme]                -> colours for terrain, sky, water, fog
const THEMES = {
  forest: { sky: '#a8d8f0', fog: '#bfe3f5', water: '#4aa6e0', waterGlow: '#0d2f55', ground: ['#6cc24a', '#66bc45'], path: ['#f2d496', '#eccd8c'], rim: ['#5cb43f', '#56ad3b'], side: '#8a5c36', portal: '#a35cff', hemi: ['#e6f4ff', '#6a8a4a'], sun: '#fff0d6', props: ['tree', 'tree', 'pine', 'bush', 'rock', 'mushroom', 'flowers'] },
  space: { sky: '#241a52', fog: '#2c2060', water: '#3a2a7a', waterGlow: '#6a3cff', ground: ['#8f86c9', '#8a81c4'], path: ['#5a46c8', '#5442c0'], rim: ['#7a71b5', '#756cb0'], side: '#5c5390', portal: '#4af0ff', hemi: ['#c9c4ff', '#3a2f70'], sun: '#f2e8ff', props: ['crater', 'crystal', 'crystal', 'moonrock', 'antenna', 'crater', 'mushroomGlow'] },
  ocean: { sky: '#9fe6ff', fog: '#bdf0ff', water: '#2fc6d8', waterGlow: '#0a5a70', ground: ['#f0c97a', '#ecc372'], path: ['#b07a44', '#a8723e'], rim: ['#e6bc68', '#e0b562'], side: '#c9a66a', portal: '#3af0c8', hemi: ['#e8fbff', '#c9b07a'], sun: '#fff4dc', props: ['palm', 'palm', 'coral', 'shell', 'umbrella', 'starfish', 'rock'] },
  volcano: { sky: '#ffd7c8', fog: '#ffe2d6', water: '#ff6a2a', waterGlow: '#ff3a00', ground: ['#ff9fc6', '#ff98c0'], path: ['#ff8a1a', '#ff7f10'], rim: ['#ffb3d2', '#ffabcc'], side: '#8a4a2a', portal: '#ff4ad0', hemi: ['#fff0f6', '#a0603a'], sun: '#fff2e0', props: ['lollipop', 'candycane', 'cupcake', 'gumdrop', 'gumdrop', 'donut', 'volcanoMini'] },
};
const MODELS = (() => {
  // ---------- toon materials ----------
  let grad = null;
  function gradient() {
    if (grad) return grad;
    const c = document.createElement('canvas'); c.width = 4; c.height = 1; const g = c.getContext('2d');
    ['#6a6a6a', '#a8a8a8', '#e2e2e2', '#ffffff'].forEach((col, i) => { g.fillStyle = col; g.fillRect(i, 0, 1, 1); });
    grad = new THREE.CanvasTexture(c); grad.magFilter = THREE.NearestFilter; grad.minFilter = THREE.NearestFilter; grad.generateMipmaps = false;
    return grad;
  }
  const mats = new Map();
  function toon(color, o) {
    o = o || {};
    const key = color + '|' + (o.emissive || '') + '|' + (o.ei || 0) + '|' + (o.opacity || 1);
    if (mats.has(key)) return mats.get(key);
    const m = new THREE.MeshToonMaterial({ color, gradientMap: gradient() });
    if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei || 1; }
    if (o.opacity) { m.transparent = true; m.opacity = o.opacity; m.depthWrite = o.opacity > 0.8; }
    mats.set(key, m);
    return m;
  }
  const lineMat = new THREE.MeshBasicMaterial({ color: '#2a1d3a', side: THREE.BackSide });
  // soft outline: a slightly bigger copy drawn from the back faces
  function outline(group, w) {
    const add = [];
    group.traverse((o) => { if (o.isMesh && !o.userData.noLine && !o.userData.isLine) add.push(o); });
    add.forEach((o) => {
      const h = new THREE.Mesh(o.geometry, lineMat); h.userData.isLine = true;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const r = o.geometry.boundingSphere.radius;
      h.scale.setScalar(1 + (w || 0.035) / Math.max(0.05, r));
      h.castShadow = false; h.receiveShadow = false; o.add(h);
    });
    return group;
  }
  function M(geo, color, o) {
    const m = new THREE.Mesh(geo, toon(color, o)); m.castShadow = !(o && o.noShadow); m.receiveShadow = true;
    if (o && o.noLine) m.userData.noLine = true;
    return m;
  }
  const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
  const S = (r, w, h) => new THREE.SphereGeometry(r, w || 18, h || 14);
  const Cy = (rt, rb, h, n) => new THREE.CylinderGeometry(rt, rb, h, n || 16);
  const Co = (r, h, n) => new THREE.ConeGeometry(r, h, n || 16);
  const Bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const To = (r, t, a) => new THREE.TorusGeometry(r, t, 10, 24, a);
  // round-edged box via a scaled sphere
  const blob = (sx, sy, sz, color, o) => { const m = M(S(0.5, 20, 16), color, o); m.scale.set(sx, sy, sz); return m; };
  // big cute eyes: white ball + dark pupil + highlight
  function eyes(g, y, z, gap, size, look) {
    [-1, 1].forEach((s) => {
      const e = M(S(size, 14, 12), '#ffffff', { noLine: true }); at(e, s * gap, y, z); e.scale.z = 0.6; g.add(e);
      const p = M(S(size * 0.62, 12, 10), look || '#1d1530', { noLine: true }); at(p, s * gap, y - size * 0.05, z + size * 0.42); p.scale.z = 0.5; g.add(p);
      const h = M(S(size * 0.22, 8, 6), '#ffffff', { noLine: true, emissive: '#ffffff', ei: 0.6 }); at(h, s * gap + size * 0.18, y + size * 0.2, z + size * 0.62); g.add(h);
    });
  }
  function cheeks(g, y, z, gap, size) { [-1, 1].forEach((s) => { const c = M(S(size, 10, 8), '#ff8fb0', { noLine: true, opacity: 0.75 }); at(c, s * gap, y, z); c.scale.set(1, 0.6, 0.3); g.add(c); }); }

  // ---------- towers ----------
  const LVL = [null, { base: '#b98652', trim: '#8a5c36' }, { base: '#c9c4bc', trim: '#8f8a84' }, { base: '#f4efe6', trim: '#f2c23a' }];
  const BR = { A: '#ff7a3a', B: '#4ab8ff' };
  function pedestal(g, lvl, br) {
    const L = LVL[Math.min(3, lvl)] || LVL[3];
    const base = M(Cy(0.44, 0.48, 0.28, 20), L.base); at(base, 0, 0.14, 0); g.add(base);
    const rim = M(Cy(0.47, 0.47, 0.07, 20), L.trim); at(rim, 0, 0.3, 0); g.add(rim);
    if (lvl >= 2) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, b = M(Bx(0.12, 0.1, 0.12), L.trim); at(b, Math.cos(a) * 0.42, 0.37, Math.sin(a) * 0.42); g.add(b); }
    if (lvl >= 4) { const gem = M(new THREE.OctahedronGeometry(0.09), BR[br] || '#ffd23f', { emissive: BR[br] || '#ffd23f', ei: 1.4 }); at(gem, 0, 0.16, 0.46); g.add(gem); g.userData.gem = gem; }
    return L;
  }
  function flag(g, y, color) {
    const pole = M(Cy(0.018, 0.018, 0.42, 6), '#6b4426'); at(pole, 0, y + 0.21, 0); g.add(pole);
    const f = M(Bx(0.26, 0.15, 0.02), color); at(f, 0.13, y + 0.34, 0); g.add(f); g.userData.flag = f;
  }
  const T = {
    archer(g, lvl, br) {
      const L = pedestal(g, lvl, br);
      const body = M(Cy(0.26, 0.32, 0.62, 16), lvl >= 3 ? '#fff6e6' : '#f2dcc0'); at(body, 0, 0.62, 0); g.add(body);
      const win = M(S(0.08, 10, 8), '#5a3a20', { noLine: true }); at(win, 0, 0.72, 0.27); win.scale.z = 0.3; g.add(win);
      const roof = M(Co(0.38, 0.42, 16), lvl >= 2 ? BR[br] : '#ff5a5a'); at(roof, 0, 1.14, 0); g.add(roof);
      const tip = M(S(0.06), '#ffd23f'); at(tip, 0, 1.38, 0); g.add(tip);
      // turret: a little bow that aims
      const tur = new THREE.Group(); at(tur, 0, 0.86, 0);
      const bow = M(To(0.16, 0.025, Math.PI), '#7a4a22'); bow.rotation.z = Math.PI / 2; at(bow, 0, 0, 0.3); tur.add(bow);
      const arrow = M(Cy(0.015, 0.015, 0.36, 6), '#fff2c8'); arrow.rotation.x = Math.PI / 2; at(arrow, 0, 0, 0.36); tur.add(arrow);
      g.add(tur); g.userData.turret = tur;
      if (lvl >= 3) flag(g, 1.32, L.trim);
    },
    cannon(g, lvl, br) {
      pedestal(g, lvl, br);
      const body = blob(0.72, 0.5, 0.72, lvl >= 3 ? '#e9e4da' : '#9aa0ad'); at(body, 0, 0.55, 0); g.add(body);
      const tur = new THREE.Group(); at(tur, 0, 0.62, 0);
      const ball = M(S(0.26), '#3d3f52'); tur.add(ball);
      const barrel = M(Cy(0.11, 0.14, 0.5, 14), lvl >= 2 ? BR[br] : '#2e3042'); barrel.rotation.x = Math.PI / 2 - 0.35; at(barrel, 0, 0.1, 0.24); tur.add(barrel);
      const mouth = M(To(0.11, 0.035), '#ffb347'); at(mouth, 0, 0.19, 0.47); mouth.rotation.x = -0.35; tur.add(mouth);
      eyes(tur, 0.05, 0.2, 0.1, 0.07);
      g.add(tur); g.userData.turret = tur;
    },
    frost(g, lvl, br) {
      pedestal(g, lvl, br);
      const stand = M(Cy(0.12, 0.2, 0.4, 8), '#bfe9ff'); at(stand, 0, 0.5, 0); g.add(stand);
      const crystal = M(new THREE.OctahedronGeometry(0.3, 0), lvl >= 2 ? (br === 'A' ? '#9ff6ff' : '#b9a8ff') : '#8fe6ff', { emissive: '#4fd8ff', ei: 0.55 }); at(crystal, 0, 1.05, 0); crystal.scale.y = 1.5; g.add(crystal);
      g.userData.spin = crystal; g.userData.float = crystal;
      for (let i = 0; i < 3 + Math.min(3, lvl); i++) { const a = i / (3 + Math.min(3, lvl)) * Math.PI * 2, s = M(new THREE.OctahedronGeometry(0.07), '#dff8ff', { emissive: '#8fe6ff', ei: 0.6 }); at(s, Math.cos(a) * 0.38, 0.82, Math.sin(a) * 0.38); g.add(s); }
      const ring = M(To(0.4, 0.02), '#dff8ff', { emissive: '#8fe6ff', ei: 0.8, noLine: true }); ring.rotation.x = Math.PI / 2; at(ring, 0, 0.82, 0); g.add(ring); g.userData.ring = ring;
    },
    poison(g, lvl, br) {
      pedestal(g, lvl, br);
      const stem = M(Cy(0.17, 0.22, 0.5, 14), '#fff1d6'); at(stem, 0, 0.55, 0); g.add(stem);
      eyes(g, 0.6, 0.18, 0.08, 0.06); cheeks(g, 0.5, 0.2, 0.15, 0.04);
      const capC = lvl >= 2 ? (br === 'B' ? '#c8d63a' : '#9a4ae0') : '#8a3fd6';
      const cap = M(new THREE.SphereGeometry(0.46, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), capC); cap.scale.y = 0.85; at(cap, 0, 0.78, 0); g.add(cap);
      for (let i = 0; i < 5 + Math.min(3, lvl); i++) { const a = i / (5 + Math.min(3, lvl)) * Math.PI * 2, d = M(S(0.06, 8, 6), '#9dff6a', { noLine: true, emissive: '#5ae66e', ei: 0.6 }); at(d, Math.cos(a) * 0.3, 0.98, Math.sin(a) * 0.3); d.scale.y = 0.5; g.add(d); }
      const bub = []; for (let i = 0; i < 2 + Math.min(2, lvl); i++) { const b = M(S(0.05, 8, 6), '#b8ff8a', { noLine: true, emissive: '#7af05a', ei: 1, opacity: 0.85 }); at(b, (i - 1) * 0.18, 1.1, 0.05); g.add(b); bub.push(b); }
      g.userData.bubbles = bub; g.userData.bounce = cap;
    },
    banner(g, lvl, br) {
      pedestal(g, lvl, br);
      const drum = M(Cy(0.3, 0.3, 0.36, 18), '#e2463a'); at(drum, 0, 0.52, 0); g.add(drum);
      const top = M(Cy(0.31, 0.31, 0.05, 18), '#fff3dc'); at(top, 0, 0.72, 0); g.add(top);
      [-1, 1].forEach((s) => { const st = M(Cy(0.02, 0.02, 0.3, 6), '#7a4a22'); st.rotation.z = s * 0.6; at(st, s * 0.12, 0.84, 0); g.add(st); });
      const pole = M(Cy(0.025, 0.025, 1.0, 8), '#6b4426'); at(pole, -0.3, 0.9, -0.1); g.add(pole);
      const fl = M(Bx(0.42, 0.28, 0.02), lvl >= 2 ? BR[br] : '#ffd23f'); at(fl, -0.08, 1.24, -0.1); g.add(fl); g.userData.flag = fl;
      const star = M(new THREE.OctahedronGeometry(0.06), '#ffffff', { emissive: '#ffffff', ei: 0.8 }); at(star, -0.08, 1.24, -0.08); g.add(star);
      g.userData.bounce = drum;
    },
    laser(g, lvl, br) {
      pedestal(g, lvl, br);
      const col = M(Cy(0.16, 0.24, 0.6, 16), '#f2f6ff'); at(col, 0, 0.6, 0); g.add(col);
      const band = M(Cy(0.2, 0.2, 0.06, 16), '#4aa8ff', { emissive: '#4aa8ff', ei: 1 }); at(band, 0, 0.7, 0); g.add(band);
      const tur = new THREE.Group(); at(tur, 0, 1.0, 0);
      const head = blob(0.46, 0.38, 0.46, '#e8eeff'); tur.add(head);
      const lens = M(S(0.11), lvl >= 2 ? (br === 'A' ? '#4af0ff' : '#ff7af0') : '#4aa8ff', { emissive: lvl >= 2 ? (br === 'A' ? '#4af0ff' : '#ff7af0') : '#4aa8ff', ei: 2 }); at(lens, 0, 0, 0.2); tur.add(lens);
      g.add(tur); g.userData.turret = tur;
      const ring = M(To(0.3, 0.025), '#9fd0ff', { emissive: '#4aa8ff', ei: 1, noLine: true }); ring.rotation.x = Math.PI / 2; at(ring, 0, 1.0, 0); g.add(ring); g.userData.ring = ring;
    },
    magic(g, lvl, br) {
      pedestal(g, lvl, br);
      const body = M(Cy(0.22, 0.3, 0.6, 16), '#8a5cd6'); at(body, 0, 0.6, 0); g.add(body);
      const stars = M(Cy(0.225, 0.225, 0.06, 16), '#ffd23f'); at(stars, 0, 0.72, 0); g.add(stars);
      const hat = M(Co(0.34, 0.6, 16), lvl >= 2 ? (br === 'A' ? '#ffcf3a' : '#5ad66a') : '#5a3aa8'); at(hat, 0, 1.18, 0); hat.rotation.z = 0.18; g.add(hat);
      const brim = M(Cy(0.4, 0.4, 0.04, 20), '#5a3aa8'); at(brim, 0, 0.9, 0); g.add(brim);
      eyes(g, 0.62, 0.22, 0.09, 0.07);
      const orb = M(S(0.12), '#ffe7ff', { emissive: '#d78cff', ei: 1.8 }); at(orb, 0.36, 1.0, 0.1); g.add(orb); g.userData.float = orb;
    },
    mine(g, lvl, br) {
      pedestal(g, lvl, br);
      const hill = blob(0.8, 0.62, 0.7, '#a07850'); at(hill, 0, 0.5, -0.05); g.add(hill);
      const door = M(Bx(0.3, 0.32, 0.04), '#3a2416'); at(door, 0, 0.5, 0.33); g.add(door);
      const beam = M(Bx(0.4, 0.06, 0.06), '#7a4a22'); at(beam, 0, 0.68, 0.34); g.add(beam);
      for (let i = 0; i < 3 + lvl; i++) { const n = M(new THREE.DodecahedronGeometry(0.07), lvl >= 2 && br === 'B' ? '#9fd0ff' : '#ffd23f', { emissive: '#ffb800', ei: 0.4 }); at(n, (i % 3 - 1) * 0.13, 0.84 + Math.floor(i / 3) * 0.1, 0.05 + (i % 2) * 0.08); g.add(n); }
      const cart = M(Bx(0.26, 0.14, 0.18), '#6a6f7a'); at(cart, 0.3, 0.42, 0.34); g.add(cart);
      [-1, 1].forEach((s) => { const w = M(Cy(0.05, 0.05, 0.03, 10), '#2e3042'); w.rotation.x = Math.PI / 2; at(w, 0.3 + s * 0.09, 0.34, 0.44); g.add(w); });
      if (lvl >= 2 && br === 'B') { const wr = M(To(0.08, 0.02), '#c9ccd6'); at(wr, -0.3, 0.8, 0.3); g.add(wr); }
      g.userData.bounce = cart;
    },
    mortar(g, lvl, br) {
      pedestal(g, lvl, br);
      const pot = M(Cy(0.34, 0.26, 0.4, 18), lvl >= 3 ? '#d8d2c6' : '#7a7f8c'); at(pot, 0, 0.5, 0); g.add(pot);
      const tur = new THREE.Group(); at(tur, 0, 0.72, 0);
      const barrel = M(Cy(0.17, 0.2, 0.42, 16), lvl >= 2 ? BR[br] : '#3d3f52'); barrel.rotation.x = -0.6; at(barrel, 0, 0.12, 0.06); tur.add(barrel);
      const mouth = M(To(0.17, 0.04), '#ffb347'); mouth.rotation.x = Math.PI / 2 - 0.6; at(mouth, 0, 0.29, 0.18); tur.add(mouth);
      g.add(tur); g.userData.turret = tur;
      if (lvl >= 2 && br === 'B') [-1, 1].forEach((s) => { const b2 = M(Cy(0.09, 0.1, 0.3, 10), '#3d3f52'); b2.rotation.x = -0.6; at(b2, s * 0.24, 0.66, 0.04); g.add(b2); });
    },
  };
  function tower(type, lvl, br) {
    const g = new THREE.Group();
    (T[type] || T.archer)(g, lvl || 1, br || '');
    outline(g);
    g.scale.setScalar(1.22 + Math.min(4, lvl || 1) * 0.07);
    let kick = 0;
    g.userData.kick = () => { kick = 1; };
    g.userData.anim = (t, dt) => {
      const u = g.userData;
      if (u.spin) u.spin.rotation.y += dt * 1.5;
      if (u.float) u.float.position.y += Math.sin(t * 3) * 0.002;
      if (u.ring) u.ring.rotation.z += dt * 2;
      if (u.flag) u.flag.rotation.y = Math.sin(t * 4) * 0.35;
      if (u.gem) u.gem.rotation.y += dt * 3;
      if (u.bounce) u.bounce.scale.y = (u.bounce.userData.sy || (u.bounce.userData.sy = u.bounce.scale.y)) * (1 + Math.max(0, Math.sin(t * 5)) * 0.06);
      if (u.bubbles) u.bubbles.forEach((b, i) => { const k = (t * 0.6 + i * 0.37) % 1; b.position.y = 1.0 + k * 0.6; b.scale.setScalar(0.6 + k * 0.8); });
      if (kick > 0) { kick = Math.max(0, kick - dt * 6); }
      if (u.turret) u.turret.scale.set(1 + kick * 0.12, 1 - kick * 0.12, 1 + kick * 0.12);
    };
    return g;
  }

  // ---------- enemies ----------
  const E = {
    slime(g) {
      const body = blob(0.62, 0.5, 0.58, '#6fe05a', { opacity: 0.92 }); at(body, 0, 0.25, 0); g.add(body);
      const shine = M(S(0.07), '#ffffff', { noLine: true, opacity: 0.8 }); at(shine, -0.14, 0.4, 0.2); g.add(shine);
      eyes(g, 0.3, 0.24, 0.11, 0.075); cheeks(g, 0.2, 0.25, 0.2, 0.05);
      g.userData.squash = body;
    },
    splitter(g) {
      const body = blob(0.7, 0.56, 0.66, '#c47cf0', { opacity: 0.85 }); at(body, 0, 0.28, 0); g.add(body);
      const inner = blob(0.28, 0.24, 0.28, '#e6b8ff'); at(inner, 0.08, 0.22, 0); g.add(inner);
      eyes(g, 0.36, 0.27, 0.12, 0.08); cheeks(g, 0.24, 0.29, 0.22, 0.05);
      g.userData.squash = body;
    },
    bat(g) {
      const body = M(S(0.2), '#8a62e0'); at(body, 0, 0.55, 0); g.add(body);
      [-1, 1].forEach((s) => { const ear = M(Co(0.07, 0.14, 8), '#8a62e0'); at(ear, s * 0.1, 0.75, 0); ear.rotation.z = -s * 0.3; g.add(ear); });
      eyes(g, 0.58, 0.16, 0.07, 0.055, '#2a0a3a');
      const wings = [];
      [-1, 1].forEach((s) => { const w = new THREE.Group(); at(w, s * 0.16, 0.56, 0); const m = M(Bx(0.34, 0.02, 0.2), '#5c3aa8'); at(m, s * 0.17, 0, 0); w.add(m); g.add(w); wings.push([w, s]); });
      g.userData.wings = wings; g.userData.fly = 0.35;
    },
    runner(g) {
      const body = blob(0.4, 0.3, 0.55, '#c9ccd6'); at(body, 0, 0.3, 0); g.add(body);
      const head = M(S(0.18), '#d9dce6'); at(head, 0, 0.48, 0.24); g.add(head);
      const snout = blob(0.14, 0.1, 0.16, '#f2f2f6'); at(snout, 0, 0.44, 0.4); g.add(snout);
      const nose = M(S(0.03), '#2a2030', { noLine: true }); at(nose, 0, 0.46, 0.48); g.add(nose);
      [-1, 1].forEach((s) => { const ear = M(Co(0.06, 0.14, 8), '#9aa0ad'); at(ear, s * 0.1, 0.66, 0.2); g.add(ear); });
      eyes(g, 0.52, 0.38, 0.08, 0.05);
      const tail = M(Co(0.07, 0.3, 8), '#e8eaf0'); tail.rotation.x = -1.1; at(tail, 0, 0.38, -0.32); g.add(tail); g.userData.tail = tail;
      const legs = []; [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz]) => { const l = M(Cy(0.04, 0.04, 0.18, 6), '#9aa0ad'); at(l, sx * 0.12, 0.09, sz * 0.15); g.add(l); legs.push([l, sx * sz]); });
      g.userData.legs = legs;
    },
    beetle(g) {
      const shell = M(new THREE.SphereGeometry(0.34, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#4f7fd6'); shell.scale.set(1, 0.9, 1.15); at(shell, 0, 0.12, 0); g.add(shell);
      const line = M(Bx(0.02, 0.32, 0.8), '#2a4a90', { noLine: true }); at(line, 0, 0.27, 0); line.scale.y = 0.5; g.add(line);
      const head = M(S(0.14), '#2f3a5a'); at(head, 0, 0.18, 0.36); g.add(head);
      eyes(g, 0.22, 0.46, 0.06, 0.045);
      [-1, 1].forEach((s) => { const h = M(Co(0.03, 0.14, 6), '#c9ccd6'); h.rotation.x = 1.2; at(h, s * 0.06, 0.24, 0.48); g.add(h); });
      const legs = []; for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, l = M(Cy(0.02, 0.02, 0.16, 5), '#2f3a5a'); l.rotation.z = s * 1.0; at(l, s * 0.3, 0.07, (Math.floor(i / 2) - 1) * 0.16); g.add(l); legs.push([l, s * (i % 3 ? 1 : -1)]); }
      g.userData.legs = legs;
    },
    ghost(g) {
      const body = M(S(0.3), '#f4f6ff', { opacity: 0.6 }); at(body, 0, 0.6, 0); body.scale.y = 1.1; g.add(body);
      const skirt = M(Co(0.32, 0.4, 14, 1, true), '#f4f6ff', { opacity: 0.55 }); skirt.rotation.x = Math.PI; at(skirt, 0, 0.38, 0); g.add(skirt);
      eyes(g, 0.66, 0.24, 0.1, 0.06, '#3a3a6a');
      const mouth = M(S(0.04), '#3a3a6a', { noLine: true }); at(mouth, 0, 0.54, 0.28); mouth.scale.set(1, 1.4, 0.4); g.add(mouth);
      g.userData.fly = 0.3; g.userData.noOutline = true;
    },
    healer(g) {
      const stem = M(Cy(0.16, 0.2, 0.32, 14), '#fff1d6'); at(stem, 0, 0.18, 0); g.add(stem);
      const cap = M(new THREE.SphereGeometry(0.36, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#ff5a5a'); at(cap, 0, 0.32, 0); cap.scale.y = 0.85; g.add(cap);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, d = M(S(0.06, 8, 6), '#ffffff', { noLine: true }); at(d, Math.cos(a) * 0.22, 0.52, Math.sin(a) * 0.22); d.scale.y = 0.5; g.add(d); }
      eyes(g, 0.22, 0.16, 0.07, 0.05); cheeks(g, 0.14, 0.18, 0.12, 0.035);
      const staff = M(Cy(0.015, 0.015, 0.5, 6), '#7a4a22'); at(staff, 0.26, 0.3, 0.05); g.add(staff);
      const orb = M(S(0.06), '#8dff9a', { emissive: '#5ae66e', ei: 1.5 }); at(orb, 0.26, 0.57, 0.05); g.add(orb);
      g.userData.squash = cap;
    },
    knight(g) {
      const body = blob(0.48, 0.5, 0.44, '#c9d6ea'); at(body, 0, 0.32, 0); g.add(body);
      const helm = M(S(0.22), '#9fb0c9'); at(helm, 0, 0.66, 0); g.add(helm);
      const visor = M(Bx(0.26, 0.06, 0.05), '#2a2f40', { noLine: true }); at(visor, 0, 0.66, 0.2); g.add(visor);
      [-1, 1].forEach((s) => { const e = M(S(0.03), '#ffe14a', { noLine: true, emissive: '#ffe14a', ei: 1 }); at(e, s * 0.06, 0.66, 0.23); g.add(e); });
      const plume = M(Co(0.07, 0.24, 8), '#ff4d6a'); at(plume, 0, 0.92, -0.02); g.add(plume);
      const shield = M(Cy(0.2, 0.2, 0.05, 16), '#4a7fd6'); shield.rotation.x = Math.PI / 2; at(shield, -0.24, 0.34, 0.2); shield.rotation.y = 0.5; g.add(shield);
      const em = M(S(0.06), '#ffd23f', { noLine: true }); at(em, -0.27, 0.34, 0.24); em.scale.z = 0.3; g.add(em);
      const legs = []; [-1, 1].forEach((s) => { const l = M(Cy(0.05, 0.05, 0.14, 6), '#5a6a86'); at(l, s * 0.1, 0.07, 0); g.add(l); legs.push([l, s]); });
      g.userData.legs = legs;
    },
    golem(g) {
      const body = M(new THREE.DodecahedronGeometry(0.5), '#b9a27a'); at(body, 0, 0.62, 0); body.scale.set(1, 1.05, 0.9); g.add(body);
      const head = M(new THREE.DodecahedronGeometry(0.28), '#c9b48a'); at(head, 0, 1.2, 0.08); g.add(head);
      [-1, 1].forEach((s) => { const e = M(S(0.06), '#7af0ff', { noLine: true, emissive: '#4af0ff', ei: 2 }); at(e, s * 0.1, 1.24, 0.32); g.add(e); });
      const moss = M(S(0.18, 10, 8), '#6fbf4a'); at(moss, -0.2, 1.0, -0.1); moss.scale.y = 0.4; g.add(moss);
      const arms = []; [-1, 1].forEach((s) => { const a = M(new THREE.DodecahedronGeometry(0.2), '#a08a62'); at(a, s * 0.6, 0.55, 0.05); g.add(a); arms.push([a, s]); });
      const legs = []; [-1, 1].forEach((s) => { const l = M(new THREE.DodecahedronGeometry(0.17), '#a08a62'); at(l, s * 0.24, 0.12, 0); g.add(l); legs.push([l, s]); });
      g.userData.arms = arms; g.userData.legs = legs; g.userData.heavy = true;
    },
    king(g) {
      const cape = M(Co(0.62, 0.9, 18, 1, true), '#5a1a3a'); at(cape, 0, 0.45, -0.06); g.add(cape);
      const body = blob(0.86, 0.8, 0.8, '#ff5a7a'); at(body, 0, 0.62, 0); g.add(body);
      const belly = blob(0.5, 0.44, 0.2, '#ffd0da'); at(belly, 0, 0.52, 0.32); g.add(belly);
      eyes(g, 0.78, 0.34, 0.16, 0.11, '#3a0a1a');
      [-1, 1].forEach((s) => { const brow = M(Bx(0.16, 0.04, 0.04), '#3a0a1a', { noLine: true }); at(brow, s * 0.16, 0.95, 0.38); brow.rotation.z = s * 0.35; g.add(brow); });
      [-1, 1].forEach((s) => { const h = M(Co(0.08, 0.3, 10), '#fff2d6'); at(h, s * 0.3, 1.08, 0); h.rotation.z = -s * 0.5; g.add(h); });
      const crown = new THREE.Group(); at(crown, 0, 1.06, 0);
      const band = M(Cy(0.22, 0.24, 0.12, 16), '#ffd23f', { emissive: '#ffb800', ei: 0.3 }); crown.add(band);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, sp = M(Co(0.05, 0.14, 6), '#ffd23f'); at(sp, Math.cos(a) * 0.2, 0.12, Math.sin(a) * 0.2); crown.add(sp); }
      const jewel = M(S(0.05), '#ff3a6a', { emissive: '#ff3a6a', ei: 1.5, noLine: true }); at(jewel, 0, 0.02, 0.23); crown.add(jewel);
      g.add(crown); g.userData.crown = crown;
      const legs = []; [-1, 1].forEach((s) => { const l = blob(0.2, 0.16, 0.26, '#c93a5a'); at(l, s * 0.22, 0.08, 0.06); g.add(l); legs.push([l, s]); });
      g.userData.legs = legs; g.userData.squash = body; g.userData.heavy = true;
    },
  };
  function enemy(kind) {
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    (E[kind] || E.slime)(inner);
    if (!inner.userData.noOutline) outline(inner, 0.03);
    const big = kind === 'golem' || kind === 'king';
    inner.scale.setScalar(big ? 2.0 : kind === 'splitter' ? 1.25 : 1.15);
    const u = inner.userData;
    g.userData.inner = inner;
    g.userData.anim = (t, moving, seed) => {
      const ph = t * (u.heavy ? 5 : 9) + (seed || 0);
      if (u.squash) { const k = Math.abs(Math.sin(ph)); u.squash.scale.y = u.squash.userData.sy || (u.squash.userData.sy = u.squash.scale.y); u.squash.scale.y = u.squash.userData.sy * (0.86 + k * 0.2); u.squash.scale.x = (u.squash.userData.sx || (u.squash.userData.sx = u.squash.scale.x)) * (1.08 - k * 0.12); inner.position.y = u.heavy ? 0 : k * 0.12; }
      if (u.wings) u.wings.forEach(([w, s]) => { w.rotation.z = s * Math.sin(t * 22 + (seed || 0)) * 0.7; });
      if (u.fly) inner.position.y = u.fly + Math.sin(t * 4 + (seed || 0)) * 0.08;
      if (u.legs) u.legs.forEach(([l, s]) => { l.rotation.x = moving ? Math.sin(ph * 1.4) * 0.6 * s : 0; });
      if (u.arms) u.arms.forEach(([a, s]) => { a.position.y = 0.55 + Math.sin(ph + s) * 0.05; });
      if (u.tail) u.tail.rotation.z = Math.sin(t * 14) * 0.4;
      if (u.crown) u.crown.rotation.y = Math.sin(t * 2) * 0.15;
      if (u.heavy && moving) inner.rotation.z = Math.sin(ph) * 0.06;
    };
    return g;
  }

  // ---------- scenery props ----------
  const P = {
    tree(g, R) { const tr = M(Cy(0.08, 0.12, 0.5, 8), '#8a5c36'); at(tr, 0, 0.25, 0); g.add(tr); const c = ['#5fbf4a', '#6fd05a', '#4fae42'][Math.floor(R() * 3)]; [[0, 0.7, 0, 0.36], [-0.2, 0.56, 0.05, 0.24], [0.2, 0.6, -0.05, 0.26], [0, 0.92, 0, 0.22]].forEach(([x, y, z, r]) => { const b = M(S(r, 14, 10), c); at(b, x, y, z); g.add(b); }); },
    pine(g) { const tr = M(Cy(0.06, 0.09, 0.3, 8), '#7a4a22'); at(tr, 0, 0.15, 0); g.add(tr); [[0.38, 0.45, 0.42], [0.3, 0.4, 0.68], [0.2, 0.34, 0.9]].forEach(([r, h, y]) => { const c = M(Co(r, h, 10), '#3f9a4a'); at(c, 0, y, 0); g.add(c); }); const s = M(Co(0.08, 0.1, 6), '#ffffff', { noLine: true }); at(s, 0, 1.06, 0); g.add(s); },
    bush(g) { [[0, 0.18, 0, 0.22], [0.18, 0.14, 0.05, 0.16], [-0.16, 0.13, 0, 0.15]].forEach(([x, y, z, r]) => { const b = M(S(r, 12, 10), '#5fbf4a'); at(b, x, y, z); g.add(b); }); const b2 = M(S(0.05), '#ff6a8a', { noLine: true }); at(b2, 0.05, 0.36, 0.12); g.add(b2); },
    rock(g, R) { const r = M(new THREE.DodecahedronGeometry(0.22 + R() * 0.12), '#b9b4c4'); at(r, 0, 0.12, 0); r.scale.y = 0.7; r.rotation.y = R() * 3; g.add(r); },
    mushroom(g) { const st = M(Cy(0.06, 0.08, 0.2, 10), '#fff1d6'); at(st, 0, 0.1, 0); g.add(st); const cap = M(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#ff5a5a'); at(cap, 0, 0.18, 0); g.add(cap); for (let i = 0; i < 3; i++) { const d = M(S(0.03, 6, 5), '#ffffff', { noLine: true }); at(d, Math.cos(i * 2) * 0.09, 0.3, Math.sin(i * 2) * 0.09); g.add(d); } },
    flowers(g, R) { for (let i = 0; i < 4; i++) { const st = M(Cy(0.01, 0.01, 0.16, 4), '#4fae42', { noShadow: true, noLine: true }); const x = (R() - 0.5) * 0.5, z = (R() - 0.5) * 0.5; at(st, x, 0.08, z); g.add(st); const f = M(S(0.05, 8, 6), ['#ff7ab0', '#ffe14a', '#ffffff', '#9a7aff'][i % 4], { noLine: true }); at(f, x, 0.17, z); g.add(f); } },
    crater(g) { const r = M(To(0.3, 0.08), '#a39ccc'); r.rotation.x = Math.PI / 2; at(r, 0, 0.03, 0); r.scale.z = 0.5; g.add(r); const d = M(Cy(0.28, 0.28, 0.02, 16), '#8c85b8', { noLine: true }); at(d, 0, 0.01, 0); g.add(d); },
    crystal(g, R) { const c = ['#c08cff', '#6af0ff', '#ff8ce0'][Math.floor(R() * 3)]; for (let i = 0; i < 3; i++) { const k = M(new THREE.OctahedronGeometry(0.12 + i * 0.03), c, { emissive: c, ei: 0.7 }); k.scale.y = 2; at(k, (i - 1) * 0.14, 0.2 + (i === 1 ? 0.1 : 0), (i % 2) * 0.08); k.rotation.z = (i - 1) * 0.3; g.add(k); } },
    moonrock(g, R) { const r = M(new THREE.DodecahedronGeometry(0.25), '#8a83b4'); at(r, 0, 0.14, 0); r.scale.y = 0.6; r.rotation.y = R() * 3; g.add(r); },
    antenna(g) { const p = M(Cy(0.03, 0.04, 0.6, 6), '#d8dcef'); at(p, 0, 0.3, 0); g.add(p); const d = M(new THREE.SphereGeometry(0.18, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#f2f4ff'); d.rotation.x = 2.4; at(d, 0, 0.62, 0.05); g.add(d); const l = M(S(0.04), '#ff4d6a', { emissive: '#ff4d6a', ei: 2, noLine: true }); at(l, 0, 0.64, 0); g.add(l); g.userData.blink = l; },
    mushroomGlow(g) { const st = M(Cy(0.05, 0.07, 0.24, 8), '#d8d2ff'); at(st, 0, 0.12, 0); g.add(st); const cap = M(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#4af0ff', { emissive: '#4af0ff', ei: 0.8 }); at(cap, 0, 0.22, 0); g.add(cap); },
    palm(g, R) { const segs = 6; let y = 0, x = 0; for (let i = 0; i < segs; i++) { const s = M(Cy(0.07, 0.08, 0.18, 8), i % 2 ? '#b98652' : '#a07040'); x += 0.03; at(s, x, y + 0.09, 0); s.rotation.z = -0.15; g.add(s); y += 0.17; } for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, l = M(Bx(0.5, 0.02, 0.14), '#4fc05a'); at(l, x + Math.cos(a) * 0.22, y + 0.02, Math.sin(a) * 0.22); l.rotation.y = -a; l.rotation.z = -0.4; g.add(l); } for (let i = 0; i < 2; i++) { const c = M(S(0.06), '#7a4a22'); at(c, x + (i - 0.5) * 0.08, y - 0.06, 0.05); g.add(c); } g.rotation.y = R() * 6; },
    coral(g, R) { const c = ['#ff7a9a', '#ff9a5a', '#c87aff'][Math.floor(R() * 3)]; for (let i = 0; i < 4; i++) { const b = M(Cy(0.04, 0.06, 0.3 + R() * 0.2, 8), c); at(b, (R() - 0.5) * 0.25, 0.18, (R() - 0.5) * 0.25); b.rotation.z = (R() - 0.5) * 0.8; g.add(b); const t = M(S(0.06), c); at(t, b.position.x - Math.sin(b.rotation.z) * 0.18, 0.36, b.position.z); g.add(t); } },
    shell(g) { const s = M(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI), '#ffd6e8'); s.rotation.x = -Math.PI / 2; at(s, 0, 0.02, 0); g.add(s); },
    umbrella(g) { const p = M(Cy(0.02, 0.02, 0.7, 6), '#ffffff'); at(p, 0, 0.35, 0); g.add(p); const top = M(Co(0.45, 0.22, 8), '#ff5a7a'); at(top, 0, 0.78, 0); g.add(top); const t2 = M(Co(0.452, 0.222, 8, 1, true), '#ffffff', { noLine: true }); at(t2, 0, 0.78, 0); t2.rotation.y = Math.PI / 8; t2.scale.set(1.001, 1.001, 1.001); g.add(t2); const towel = M(Bx(0.3, 0.01, 0.5), '#4ab8ff', { noLine: true }); at(towel, 0.25, 0.01, 0.1); g.add(towel); },
    starfish(g) { for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, arm = M(Co(0.05, 0.18, 6), '#ff8a5a'); arm.rotation.z = Math.PI / 2; arm.rotation.y = -a; at(arm, Math.cos(a) * 0.07, 0.03, Math.sin(a) * 0.07); g.add(arm); } },
    lollipop(g, R) { const st = M(Cy(0.02, 0.02, 0.6, 6), '#ffffff'); at(st, 0, 0.3, 0); g.add(st); const c = ['#ff5a9a', '#5ad6ff', '#ffd23f'][Math.floor(R() * 3)]; const d = M(Cy(0.24, 0.24, 0.06, 20), c); d.rotation.x = Math.PI / 2; at(d, 0, 0.72, 0); g.add(d); const sw = M(To(0.14, 0.03), '#ffffff', { noLine: true }); at(sw, 0, 0.72, 0.035); g.add(sw); g.rotation.y = R() * 6; },
    candycane(g) { const st = M(Cy(0.05, 0.05, 0.6, 10), '#ffffff'); at(st, 0, 0.3, 0); g.add(st); for (let i = 0; i < 4; i++) { const b = M(To(0.052, 0.02, Math.PI * 2), '#ff3a5a', { noLine: true }); b.rotation.x = Math.PI / 2; at(b, 0, 0.1 + i * 0.14, 0); g.add(b); } const hook = M(To(0.12, 0.05, Math.PI), '#ff3a5a'); at(hook, 0.12, 0.6, 0); g.add(hook); },
    cupcake(g, R) { const cup = M(Cy(0.2, 0.15, 0.2, 12), '#ffb0c8'); at(cup, 0, 0.1, 0); g.add(cup); const f = M(S(0.22, 14, 10), ['#fff2f8', '#8fe6c8', '#ffd6a0'][Math.floor(R() * 3)]); at(f, 0, 0.26, 0); f.scale.y = 0.7; g.add(f); const ch = M(S(0.06), '#ff3a5a'); at(ch, 0, 0.42, 0); g.add(ch); },
    gumdrop(g, R) { const c = ['#ff5a9a', '#5ad66a', '#ffd23f', '#5ab8ff', '#c47cf0'][Math.floor(R() * 5)]; const d = M(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), c, { opacity: 0.9 }); d.scale.y = 1.2; at(d, 0, 0, 0); g.add(d); },
    donut(g) { const d = M(To(0.16, 0.08), '#e8a060'); d.rotation.x = Math.PI / 2; at(d, 0, 0.08, 0); g.add(d); const ic = M(To(0.16, 0.06), '#ff8fc0', { noLine: true }); ic.rotation.x = Math.PI / 2; at(ic, 0, 0.12, 0); g.add(ic); },
    volcanoMini(g) { const v = M(Cy(0.12, 0.4, 0.5, 14), '#8a4a2a'); at(v, 0, 0.25, 0); g.add(v); const l = M(Cy(0.12, 0.12, 0.04, 14), '#ff7a1a', { emissive: '#ff5a00', ei: 1.6, noLine: true }); at(l, 0, 0.5, 0); g.add(l); const drip = M(Cy(0.03, 0.06, 0.3, 6), '#ff7a1a', { emissive: '#ff5a00', ei: 1.2 }); at(drip, 0.18, 0.32, 0); drip.rotation.z = 0.6; g.add(drip); g.userData.smoke = true; },
  };
  function prop(theme, kind, R) {
    const g = new THREE.Group();
    (P[kind] || P.rock)(g, R || Math.random);
    outline(g, 0.025);
    const s = 0.85 + (R ? R() : Math.random()) * 0.4; g.scale.setScalar(s);
    return g;
  }

  // ---------- bases (the thing the enemies attack) ----------
  function base(theme) {
    const g = new THREE.Group();
    if (theme === 'space') {
      const pad = M(Cy(0.8, 0.9, 0.18, 24), '#d8dcef'); at(pad, 0, 0.09, 0); g.add(pad);
      const dome = M(new THREE.SphereGeometry(0.62, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), '#9fe8ff', { opacity: 0.75, emissive: '#4ad0ff', ei: 0.3 }); at(dome, 0, 0.18, 0); g.add(dome);
      const core = M(S(0.2), '#ffe14a', { emissive: '#ffb800', ei: 1.5 }); at(core, 0, 0.45, 0); g.add(core);
      const ant = M(Cy(0.03, 0.03, 0.8, 6), '#ffffff'); at(ant, 0.35, 1.0, -0.2); g.add(ant);
      const dish = M(new THREE.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#f2f4ff'); dish.rotation.x = 2.2; at(dish, 0.35, 1.4, -0.2); g.add(dish);
      const flagM = M(Bx(0.3, 0.18, 0.02), '#ff4d6a'); at(flagM, -0.45, 1.0, 0); g.add(flagM); const pole = M(Cy(0.015, 0.015, 0.8, 6), '#ffffff'); at(pole, -0.6, 0.6, 0); g.add(pole);
      g.userData.flag = flagM; g.userData.spin = dish;
    } else if (theme === 'ocean') {
      const rock = M(new THREE.DodecahedronGeometry(0.6), '#b9b4c4'); at(rock, 0, 0.1, 0); rock.scale.y = 0.5; g.add(rock);
      for (let i = 0; i < 4; i++) { const seg = M(Cy(0.3 - i * 0.03, 0.33 - i * 0.03, 0.4, 18), i % 2 ? '#ff5a5a' : '#ffffff'); at(seg, 0, 0.4 + i * 0.4, 0); g.add(seg); }
      const room = M(Cy(0.24, 0.24, 0.3, 14), '#fff6c8', { emissive: '#ffd23f', ei: 1.2, opacity: 0.9 }); at(room, 0, 2.15, 0); g.add(room);
      const roof = M(Co(0.32, 0.32, 14), '#ff5a5a'); at(roof, 0, 2.46, 0); g.add(roof);
      const beam = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#fff6b0', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.rotation.z = Math.PI / 2; at(beam, 1.5, 2.15, 0); const bg = new THREE.Group(); at(bg, 0, 0, 0); bg.add(beam); g.add(bg); g.userData.spin = bg;
      const flagM = M(Bx(0.26, 0.16, 0.02), '#4ab8ff'); at(flagM, 0.15, 2.85, 0); g.add(flagM); const pole = M(Cy(0.015, 0.015, 0.4, 6), '#7a4a22'); at(pole, 0, 2.75, 0); g.add(pole); g.userData.flag = flagM;
    } else if (theme === 'volcano') {
      const plate = M(Cy(0.85, 0.85, 0.08, 24), '#ffffff'); at(plate, 0, 0.04, 0); g.add(plate);
      [[0.62, 0.4, '#ffb0c8'], [0.46, 0.36, '#fff2f8'], [0.3, 0.32, '#8fe6c8']].forEach(([r, h, c], i) => { const t = M(Cy(r, r, h, 24), c); at(t, 0, 0.08 + h / 2 + i * 0.36, 0); g.add(t); const icing = M(To(r, 0.05), '#ff8fc0', { noLine: true }); icing.rotation.x = Math.PI / 2; at(icing, 0, 0.08 + h + i * 0.36, 0); g.add(icing); });
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, c = M(S(0.06), '#ff3a5a'); at(c, Math.cos(a) * 0.5, 0.5, Math.sin(a) * 0.5); g.add(c); }
      const candle = M(Cy(0.04, 0.04, 0.3, 8), '#5ab8ff'); at(candle, 0, 1.36, 0); g.add(candle);
      const fl = M(S(0.06), '#ffd23f', { emissive: '#ffb800', ei: 2.5, noLine: true }); at(fl, 0, 1.56, 0); fl.scale.y = 1.6; g.add(fl); g.userData.float = fl;
      const flagM = M(Bx(0.26, 0.16, 0.02), '#ff4ad0'); at(flagM, 0.45, 1.25, 0); g.add(flagM); const pole = M(Cy(0.015, 0.015, 0.5, 6), '#ffffff'); at(pole, 0.32, 1.1, 0); g.add(pole); g.userData.flag = flagM;
    } else {
      const keep = M(Bx(1.3, 0.9, 1.0), '#f2ead8'); at(keep, 0, 0.45, 0); g.add(keep);
      [[-0.65, -0.5], [0.65, -0.5], [-0.65, 0.5], [0.65, 0.5]].forEach(([x, z]) => {
        const t = M(Cy(0.26, 0.3, 1.3, 16), '#fff6e6'); at(t, x, 0.65, z); g.add(t);
        const r = M(Co(0.36, 0.5, 16), '#5a8aff'); at(r, x, 1.55, z); g.add(r);
      });
      const gate = M(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 16, 1, false, 0, Math.PI), '#7a4a22'); gate.rotation.z = Math.PI / 2; gate.rotation.y = Math.PI / 2; at(gate, -0.66, 0.25, 0); g.add(gate);
      const door = M(Bx(0.04, 0.3, 0.44), '#7a4a22'); at(door, -0.66, 0.15, 0); g.add(door);
      eyes(g, 0.65, 0.51, 0.22, 0.09); cheeks(g, 0.5, 0.51, 0.38, 0.06);
      const flagM = M(Bx(0.36, 0.22, 0.02), '#ff5a7a'); at(flagM, 0.2, 1.45, 0); g.add(flagM); const pole = M(Cy(0.02, 0.02, 0.7, 6), '#7a4a22'); at(pole, 0, 1.25, 0); g.add(pole); g.userData.flag = flagM;
    }
    outline(g, 0.03);
    return g;
  }
  function portal(theme) {
    const c = (THEMES[theme] || THEMES.forest).portal;
    const g = new THREE.Group();
    const arch = M(To(0.56, 0.12, Math.PI), theme === 'volcano' ? '#ffb0c8' : theme === 'ocean' ? '#c9a66a' : theme === 'space' ? '#d8dcef' : '#9a8a7a'); at(arch, 0, 0, 0); g.add(arch);
    [-1, 1].forEach((s) => { const p = M(Cy(0.12, 0.14, 0.6, 10), theme === 'volcano' ? '#ffb0c8' : theme === 'ocean' ? '#c9a66a' : theme === 'space' ? '#d8dcef' : '#9a8a7a'); at(p, s * 0.56, -0.3, 0); g.add(p); });
    outline(g, 0.03);
    const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    at(swirl, 0, -0.06, 0); g.add(swirl); g.userData.swirl = swirl; g.userData.color = c;
    return g;
  }
  // ---------- projectiles ----------
  function projectile(kind) {
    const g = new THREE.Group();
    if (kind === 'arrow') {
      const s = M(Cy(0.018, 0.018, 0.42, 6), '#a0703a', { noShadow: true }); s.rotation.x = Math.PI / 2; g.add(s);
      const tip = M(Co(0.045, 0.1, 6), '#e8eaf0', { noShadow: true }); tip.rotation.x = Math.PI / 2; at(tip, 0, 0, 0.25); g.add(tip);
      const fl = M(Bx(0.08, 0.005, 0.08), '#ff5a5a', { noShadow: true, noLine: true }); at(fl, 0, 0, -0.18); g.add(fl);
    } else if (kind === 'ball' || kind === 'shell') {
      const b = M(S(kind === 'shell' ? 0.16 : 0.12), '#2e3042'); g.add(b);
      const glow = M(S(kind === 'shell' ? 0.06 : 0.045), '#ffb347', { emissive: '#ff8a2a', ei: 2, noLine: true }); at(glow, 0.06, 0.06, 0.06); g.add(glow);
      outline(g, 0.02);
    }
    return g;
  }
  return { tower, enemy, prop, base, portal, projectile, toon, THEMES };
})();
