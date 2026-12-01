// 3D tower-defence diorama (three.js): a cute, cel-shaded island per track (forest / moon / beach / candy volcano)
// with 3D toon towers and enemies (src/59-td-models.js), 3D projectiles, glowing particles and a post-processing
// pass (bloom, tilt-shift depth of field, vignette, colour grade). Falls back to the 2D view (TDR) when WebGL is
// not available. Reads sim state only.
const TD3 = (() => {
  const { COLS, ROWS } = TDD;
  let MAP = TDD.map('topdown'), TH = THEMES.forest;
  let ready = false, failed = false, cv = null, R = null, scene, cam, sun, hemi, clock = 0;
  const wx = (x) => x - COLS / 2 + 0.5, wz = (y) => y - ROWS / 2 + 0.5;
  const H = (x, y) => (MAP.PATH.has(x + ',' + y) ? -0.1 : 0.03 * ((x * 7 + y * 13) % 3));
  function supported() {
    if (failed || typeof THREE === 'undefined') return false;
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
  }
  const texCache = new Map();
  function tex(cvs, key) {
    if (key && texCache.has(key)) return texCache.get(key);
    const t = new THREE.CanvasTexture(cvs); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; else t.encoding = THREE.sRGBEncoding;
    if (key) texCache.set(key, t);
    return t;
  }
  const h2 = (x, y, s) => { let n = (x * 374761393 + y * 668265263 + s * 982451653) >>> 0; n = (n ^ (n >>> 13)) * 1274126177 >>> 0; return n / 4294967296; };
  // ---------- particles ----------
  const PMAX = 2500;
  let pts, pPos, pCol, pSize, pAlpha;
  const parts = [];
  function makeParticles() {
    const g = new THREE.BufferGeometry();
    pPos = new Float32Array(PMAX * 3); pCol = new Float32Array(PMAX * 3); pSize = new Float32Array(PMAX); pAlpha = new Float32Array(PMAX);
    g.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); g.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    g.setAttribute('size', new THREE.BufferAttribute(pSize, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(pAlpha, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex(ART.glow('#ffffff'), 'glowW') }, scale: { value: 300 } },
      vertexShader: 'uniform float scale; attribute float size; attribute float alpha; varying vec3 vC; varying float vA; void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.rgb*2.0, t.a*vA); }',
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, vertexColors: true,
    });
    pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  }
  function burst(x, y, z, color, n, speed, size, life, up) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n && parts.length < PMAX; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI * 0.5, s = speed * (0.3 + Math.random() * 0.7);
      parts.push({ x, y, z, vx: Math.cos(a) * Math.cos(e) * s, vy: Math.sin(e) * s + (up || 0), vz: Math.sin(a) * Math.cos(e) * s, life, max: life, size: size * (0.6 + Math.random() * 0.6), r: c.r, g: c.g, b: c.b, grav: up ? -1.5 : -3 });
    }
  }
  function tickParticles(dt) {
    let j = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]; p.life -= dt; if (p.life <= 0) continue;
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.02) { p.y = 0.02; p.vy *= -0.3; p.vx *= 0.8; p.vz *= 0.8; }
      parts[j++] = p;
      const k = j - 1;
      pPos[k * 3] = p.x; pPos[k * 3 + 1] = p.y; pPos[k * 3 + 2] = p.z; pCol[k * 3] = p.r; pCol[k * 3 + 1] = p.g; pCol[k * 3 + 2] = p.b;
      pSize[k] = p.size; pAlpha[k] = Math.min(1, p.life / p.max * 1.5);
    }
    parts.length = j;
    const g = pts.geometry;
    g.setDrawRange(0, j);
    ['position', 'color', 'size', 'alpha'].forEach((a) => { g.attributes[a].needsUpdate = true; });
  }
  // ---------- flashes (pooled point lights) ----------
  let lights = [];
  function flash(x, y, z, color, intensity, dur) {
    let L = lights.find((l) => l.t <= 0) || lights.reduce((a, b) => (a.t < b.t ? a : b));
    L.light.position.set(x, y, z); L.light.color.set(color); L.i = intensity; L.t = dur; L.max = dur;
  }
  // ---------- scene ----------
  let ground, hoverMesh, rangeRing, rangeDisc, castle, portal, composer, ghost = null, ghostKey = '', sea, anims = [];
  let towerObjs = new Map(), enemyObjs = new Map(), shots = [], rings = [], beams = [];
  let camShake = 0;
  function build(mapId) {
    MAP = TDD.map(mapId); TH = THEMES[MAP.theme] || THEMES.forest;
    const { PATH, WAY, BASE } = MAP;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(TH.sky);
    scene.fog = new THREE.Fog(TH.fog, 28, 50);
    cam = cam || new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 120);
    towerObjs = new Map(); enemyObjs = new Map(); shots = []; rings = []; beams = []; parts.length = 0; anims = []; lights = []; ghost = null; ghostKey = '';
    hemi = new THREE.HemisphereLight(TH.hemi[0], TH.hemi[1], 0.5); scene.add(hemi);
    sun = new THREE.DirectionalLight(TH.sun, 0.95);
    sun.position.set(-9, 16, 8); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 13, bottom: -13, near: 1, far: 50 });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
    scene.add(sun);
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight('#ffffff', 0, 4.5, 2); scene.add(l); lights.push({ light: l, t: 0, i: 0, max: 1 }); }
    // terrain: rounded toon blocks, board + path + a rim of land, floating over sea / space / lava
    const box = new THREE.BoxGeometry(1, 1, 1);
    const cells = { board: [], path: [], rim: [] };
    for (let y = -3; y < ROWS + 3; y++) for (let x = -4; x < COLS + 3; x++) {
      const inside = x >= 0 && y >= 0 && x < COLS && y < ROWS;
      const onPath = PATH.has(x + ',' + y) || (x < 0 && y === WAY[0][1]);
      if (onPath) cells.path.push([x, y]); else if (inside) cells.board.push([x, y]); else cells.rim.push([x, y]);
    }
    const side = MODELS.toon(TH.side);
    const faces = (top) => [side, side, MODELS.toon(top), side, side, side];
    const inst = (list, pal, hf) => {
      const im = new THREE.InstancedMesh(box, faces('#ffffff'), list.length); const o = new THREE.Object3D(); const col = new THREE.Color();
      list.forEach(([x, y], i) => { const h = hf(x, y); o.position.set(wx(x), h - 1.5, wz(y)); o.scale.set(1, 3, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); col.set(pal[(x + y) & 1]); const v = 0.97 + h2(x, y, 9) * 0.06; col.multiplyScalar(v); im.setColorAt(i, col); });
      im.receiveShadow = true; im.castShadow = true; scene.add(im); return im;
    };
    const rimH = (x, y) => 0.05 + h2(x, y, 5) * 0.18 + ((x < -2 || x > COLS + 1 || y < -2 || y > ROWS + 1) ? 0.2 : 0);
    inst(cells.board, TH.ground, (x, y) => H(x, y));
    inst(cells.path, TH.path, () => -0.1);
    inst(cells.rim, TH.rim, rimH);
    // little edges along the path so it reads as a road
    const edgeM = MODELS.toon(MAP.theme === 'ocean' ? '#a07040' : MAP.theme === 'volcano' ? '#ffffff' : MAP.theme === 'space' ? '#e8e4ff' : '#c9a86a');
    PATH.forEach((k) => { const [x, y] = k.split(',').map(Number); [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => { if (PATH.has((x + dx) + ',' + (y + dy)) || x + dx < 0) return; const e = new THREE.Mesh(new THREE.BoxGeometry(dx ? 0.06 : 1, 0.06, dy ? 0.06 : 1), edgeM); e.position.set(wx(x) + dx * 0.47, -0.07, wz(y) + dy * 0.47); e.receiveShadow = true; scene.add(e); }); });
    if (MAP.theme === 'ocean') PATH.forEach((k) => { const [x, y] = k.split(',').map(Number); for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.012, 0.02), MODELS.toon('#9a6a3a')); p.position.set(wx(x), -0.094, wz(y) - 0.33 + i * 0.33); scene.add(p); } });
    if (MAP.theme === 'volcano') { const lava = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ color: '#ffcf6a', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); PATH.forEach((k) => { const [x, y] = k.split(',').map(Number); if ((x + y) % 3) return; const m = lava.clone(); m.rotation.x = -Math.PI / 2; m.position.set(wx(x), -0.095, wz(y)); scene.add(m); }); }
    // the sea under the island
    sea = new THREE.Mesh(new THREE.PlaneGeometry(90, 70), new THREE.MeshStandardMaterial({ color: TH.water, roughness: MAP.theme === 'space' ? 1 : 0.25, metalness: 0.1, emissive: TH.waterGlow, emissiveIntensity: MAP.theme === 'volcano' ? 0.9 : 0.4 }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = -1.25; sea.receiveShadow = true; scene.add(sea);
    if (MAP.theme === 'space') {
      const n = 600, pos = new Float32Array(n * 3), Rs = TDD.rng(3);
      for (let i = 0; i < n; i++) { pos[i * 3] = (Rs() - 0.5) * 90; pos[i * 3 + 1] = -1 - Rs() * 2; pos[i * 3 + 2] = (Rs() - 0.5) * 70; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.12, transparent: true, opacity: 0.9 })));
      const planet = new THREE.Mesh(new THREE.SphereGeometry(2.4, 32, 20), MODELS.toon('#ff9ad6')); planet.position.set(-15, 1, -14); scene.add(planet);
      const pr = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.18, 8, 48), MODELS.toon('#ffe7a0')); pr.position.copy(planet.position); pr.rotation.x = 1.2; scene.add(pr);
      const moon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), MODELS.toon('#8fe6ff')); moon.position.set(16, 2, -13); scene.add(moon);
    }
    if (MAP.theme === 'ocean') for (let i = 0; i < 14; i++) { const Rs = TDD.rng(20 + i); const f = new THREE.Mesh(new THREE.TorusGeometry(0.3 + Rs() * 0.4, 0.04, 6, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 })); f.rotation.x = Math.PI / 2; f.position.set((Rs() - 0.5) * 40, -1.2, (Rs() > 0.5 ? 1 : -1) * (9 + Rs() * 6)); scene.add(f); anims.push((t) => { f.scale.setScalar(1 + (t * 0.3 + i * 0.37) % 1 * 1.2); f.material.opacity = 0.45 * (1 - (t * 0.3 + i * 0.37) % 1); }); }
    ground = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS), new THREE.MeshBasicMaterial({ visible: false })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    // scenery
    const Rr = TDD.rng(7 + MAP.id.length);
    const props = TH.props;
    cells.rim.forEach(([x, y]) => {
      if (x === -1 && Math.abs(y - WAY[0][1]) <= 1) return;
      if (Rr() < 0.5) {
        const kind = props[Math.floor(Rr() * props.length)], p = MODELS.prop(MAP.theme, kind, Rr);
        p.position.set(wx(x) + (Rr() - 0.5) * 0.4, rimH(x, y), wz(y) + (Rr() - 0.5) * 0.4); p.rotation.y = Rr() * 6;
        p.traverse((o) => { if (o.isMesh && !o.userData.isLine) o.castShadow = true; });
        scene.add(p);
        if (p.userData.blink) { const b = p.userData.blink; anims.push((t) => { b.visible = Math.sin(t * 3 + x) > 0; }); }
        if (p.userData.smoke) anims.push(() => { if (Math.random() < 0.04) burst(p.position.x, p.position.y + 0.6, p.position.z, '#ff9a5a', 1, 0.3, 0.2, 1.2, 0.8); });
      }
    });
    const tiny = { forest: 'flowers', space: 'crater', ocean: 'shell', volcano: 'gumdrop' }[MAP.theme];
    cells.board.forEach(([x, y]) => { if (Rr() < 0.06) { const p = MODELS.prop(MAP.theme, tiny, Rr); p.scale.multiplyScalar(0.55); p.position.set(wx(x) + (Rr() - 0.5) * 0.5, H(x, y) + 0.01, wz(y) + (Rr() - 0.5) * 0.5); scene.add(p); } });
    // base and enemy portal
    castle = MODELS.base(MAP.theme);
    castle.position.set(wx(BASE.x) + 0.15, H(BASE.x, BASE.y) * 0 + 0.0, wz(BASE.y) - 0.35); castle.scale.setScalar(0.95);
    castle.traverse((o) => { if (o.isMesh && !o.userData.isLine) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(castle);
    portal = MODELS.portal(MAP.theme);
    portal.position.set(wx(-1) - 0.25, 0.62, wz(WAY[0][1])); portal.rotation.y = Math.PI / 2;
    scene.add(portal);
    const pl = new THREE.PointLight(portal.userData.color, 1.6, 4, 2); pl.position.copy(portal.position).add(new THREE.Vector3(0.6, 0.2, 0)); scene.add(pl);
    // hover + range
    hoverMesh = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.96), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 })); hoverMesh.visible = false; scene.add(hoverMesh);
    rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    rangeRing.rotation.x = -Math.PI / 2; rangeRing.visible = false; scene.add(rangeRing);
    rangeDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, depthWrite: false }));
    rangeDisc.rotation.x = -Math.PI / 2; rangeDisc.visible = false; scene.add(rangeDisc);
    makeParticles();
  }
  // ---------- post-processing: bloom + tilt-shift + vignette + grade ----------
  function makeComposer(w, h) {
    const mk = (ww, hh) => new THREE.WebGLRenderTarget(ww, hh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
    const bright = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: vs, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb; float l=max(max(c.r,c.g),c.b); gl_FragColor=vec4(c*smoothstep(1.0,1.6,l),1.0); }' });
    const copy = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: vs, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor=texture2D(t,vUv); }' });
    const blur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: vs,
      fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec4 c=texture2D(t,vUv)*0.227; c+=texture2D(t,vUv+d*1.384)*0.316; c+=texture2D(t,vUv-d*1.384)*0.316; c+=texture2D(t,vUv+d*3.23)*0.07; c+=texture2D(t,vUv-d*3.23)*0.07; gl_FragColor=c; }' });
    const fin = new THREE.ShaderMaterial({ uniforms: { s: { value: null }, b: { value: null }, d: { value: null }, tilt: { value: 1 } }, vertexShader: vs,
      fragmentShader: [
        'uniform sampler2D s; uniform sampler2D b; uniform sampler2D d; uniform float tilt; varying vec2 vUv;',
        'void main(){',
        '  vec3 c=texture2D(s,vUv).rgb; vec3 bl=texture2D(d,vUv).rgb;',
        '  float k=smoothstep(0.26,0.56,abs(vUv.y-0.5))*tilt;',
        '  c=mix(c,bl,k*0.9);',
        '  c+=texture2D(b,vUv).rgb*0.7;',
        '  c*=0.86; c=(c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14);',
        '  c=pow(clamp(c,0.0,1.0),vec3(1.0/2.2)); c*=vec3(1.03,1.0,0.95);',
        '  float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,1.28); c=(c-0.5)*1.12+0.5;',
        '  vec2 q=vUv-0.5; c*=1.0-dot(q,q)*0.75;',
        '  gl_FragColor=vec4(c,1.0);',
        '}'].join('\n') });
    const C = { w: 0, h: 0, scene: null, b1: null, b2: null, d1: null, d2: null };
    C.setSize = (ww, hh) => {
      C.w = ww; C.h = hh;
      [C.scene, C.b1, C.b2, C.d1, C.d2].forEach((r) => r && r.dispose());
      C.scene = mk(ww, hh); C.scene.samples = 4;
      C.b1 = mk(ww >> 2, hh >> 2); C.b2 = mk(ww >> 2, hh >> 2); C.d1 = mk(ww >> 1, hh >> 1); C.d2 = mk(ww >> 1, hh >> 1);
    };
    const pass = (m, target) => { quad.material = m; R.setRenderTarget(target); R.render(qs, qc); };
    C.render = () => {
      R.setRenderTarget(C.scene); R.render(scene, cam);
      bright.uniforms.t.value = C.scene.texture; pass(bright, C.b1);
      for (let i = 0; i < 2; i++) { blur.uniforms.t.value = C.b1.texture; blur.uniforms.d.value.set(1.5 / C.b1.width, 0); pass(blur, C.b2); blur.uniforms.t.value = C.b2.texture; blur.uniforms.d.value.set(0, 1.5 / C.b1.height); pass(blur, C.b1); }
      copy.uniforms.t.value = C.scene.texture; pass(copy, C.d1);
      blur.uniforms.t.value = C.d1.texture; blur.uniforms.d.value.set(1 / C.d1.width, 0); pass(blur, C.d2);
      blur.uniforms.t.value = C.d2.texture; blur.uniforms.d.value.set(0, 1 / C.d1.height); pass(blur, C.d1);
      fin.uniforms.s.value = C.scene.texture; fin.uniforms.b.value = C.b1.texture; fin.uniforms.d.value = C.d1.texture;
      pass(fin, null);
    };
    C.setSize(w, h);
    return C;
  }
  // ---------- mount / resize ----------
  function mount(canvas, mapId) {
    if (ready) return true;
    if (!supported()) return false;
    try {
      cv = canvas;
      // hex colours are sRGB: convert them to linear so the final pass (tone map + gamma) shows them as picked
      if (THREE.ColorManagement) { if ('legacyMode' in THREE.ColorManagement) THREE.ColorManagement.legacyMode = false; else THREE.ColorManagement.enabled = true; }
      R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
      R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
      if ('outputColorSpace' in R) R.outputColorSpace = THREE.SRGBColorSpace; else R.outputEncoding = THREE.sRGBEncoding;
      R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
      build(mapId || 'topdown');
      composer = makeComposer(2, 2);
      resize();
      ready = true;
      return true;
    } catch (e) { console.warn('3D 塔防無法啟動，改用 2D：', e); failed = true; return false; }
  }
  let lastW = 0, lastH = 0;
  function resize(force) {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (!force && w === lastW && h === lastH) return;
    lastW = w; lastH = h;
    R.setSize(w, h, false); composer.setSize(w, h);
    cam.aspect = w / h;
    const fitW = 22.5 / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect), fitH = 16 / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    const dist = Math.max(fitW, fitH) * 0.92;
    const pitch = THREE.MathUtils.degToRad(48);
    cam.position.set(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist + 0.6);
    cam.lookAt(0, 0, 0.6);
    cam.updateProjectionMatrix();
    cam.userData.base = cam.position.clone();
  }
  // ---------- events from the simulation ----------
  const top = (tw) => new THREE.Vector3(wx(tw.x), 1.2, wz(tw.y));
  const at = (x, y, h) => new THREE.Vector3(wx(x), h === undefined ? 0.35 : h, wz(y));
  function aim(tw, x, y) {
    const o = towerObjs.get(tw.id); if (!o) return;
    o.userData.aimY = Math.atan2(wx(x) - o.position.x, wz(y) - o.position.z);
    o.userData.model.userData.kick();
  }
  function shot(kind, from, to, dur, opt) {
    let obj;
    if (kind === 'arrow' || kind === 'ball' || kind === 'shell') { obj = MODELS.projectile(kind); }
    else {
      obj = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(ART.glow(opt.color), 'glow' + opt.color), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      obj.scale.setScalar(opt.size || 0.5);
    }
    obj.position.copy(from);
    scene.add(obj);
    shots.push(Object.assign({ obj, from, to, t: 0, dur, arc: kind === 'shell' ? 3 : kind === 'ball' || kind === 'glob' ? 0.8 : 0.15, spin: kind !== 'arrow' }, opt || {}));
  }
  function beam(from, to, color, width, dur) {
    const len = from.distanceTo(to);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(width, width, len, 6, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    scene.add(m); beams.push({ m, t: dur, max: dur });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.4, width * 0.4, len, 6, 1, true), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    core.position.copy(m.position); core.quaternion.copy(m.quaternion); scene.add(core); beams.push({ m: core, t: dur, max: dur });
  }
  function ring(x, y, r, color, dur, h) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(wx(x), h || 0.08, wz(y)); scene.add(m);
    rings.push({ m, t: dur, max: dur, r });
  }
  // cute "pop": a quick puff of round confetti and a star burst
  const ECOL = { slime: '#6fe05a', bat: '#a07af0', runner: '#c9ccd6', beetle: '#7fa0d0', ghost: '#e8f0ff', healer: '#ff6a5a', splitter: '#c47cf0', knight: '#7fb0ff', golem: '#c9b48a', king: '#ff5a7a' };
  function addEvents(S, byId) {
    for (const ev of S.events) {
      const tw = ev.id !== undefined ? byId[ev.id] : null;
      if (ev.t === 'die') {
        const p = at(ev.x, ev.y, 0.4);
        burst(p.x, p.y, p.z, ECOL[ev.k] || '#ffffff', ev.boss ? 140 : 26, ev.boss ? 5 : 2.8, ev.boss ? 0.4 : 0.22, ev.boss ? 1.4 : 0.6, 1.5);
        burst(p.x, p.y, p.z, '#ffffff', ev.boss ? 50 : 8, 1.8, 0.16, 0.5, 2);
        burst(p.x, p.y, p.z, '#ffd23f', ev.boss ? 40 : 5, 1.5, 0.14, 0.9, 2.5);
        ring(ev.x, ev.y, ev.boss ? 2.5 : 0.7, ECOL[ev.k] || '#ffffff', 0.35, 0.3);
        if (ev.boss) { flash(p.x, 1, p.z, '#ffd27a', 6, 0.8); camShake = 0.6; }
        continue;
      }
      if (!tw) {
        if (ev.t === 'heal') { ring(ev.x, ev.y, 1.6, '#5ae66e', 0.6); const p = at(ev.x, ev.y); burst(p.x, p.y, p.z, '#5ae66e', 12, 0.8, 0.16, 0.7, 1.5); }
        else if (ev.t === 'boss') camShake = 0.8;
        else if (ev.t === 'summon') { const p = at(ev.x, ev.y, 0.6); burst(p.x, p.y, p.z, '#a35cff', 40, 2.5, 0.2, 0.8, 1); ring(ev.x, ev.y, 1.5, '#c08cff', 0.5); }
        else if (ev.t === 'enrage') { const p = at(ev.x, ev.y, 0.8); burst(p.x, p.y, p.z, '#ff3b3b', 60, 3, 0.25, 1, 1); flash(p.x, 1, p.z, '#ff3b3b', 5, 1); camShake = 0.5; }
        else if (ev.t === 'freeze') { const p = at(ev.x, ev.y); burst(p.x, p.y, p.z, '#bff6ff', 14, 1.2, 0.16, 0.6, 1); }
        else if (ev.t === 'shield') { const p = at(ev.x, ev.y, 0.5); burst(p.x, p.y, p.z, '#5aa8ff', 20, 2, 0.16, 0.5, 1); ring(ev.x, ev.y, 0.8, '#5aa8ff', 0.3, 0.5); }
        else if (ev.t === 'leak') { camShake = Math.max(camShake, 0.35); castle.userData.hit = 0.4; const p = castle.position; burst(p.x, 1, p.z, '#ff5a5a', 16, 2, 0.2, 0.5, 1.5); }
        else if (ev.t === 'boom' && ev.big) { const p = at(ev.x, ev.y, 0.2); burst(p.x, p.y, p.z, '#ff9a3a', 60, 3.5, 0.3, 0.7, 1.5); burst(p.x, p.y, p.z, '#fff2e0', 25, 1.5, 0.4, 1.2, 0.5); flash(p.x, 0.8, p.z, '#ff9a3a', 5, 0.35); ring(ev.x, ev.y, ev.r, '#ffb870', 0.4); camShake = Math.max(camShake, 0.15); }
        continue;
      }
      if (['arrow', 'snipe', 'beam', 'ray', 'boom', 'shell', 'zap'].indexOf(ev.t) >= 0 && ev.x !== undefined) aim(tw, ev.x, ev.y);
      else if (ev.t === 'zap' && ev.pts && ev.pts[0]) aim(tw, ev.pts[0][0], ev.pts[0][1]);
      const from = top(tw), to = at(ev.x, ev.y);
      if (ev.t === 'arrow') shot('arrow', from, to, 0.16, {});
      else if (ev.t === 'snipe') { beam(from, to, '#bff0ff', 0.03, 0.12); flash(to.x, 0.6, to.z, '#bff0ff', 2, 0.15); burst(to.x, to.y, to.z, '#ffffff', 5, 1.5, 0.12, 0.25); }
      else if (ev.t === 'beam') { beam(from, ev.wide ? at(ev.x, ev.y, 0.5) : to, '#4aa8ff', ev.wide ? 0.09 : 0.06, 0.2); flash(to.x, 0.6, to.z, '#4aa8ff', 3, 0.2); burst(to.x, to.y, to.z, '#9fd0ff', 6, 1.5, 0.12, 0.25); }
      else if (ev.t === 'ray') { beam(from, to, ev.p > 0.7 ? '#ff7af0' : '#c45cff', 0.025 + ev.p * 0.05, 0.1); if (Math.random() < 0.3) burst(to.x, to.y, to.z, '#e8a0ff', 2, 1, 0.1, 0.2); }
      else if (ev.t === 'boom' && ev.spore) { shot('glob', from, to, 0.45, { color: '#9dff6a', size: 0.42, boom: { x: ev.x, y: ev.y, r: ev.r, poison: true } }); }
      else if (ev.t === 'boom') { shot('ball', from, to, 0.28, { boom: { x: ev.x, y: ev.y, r: ev.r, burn: ev.burn, stun: ev.stun } }); burst(from.x, from.y, from.z, '#fff2e0', 6, 1, 0.18, 0.4, 1); }
      else if (ev.t === 'shell') { shot('shell', from, to, 0.8, {}); burst(from.x, from.y + 0.2, from.z, '#fff2e0', 8, 1, 0.2, 0.5, 1.5); }
      else if (ev.t === 'zap') {
        let prev = from;
        ev.pts.forEach(([x, y]) => { const p = at(x, y, 0.45); const mid = prev.clone().add(p).multiplyScalar(0.5).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, Math.random() * 0.3, (Math.random() - 0.5) * 0.4)); const c = ev.poison ? '#6be86b' : '#ffe14a'; beam(prev, mid, c, 0.035, 0.12); beam(mid, p, c, 0.035, 0.12); burst(p.x, p.y, p.z, c, 3, 1, 0.12, 0.25); prev = p; });
        flash(from.x, 1.4, from.z, ev.poison ? '#6be86b' : '#ffe14a', 3, 0.15);
      } else if (ev.t === 'ice') { ring(tw.x, tw.y, TDD.statsOf(tw.type, tw.lvl, tw.br).r, '#9ff0ff', 0.5); const p = top(tw); burst(p.x, 0.9, p.z, '#dff8ff', 10, 1.6, 0.14, 0.6); }
    }
  }
  // ---------- per-frame drawing ----------
  const v3 = new THREE.Vector3();
  function syncTowers(list, selId, hoverInfo, dt) {
    const seen = new Set();
    list.forEach((tw) => {
      const key = tw.id || ('p' + tw.x + ',' + tw.y), mkey = tw.type + (tw.lvl || 1) + (tw.br || '');
      seen.add(key);
      let o = towerObjs.get(key);
      if (!o) {
        o = new THREE.Group();
        const sh = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; o.add(sh);
        o.position.set(wx(tw.x), H(tw.x, tw.y), wz(tw.y));
        o.userData.born = clock; o.userData.aimY = 0; o.userData.yaw = 0;
        scene.add(o); towerObjs.set(key, o);
        burst(o.position.x, 0.3, o.position.z, '#ffe9a0', 26, 2, 0.18, 0.6, 1.5); ring(tw.x, tw.y, 0.8, '#ffffff', 0.35, 0.1);
      }
      if (o.userData.mkey !== mkey) {
        if (o.userData.model) { o.remove(o.userData.model); if (o.userData.mkey) { burst(o.position.x, 0.8, o.position.z, '#ffd23f', 30, 2.2, 0.18, 0.7, 2); o.userData.born = clock; } }
        const m = MODELS.tower(tw.type, tw.lvl || 1, tw.br);
        o.add(m); o.userData.model = m; o.userData.mkey = mkey;
      }
      const m = o.userData.model, age = clock - o.userData.born;
      const pop = age < 0.35 ? 1 + Math.sin(age / 0.35 * Math.PI) * 0.25 : 1;
      o.scale.set(pop, age < 0.12 ? 0.6 + age * 3 : pop, pop);
      m.userData.anim(clock, dt);
      // smooth aiming of the turret (or the whole tower when it has no turret)
      const tur = m.userData.turret;
      let d = o.userData.aimY - o.userData.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); o.userData.yaw += d * Math.min(1, dt * 12);
      if (tur) tur.rotation.y = o.userData.yaw;
    });
    towerObjs.forEach((o, k) => { if (!seen.has(k)) { burst(o.position.x, 0.5, o.position.z, '#fff2c8', 20, 2, 0.18, 0.6, 1.5); scene.remove(o); towerObjs.delete(k); } });
    // range ring for the selected tower or the hovered placement
    let ringAt = null;
    if (hoverInfo && hoverInfo.r) ringAt = { x: hoverInfo.x, y: hoverInfo.y, r: hoverInfo.r, ok: hoverInfo.ok };
    else if (selId) { const tw = list.find((t) => t.id === selId); if (tw) { const st = TDD.statsOf(tw.type, tw.lvl || 1, tw.br); if (st.r) ringAt = { x: tw.x, y: tw.y, r: st.r, ok: true }; } }
    rangeRing.visible = rangeDisc.visible = !!ringAt;
    if (ringAt) { [rangeRing, rangeDisc].forEach((mm) => { mm.position.set(wx(ringAt.x), 0.05, wz(ringAt.y)); mm.scale.setScalar(ringAt.r); mm.material.color.set(ringAt.ok ? '#ffffff' : '#ff4d4d'); }); }
    // semi-transparent ghost of the tower about to be placed (more solid while the confirm bubble is open)
    if (hoverInfo && hoverInfo.type && hoverInfo.ok) {
      if (ghostKey !== hoverInfo.type) {
        if (ghost) scene.remove(ghost);
        ghost = MODELS.tower(hoverInfo.type, 1, ''); ghostKey = hoverInfo.type;
        ghost.traverse((x) => { if (x.isMesh) { x.material = x.material.clone(); x.material.transparent = true; x.castShadow = false; } });
        scene.add(ghost);
      }
      ghost.visible = true; ghost.position.set(wx(hoverInfo.x), H(hoverInfo.x, hoverInfo.y), wz(hoverInfo.y));
      const op = hoverInfo.pending ? 0.75 + Math.sin(clock * 6) * 0.15 : 0.5;
      ghost.traverse((x) => { if (x.isMesh) x.material.opacity = op; });
      ghost.userData.anim(clock, dt);
    } else if (ghost) ghost.visible = false;
    hoverMesh.visible = !!hoverInfo;
    if (hoverInfo) { hoverMesh.position.set(wx(hoverInfo.x), H(hoverInfo.x, hoverInfo.y) + 0.03, wz(hoverInfo.y)); hoverMesh.material.color.set(hoverInfo.ok ? '#ffffff' : '#ff4d4d'); }
  }
  function statusFx(o, size) {
    const u = o.userData;
    if (!u.ice) {
      const ice = new THREE.Mesh(new THREE.IcosahedronGeometry(size * 0.55, 0), new THREE.MeshStandardMaterial({ color: '#bff6ff', transparent: true, opacity: 0.5, roughness: 0.1, metalness: 0.2, emissive: '#4fb8d6', emissiveIntensity: 0.4, flatShading: true }));
      ice.position.y = size * 0.45; ice.visible = false; o.add(ice); u.ice = ice;
      const slow = new THREE.Mesh(new THREE.RingGeometry(0.28 * size, 0.38 * size, 24), new THREE.MeshBasicMaterial({ color: '#8fe6ff', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
      slow.rotation.x = -Math.PI / 2; slow.position.y = 0.04; slow.visible = false; o.add(slow); u.slow = slow;
      const stars = new THREE.Group(); stars.position.y = size * 1.02; stars.visible = false;
      for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), MODELS.toon('#ffe14a', { emissive: '#ffd23f', ei: 1 })); s.position.set(Math.cos(i * 2.1) * 0.22 * size, 0, Math.sin(i * 2.1) * 0.22 * size); stars.add(s); }
      o.add(stars); u.stars = stars;
      const rage = new THREE.Mesh(new THREE.SphereGeometry(size * 0.6, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
      rage.position.y = size * 0.5; rage.visible = false; o.add(rage); u.rage = rage;
    }
  }
  function syncEnemies(sim) {
    const seen = new Set();
    if (sim) for (const e of sim.enemies) {
      if (e.hp <= 0) continue;
      seen.add(e.id);
      let o = enemyObjs.get(e.id);
      const big = e.k === 'golem' || e.k === 'king', size = big ? 2.0 : 1.0;
      if (!o) {
        o = new THREE.Group();
        const m = MODELS.enemy(e.k); o.add(m); o.userData.model = m;
        m.traverse((x) => { if (x.isMesh && !x.userData.isLine) x.castShadow = e.k !== 'ghost'; });
        const sh = new THREE.Mesh(new THREE.CircleGeometry(0.28 * size, 18), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.25, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; o.add(sh);
        const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.1), new THREE.MeshBasicMaterial({ color: '#2a1d3a', depthTest: false, transparent: true }));
        const fg = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.07), new THREE.MeshBasicMaterial({ color: '#78dc52', depthTest: false, transparent: true }));
        const shb = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.04), new THREE.MeshBasicMaterial({ color: '#5aa8ff', depthTest: false, transparent: true }));
        const hy = big ? 2.6 : 1.25;
        [bg, fg, shb].forEach((mm, i) => { mm.renderOrder = 10 + i; mm.rotation.x = -0.6; mm.position.y = hy; o.add(mm); });
        shb.position.y = hy - 0.05;
        o.userData.bar = { bg, fg, sh: shb, w: big ? 1.4 : 0.7 };
        statusFx(o, size);
        o.userData.px = e.x; o.userData.py = e.y; o.userData.yaw = Math.PI / 2;
        scene.add(o); enemyObjs.set(e.id, o);
        const p = at(e.x, e.y); burst(p.x, 0.4, p.z, portal.userData.color, 10, 1.2, 0.16, 0.4, 1);
        o.scale.setScalar(0.01); o.userData.born = clock;
      }
      const dx = e.x - o.userData.px, dy = e.y - o.userData.py, moving = Math.abs(dx) + Math.abs(dy) > 0.0001;
      if (moving) { const want = Math.atan2(dx, dy); let d = want - o.userData.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); o.userData.yaw += d * 0.25; }
      o.userData.px = e.x; o.userData.py = e.y;
      o.userData.model.rotation.y = o.userData.yaw;
      const stunned = e.stunUntil > sim.tick || e.freezeUntil > sim.tick;
      o.userData.model.userData.anim(clock, moving && !stunned, e.id * 1.7);
      o.position.set(wx(e.x), (e.x < 0 ? -0.1 : -0.08), wz(e.y));
      if (o.scale.x < 1) o.scale.setScalar(Math.min(1, 0.01 + (clock - o.userData.born) * 4));
      const b = o.userData.bar, k = Math.max(0, e.hp / e.max);
      b.bg.scale.x = b.w + 0.06; b.fg.scale.x = Math.max(0.001, b.w * k); b.fg.position.x = -b.w * (1 - k) / 2; b.fg.material.color.set(k > 0.5 ? '#78dc52' : k > 0.25 ? '#ffe14a' : '#ff3b3b');
      b.sh.visible = e.shieldMax > 0 && e.shield > 0; if (b.sh.visible) { const s2 = e.shield / e.shieldMax; b.sh.scale.x = b.w * s2; b.sh.position.x = -b.w * (1 - s2) / 2; }
      const u = o.userData;
      u.ice.visible = e.freezeUntil > sim.tick; u.ice.rotation.y += 0.01;
      u.slow.visible = e.slowUntil > sim.tick && !u.ice.visible; if (u.slow.visible) u.slow.rotation.z += 0.05;
      u.stars.visible = e.stunUntil > sim.tick; if (u.stars.visible) u.stars.rotation.y += 0.15;
      u.rage.visible = !!e.enraged; if (u.rage.visible) u.rage.material.opacity = 0.14 + Math.sin(clock * 10) * 0.06;
      if (e.burnUntil > sim.tick && Math.random() < 0.4) burst(o.position.x, 0.4, o.position.z, '#ff7a2a', 1, 0.6, 0.16, 0.4, 1.5);
      if (e.poisonUntil > sim.tick && Math.random() < 0.3) burst(o.position.x, 0.4, o.position.z, '#6be86b', 1, 0.5, 0.14, 0.5, 1);
    }
    enemyObjs.forEach((o, k) => { if (!seen.has(k)) { scene.remove(o); enemyObjs.delete(k); } });
  }
  function tickFx(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.t += dt; const k = Math.min(1, s.t / s.dur);
      const prev = s.obj.position.clone();
      v3.copy(s.from).lerp(s.to, k); v3.y += Math.sin(k * Math.PI) * s.arc; s.obj.position.copy(v3);
      if (s.obj.isGroup) { const dir = v3.clone().sub(prev); if (dir.lengthSq() > 1e-6) s.obj.lookAt(v3.clone().add(dir)); if (s.spin) s.obj.rotateZ(dt * 12); }
      if (s.obj.isGroup && s.arc > 0.5 && Math.random() < 0.5) burst(v3.x, v3.y, v3.z, '#fff2e0', 1, 0.2, 0.12, 0.35, 0.3);
      if (k >= 1) {
        scene.remove(s.obj); shots.splice(i, 1);
        if (s.boom) { const b = s.boom, p = at(b.x, b.y, 0.2), c = b.poison ? '#7af05a' : b.burn ? '#ff6a1a' : b.stun ? '#ffe14a' : '#ffae5a'; burst(p.x, p.y, p.z, c, 34, 2.5, 0.24, 0.5, 1.2); burst(p.x, p.y, p.z, '#fff2e0', 10, 1, 0.3, 0.7, 0.5); flash(p.x, 0.7, p.z, c, 3.5, 0.25); ring(b.x, b.y, b.r, c, 0.35); }
      }
    }
    for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; b.t -= dt; b.m.material.opacity = Math.max(0, b.t / b.max); if (b.t <= 0) { scene.remove(b.m); b.m.geometry.dispose(); beams.splice(i, 1); } }
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t -= dt; const k = 1 - r.t / r.max; r.m.scale.setScalar(Math.max(0.05, r.r * (0.3 + 0.7 * k))); r.m.material.opacity = 0.8 * (1 - k); if (r.t <= 0) { scene.remove(r.m); rings.splice(i, 1); } }
    lights.forEach((L) => { if (L.t > 0) { L.t -= dt; L.light.intensity = Math.max(0, L.i * L.t / L.max); } else L.light.intensity = 0; });
    tickParticles(dt);
  }
  let lastT = 0;
  // view: { sim, towers, hover, sel, map }
  function draw(view) {
    if (!ready) return;
    if (view.map && view.map !== MAP.id) { build(view.map); resize(true); }
    resize();
    const now = performance.now(), dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016); lastT = now; clock += dt;
    syncTowers(view.sim ? view.sim.towers : view.towers, view.sel, view.hover, dt);
    syncEnemies(view.sim);
    tickFx(dt);
    anims.forEach((f) => f(clock));
    const sw = portal.userData.swirl; sw.rotation.z += dt * 2; sw.material.opacity = 0.6 + Math.sin(clock * 3) * 0.15;
    if (Math.random() < 0.3) { const p = portal.position; burst(p.x + 0.2, p.y, p.z, portal.userData.color, 1, 0.6, 0.14, 0.8, 0.8); }
    const cu = castle.userData;
    if (cu.flag) cu.flag.rotation.y = Math.sin(clock * 3) * 0.35;
    if (cu.spin) cu.spin.rotation.y += dt * 0.8;
    if (cu.float) cu.float.scale.y = 1.6 + Math.sin(clock * 12) * 0.2;
    const bx = wx(MAP.BASE.x) + 0.15;
    if (cu.hit > 0) { cu.hit -= dt; castle.position.x = bx + Math.sin(clock * 80) * 0.05; } else castle.position.x = bx;
    sea.material.emissiveIntensity = (MAP.theme === 'volcano' ? 0.85 : 0.4) + Math.sin(clock * 1.5) * 0.08;
    const base = cam.userData.base;
    if (camShake > 0) { camShake -= dt; cam.position.set(base.x + (Math.random() - 0.5) * camShake * 0.6, base.y + (Math.random() - 0.5) * camShake * 0.4, base.z); }
    else cam.position.set(base.x + Math.sin(clock * 0.25) * 0.15, base.y, base.z);
    cam.lookAt(0, 0, 0.6);
    composer.render();
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function tileAt(ev) {
    const r = cv.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObject(ground)[0];
    if (!hit) return { x: -1, y: -1 };
    return { x: Math.floor(hit.point.x + COLS / 2), y: Math.floor(hit.point.z + ROWS / 2) };
  }
  function clearFx() {
    shots.forEach((s) => scene.remove(s.obj)); shots.length = 0;
    beams.forEach((b) => scene.remove(b.m)); beams.length = 0;
    rings.forEach((r) => scene.remove(r.m)); rings.length = 0;
    parts.length = 0;
    enemyObjs.forEach((o) => scene.remove(o)); enemyObjs.clear();
  }
  return { supported, mount, draw, addEvents, tileAt, clearFx, get ready() { return ready; }, get mapId() { return MAP.id; } };
})();
