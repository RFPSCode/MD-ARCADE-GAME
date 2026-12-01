// A small Arcade-compatible game engine: 160x120 screen, sprites, physics, tilemaps with walls, camera,
// overlaps, info HUD, controller, effects, scrolling backgrounds, and a cooperative scheduler that runs
// the generated function* handlers.
const ENG = (() => {
  const W = 160, H = 120, S = 4; // drawn at 4x on a 640x480 canvas so text stays crisp
  const BTN = ['A', 'B', 'up', 'down', 'left', 'right'];
  const E = {
    W, H, sprites: [], threads: [], t: 0, bg: 0, running: false, over: null, splash: null, error: null,
    score: null, life: null, countdown: null, nid: 0, speed: 1,
    input: {}, prev: {}, h: null, moving: [], stats: null, lifeZeroFired: false,
    map: null, cam: { x: 0, y: 0 }, camFollow: null, bgImg: null, scroll: { vx: 0, vy: 0, ox: 0, oy: 0 }, fx: [],
  };
  let cv, g;
  const HEART = IMG.canvas('.22.22./2222222/2222222/.22222./..222../...2...');

  function resetState() {
    E.sprites = []; E.threads = []; E.t = 0; E.bg = 0; E.over = null; E.splash = null; E.error = null;
    E.score = null; E.life = null; E.countdown = null; E.moving = []; E.lifeZeroFired = false;
    E.map = null; E.cam = { x: 0, y: 0 }; E.camFollow = null; E.bgImg = null; E.scroll = { vx: 0, vy: 0, ox: 0, oy: 0 }; E.fx = []; E.shake = null;
    E.h = { update: [], interval: [], overlap: [], created: [], destroyed: [], button: [], countdown: [], lifeZero: [], tile: [] };
    E.stats = { moved: 0, scoreMax: 0, fired: 0, created: {}, destroyed: {}, bgSet: false, over: null, time: 0, lifeSet: false, lifeLost: 0, countdownStarted: false, startCreated: {}, splash: 0, sounds: 0, pressed: {}, tileHits: {}, tilesSet: 0, jumps: 0, maxX: 0, minY: 999, camMoved: false, fxDestroyed: 0, following: 0, maxAlive: {}, animFrames: 0, by: {}, followMs: 0, groundJumps: 0, airJumps: 0, enemies: [], patrolMoved: 0, winScore: null, winCtx: null };
    E.cur = null;
  }
  resetState();
  // Everything a program does is booked under the event that did it ("start", "btn:A", "ov:Player|Enemy",
  // "tile:Player|coin", "iv", "upd" ...), so a level can check what really happened, not just which blocks exist.
  function rec(key, n) { const t = E.cur || 'none'; const o = E.stats.by[t] || (E.stats.by[t] = {}); o[key] = (o[key] || 0) + (n === undefined ? 1 : n); }
  const by = (tag) => E.stats.by[tag] || {};
  const byPrefix = (pre, key) => Object.keys(E.stats.by).filter((k) => k.startsWith(pre)).reduce((a, k) => a + (E.stats.by[k][key] || 0), 0);

  // ---------------- sprites ----------------
  class Sprite {
    constructor(v, kind) {
      this.id = ++E.nid; this.kind = kind || 'Player'; this.x = E.cam.x + W / 2; this.y = E.cam.y + H / 2;
      this.vx = 0; this._vy = 0; this.ax = 0; this.ay = 0; this.z = 0; this.alive = true;
      this.stay = false; this.bounce = false; this.auto = false; this.ghost = false; this.say = null; this.sayUntil = 0; this.born = E.t;
      this.hit = {}; this.follow_ = null;
      this.setImage(v);
    }
    overlapsWith(o) { return o instanceof Sprite && o.alive && this.alive && overlaps(this, o); }
    startEffect(fx, ms) { this.fxK = FX[fx] ? fx : 'fire'; this.fxUntil = ms ? E.t + +ms : Infinity; rec('effect:' + this.kind); }
    get vy() { return this._vy; }
    set vy(v) {
      if (E.cur && E.cur.startsWith('btn') && v < 0 && this.kind === 'Player') { if (this.hit.Bottom) E.stats.groundJumps++; else E.stats.airJumps++; }
      this._vy = v;
    }
    setImage(v) { if (this.img && E.cur) rec('img:' + this.kind); this.img = typeof v === 'string' && v ? v : IMG.blank(16, 16); this.cv = IMG.canvas(this.img); this.w = this.cv.width; this.h = this.cv.height; }
    setPosition(x, y) { this.x = +x || 0; this.y = +y || 0; }
    setVelocity(vx, vy) { this.vx = +vx || 0; this.vy = +vy || 0; }
    setStayInScreen(on) { this.stay = !!on; rec('flag:StayInScreen:' + this.kind + ':' + !!on); }
    setBounceOnWall(on) { this.bounce = !!on; }
    setFlag(f, on) { on = !!on; rec('flag:' + f + ':' + this.kind + ':' + on); if (f === 'AutoDestroy') this.auto = on; else if (f === 'StayInScreen') this.stay = on; else if (f === 'BounceOnWall') this.bounce = on; else if (f === 'Ghost') this.ghost = on; else if (f === 'GhostThroughWalls') this.thruWalls = on; }
    sayText(t, ms) { rec('say:' + this.kind); this.say = t === undefined || t === null ? null : String(t); this.sayUntil = ms ? E.t + +ms : Infinity; }
    follow(target, speed) { this.follow_ = target instanceof Sprite ? { s: target, v: speed === undefined ? 100 : +speed } : null; if (this.follow_) { E.stats.following++; rec('follow:' + this.kind + '>' + target.kind); } }
    isHittingTile(d) { return !!this.hit[d]; }
    destroy() { destroy(this); }
    get left() { return this.x - this.w / 2; } get top() { return this.y - this.h / 2; }
  }
  function need(s, what) { if (!(s instanceof Sprite)) throw new Error('NOSPRITE:' + what); return s; }
  function create(v, kind) {
    const s = new Sprite(v, kind);
    E.sprites.push(s);
    E.stats.created[s.kind] = (E.stats.created[s.kind] || 0) + 1;
    rec('created:' + s.kind); s.tag = E.cur;
    if (E.t === 0) E.stats.startCreated[s.kind] = (E.stats.startCreated[s.kind] || 0) + 1;
    E.h.created.forEach((h) => { if (h.k === s.kind) spawn(h.fn, [s], null, true, 'cr:' + s.kind); });
    return s;
  }
  const FX = { disintegrate: ['1', 'd', 'b'], fire: ['2', '4', '5'], warmRadial: ['5', '4', '3'], bubbles: ['9', '1', '6'], confetti: ['2', '5', '7', '9', 'a'] };
  function destroy(s, effect) {
    if (!(s instanceof Sprite) || !s.alive) return;
    s.alive = false;
    rec('destroyed:' + s.kind); if (effect && FX[effect]) rec('fx:' + s.kind);
    if (effect && FX[effect]) {
      E.stats.fxDestroyed++;
      const cols = FX[effect];
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, sp = 20 + Math.random() * 50; E.fx.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: 400 + Math.random() * 300, c: PAL[parseInt(cols[i % cols.length], 16)] }); }
    }
    E.stats.destroyed[s.kind] = (E.stats.destroyed[s.kind] || 0) + 1;
    E.h.destroyed.forEach((h) => { if (h.k === s.kind) spawn(h.fn, [s], null, false, 'de:' + s.kind); });
  }
  function box(s) { const B = s.cv.box; return { x0: Math.floor(s.left) + B.x0, y0: Math.floor(s.top) + B.y0, x1: Math.floor(s.left) + B.x1, y1: Math.floor(s.top) + B.y1, empty: B.empty }; }
  function overlaps(a, b) {
    const A = box(a), B = box(b);
    return !A.empty && !B.empty && A.x0 <= B.x1 && B.x0 <= A.x1 && A.y0 <= B.y1 && B.y0 <= A.y1;
  }

  // ---------------- tilemap ----------------
  function setTilemap(key) {
    const def = TILEMAPS[key]; if (!def) return;
    const rows = def.rows, Hn = rows.length, Wn = Math.max(...rows.map((r) => r.length));
    const tiles = [];
    for (let y = 0; y < Hn; y++) for (let x = 0; x < Wn; x++) tiles.push(TILEMAP_KEY[rows[y][x] || ' '] || 'sky');
    E.map = { key, W: Wn, H: Hn, tiles };
    E.stats.mapSet = key;
  }
  const tileAt = (c, r) => (E.map && c >= 0 && r >= 0 && c < E.map.W && r < E.map.H ? E.map.tiles[r * E.map.W + c] : null);
  const isWall = (c, r) => { const t = tileAt(c, r); return !!(t && TILES[t] && TILES[t].wall); };
  function wallHit(s, x0, y0, x1, y1) {
    for (let r = Math.floor(y0 / 16); r <= Math.floor(y1 / 16); r++) for (let c = Math.floor(x0 / 16); c <= Math.floor(x1 / 16); c++) if (isWall(c, r)) return { c, r };
    return null;
  }
  // Move along one axis and stop at walls (MakeCode resolves x then y the same way).
  function moveAxis(s, dx, dy) {
    if (!dx && !dy) return;
    s.x += dx; s.y += dy;
    if (!E.map || s.ghost || s.thruWalls) return;
    const B = box(s);
    if (B.empty) return;
    const w = wallHit(s, B.x0, B.y0, B.x1, B.y1);
    if (!w) return;
    // Corner help for sprites moved with the buttons: in a 1-tile corridor a 16-px sprite has to line up exactly
    // to turn; if the opening is within 7 px, slide toward it instead of stopping dead.
    if (!s.ay && E.moving.some((m) => m.s === s) && !(dx && dy)) {
      for (const off of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7]) {
        const ox = dy ? off : 0, oy = dx ? off : 0;
        if (!wallHit(s, B.x0 + ox, B.y0 + oy, B.x1 + ox, B.y1 + oy)) {
          const st = Math.sign(off) * Math.min(Math.abs(off), Math.max(1, Math.abs(dx || dy)));
          s.x -= dx; s.y -= dy;
          if (dx) s.y += st; else s.x += st;
          const C = box(s);
          if (wallHit(s, C.x0, C.y0, C.x1, C.y1)) { if (dx) s.y -= st; else s.x -= st; }
          return;
        }
      }
    }
    if (dx > 0) { s.x -= B.x1 - w.c * 16 + 1; s.hit.Right = true; if (s.bounce) s.vx = -Math.abs(s.vx); else s.vx = 0; }
    else if (dx < 0) { s.x += (w.c + 1) * 16 - B.x0; s.hit.Left = true; if (s.bounce) s.vx = Math.abs(s.vx); else s.vx = 0; }
    else if (dy > 0) { s.y -= B.y1 - w.r * 16 + 1; s.hit.Bottom = true; if (s.bounce) s.vy = -Math.abs(s.vy); else s.vy = 0; }
    else if (dy < 0) { s.y += (w.r + 1) * 16 - B.y0; s.hit.Top = true; if (s.bounce) s.vy = Math.abs(s.vy); else s.vy = 0; }
  }
  function placeOnRandomTile(s, t) {
    need(s, '要放在格子上的角色');
    rec('placed:' + s.kind + ':' + t);
    if (!E.map) return;
    const idx = []; E.map.tiles.forEach((k, i) => { if (k === t) idx.push(i); });
    if (!idx.length) return;
    const i = idx[rint(0, idx.length - 1)];
    s.x = (i % E.map.W) * 16 + 8; s.y = Math.floor(i / E.map.W) * 16 + 8 - (s.h > 16 ? (s.h - 16) / 2 : 0);
  }

  // ---------------- scheduler ----------------
  function spawn(fn, args, key, now, tag) {
    if (typeof fn !== 'function') return;
    if (key && E.threads.some((t) => t.key === key)) return;
    let it;
    try { it = fn.apply(null, args || []); } catch (e) { return fail(e); }
    if (!it || typeof it.next !== 'function') return;
    const th = { it, wake: E.t, key, tag: tag || key || 'other' };
    const bk = E.stats.by[th.tag] || (E.stats.by[th.tag] = {}); bk.runs = (bk.runs || 0) + 1;
    E.threads.push(th);
    if (now) step(th);
  }
  function step(th) {
    if (th.done) return;
    let r;
    const prev = E.cur; E.cur = th.tag;
    try { r = th.it.next(); } catch (e) { th.done = true; E.cur = prev; return fail(e); }
    E.cur = prev;
    if (r.done) th.done = true;
    else th.wake = E.t + (typeof r.value === 'number' && r.value > 0 ? r.value : 0.0001);
  }
  function fail(e) {
    const m = String((e && e.message) || e);
    let msg;
    if (m.startsWith('NOSPRITE:')) msg = '「' + m.slice(9) + '」還不是一個角色。請先用「設定 … 為 角色」建立它。';
    else if (/undefined|null/.test(m) && /reading|properties/.test(m)) msg = '有個角色變數還沒建立就被使用了（' + m.replace(/.*reading '([^']+)'.*/, '$1') + '）。請先建立角色。';
    else msg = m;
    E.error = msg; BUS.emit('sim-error', msg);
  }

  // ---------------- API visible to the generated program ----------------
  const kindsObj = { Player: 'Player', Food: 'Food', Enemy: 'Enemy', Projectile: 'Projectile' };
  const button = (b) => ({ onEvent(evt, fn) { E.h.button.push({ b, evt, fn }); }, isPressed() { return !!E.input[b]; } });
  const tag = (strs) => (strs && strs.raw ? strs.raw.join('') : String(strs)).trim();
  const API = {
    sprites: {
      create,
      createProjectileFromSprite(v, from, vx, vy) {
        const s = create(v, 'Projectile');
        if (from instanceof Sprite) { s.x = from.x; s.y = from.y; }
        s.vx = +vx || 0; s.vy = +vy || 0; s.auto = true; E.stats.fired++;
        if (from instanceof Sprite) { rec('fired:' + from.kind); if (s.vx > 0) rec('fired:' + from.kind + ':right'); if (s.vy < 0) rec('fired:' + from.kind + ':up'); }
        return s;
      },
      destroy(s, effect) { destroy(s, effect); },
      onOverlap(k1, k2, fn) { E.h.overlap.push({ k1, k2, fn, i: E.h.overlap.length }); },
      onCreated(k, fn) { E.h.created.push({ k, fn }); },
      onDestroyed(k, fn) { E.h.destroyed.push({ k, fn }); },
      allOfKind(k) { return E.sprites.filter((x) => x.alive && x.kind === k); },
      destroyAllSpritesOfKind(k, effect) { rec('destroyAll:' + k); E.sprites.filter((x) => x.alive && x.kind === k).forEach((x) => destroy(x, effect || 'disintegrate')); },
    },
    SpriteKind: kindsObj,
    SpriteFlag: { AutoDestroy: 'AutoDestroy', StayInScreen: 'StayInScreen', BounceOnWall: 'BounceOnWall', Ghost: 'Ghost', GhostThroughWalls: 'GhostThroughWalls' },
    CollisionDirection: { Left: 'Left', Top: 'Top', Right: 'Right', Bottom: 'Bottom' },
    effects: { disintegrate: 'disintegrate', fire: 'fire', warmRadial: 'warmRadial', bubbles: 'bubbles', confetti: 'confetti' },
    controller: Object.assign({
      moveSprite(s, vx, vy) {
        need(s, '使用按鈕移動 的角色');
        E.moving = E.moving.filter((m) => m.s !== s);
        E.moving.push({ s, vx: vx === undefined ? 100 : +vx, vy: vy === undefined ? 100 : +vy });
        rec('move:' + s.kind);
      },
    }, Object.fromEntries(BTN.map((b) => [b, button(b)]))),
    ControllerButtonEvent: { Pressed: 'Pressed', Released: 'Released' },
    game: {
      onStart(fn) { spawn(fn, [], 'start', true, 'start'); },
      onUpdate(fn) { E.h.update.push({ fn, i: E.h.update.length }); },
      onUpdateInterval(ms, fn) { E.h.interval.push({ ms: Math.max(10, +ms || 500), fn, acc: 0, i: E.h.interval.length }); },
      gameOver(win) { if (!E.over) { E.over = { win: !!win, t: E.t }; E.stats.over = win ? 'win' : 'lose'; E.stats.winScore = E.score || 0; E.stats.winCtx = E.cur; rec(win ? 'win' : 'lose'); AU.sfx(win ? 'win' : 'lose'); } },
      *splash(t) { E.splash = String(t === undefined ? '' : t); E.stats.splash++; while (E.splash !== null) yield 0; },
    },
    scene: {
      setBackgroundColor(c) { E.bg = clamp(+c || 0, 0, 15); E.stats.bgSet = true; rec('bgColor'); },
      setBackgroundImage(k) { if (BACKGROUNDS[k]) { E.bgImg = k; E.stats.bgImage = k; rec('bgImage'); } },
      cameraShake(amp, ms) { E.shake = { a: clamp(+amp || 4, 1, 16), until: E.t + (+ms || 500) }; rec('shake'); },
      cameraFollowSprite(s) { E.camFollow = need(s, '鏡頭要跟隨的角色'); E.stats.camFollow = true; rec('camera:' + s.kind); },
      onOverlapTile(k, t, fn) { E.h.tile.push({ k, t, fn, i: E.h.tile.length }); },
    },
    scroller: { scrollBackgroundWithSpeed(vx, vy) { E.scroll.vx = +vx || 0; E.scroll.vy = +vy || 0; E.stats.scrolling = E.scroll.vx !== 0 || E.scroll.vy !== 0; rec('scroll'); } },
    tiles: {
      setCurrentTilemap(k) { setTilemap(k); rec('map:' + k); },
      placeOnRandomTile(s, t) { placeOnRandomTile(s, t); E.stats.placedOnTile = (E.stats.placedOnTile || 0) + 1; },
      setTileAt(loc, t) { if (E.map && loc && TILES[t]) { E.map.tiles[loc.row * E.map.W + loc.col] = t; E.stats.tilesSet++; rec('tilesSet'); } },
    },
    assets: { tile: tag, image: tag },
    tilemap: tag,
    info: {
      setScore(n) { rec('score', (+n || 0) - (E.score || 0)); E.score = +n || 0; E.stats.scoreMax = Math.max(E.stats.scoreMax, E.score); },
      changeScoreBy(n) { rec('score', +n || 0); E.score = (E.score || 0) + (+n || 0); E.stats.scoreMax = Math.max(E.stats.scoreMax, E.score); },
      score() { return E.score || 0; },
      setLife(n) { rec('lifeSet'); E.life = +n || 0; E.stats.lifeSet = true; E.lifeZeroFired = false; lifeCheck(); },
      changeLifeBy(n) { rec('life', +n || 0); E.life = (E.life === null ? 3 : E.life) + (+n || 0); if (n < 0) { E.stats.lifeLost -= n; AU.sfx('hurt'); } lifeCheck(); },
      life() { return E.life === null ? 3 : E.life; },
      startCountdown(s) { E.countdown = Math.max(0, +s || 0) * 1000; E.stats.countdownStarted = true; rec('countdown'); },
      onCountdownEnd(fn) { E.h.countdown.push({ fn }); },
      onLifeZero(fn) { E.h.lifeZero.push({ fn }); },
    },
    music: {
      play(x) { AU.sfx(x); E.stats.sounds++; rec('sound'); }, melodyPlayable: (x) => x, PlaybackMode: { InBackground: 0, UntilDone: 1, LoopingInBackground: 2 },
      powerUp: 'powerUp', baDing: 'baDing', jumpUp: 'jumpUp', pewPew: 'pewPew', magicWand: 'magicWand', wawawawaa: 'wawawawaa',
    },
    *pause(ms) { yield Math.max(1, +ms || 0); },
    animation: { runImageAnimation(s, frames, ms, loop) { need(s, '要播放動畫的角色'); frames = (frames || []).filter((f) => typeof f === 'string' && f); if (!frames.length) return; s.anim = { frames, ms: Math.max(30, +ms || 200), loop: !!loop, i: -1, acc: 1e9 }; rec('anim:' + s.kind); } },
    Math: (() => { const M = {}; Object.getOwnPropertyNames(Math).forEach((k) => { M[k] = Math[k]; }); M.percentChance = (p) => Math.random() * 100 < (+p || 0); return M; })(),
    forever(fn) { spawn(function* () { for (;;) { yield* fn(); yield 20; } }, [], null, false, 'forever'); },
    __S(s, name) { if (!(s instanceof Sprite)) throw new Error('NOSPRITE:' + name); return s; },
    randint(a, b) { a = Math.round(+a || 0); b = Math.round(+b || 0); if (a > b) [a, b] = [b, a]; return rint(a, b); },
    img(strs) { return IMG.fromLiteral(strs.raw ? strs.raw.join('') : String(strs)); },
  };
  const NAMES = Object.keys(API);
  function lifeCheck() {
    if (E.life !== null && E.life <= 0 && !E.lifeZeroFired) {
      E.lifeZeroFired = true;
      if (E.h.lifeZero.length) E.h.lifeZero.forEach((h) => spawn(h.fn, [], null, false, 'lz'));
      else API.game.gameOver(false);
    }
  }

  // ---------------- run / stop ----------------
  function start(src) {
    resetState();
    E.running = true;
    BUS.emit('sim-start');
    let fn;
    try { fn = new Function(...NAMES, src); } catch (e) { fail(e); return; }
    try { fn(...NAMES.map((k) => API[k])); } catch (e) { fail(e); }
  }
  function stop() { E.running = false; E.threads = []; BUS.emit('sim-stop'); render(); }

  // ---------------- frame ----------------
  function frame(dtReal) {
    if (!E.running) return;
    const dt = Math.min(50, dtReal) * E.speed, dts = dt / 1000;
    if (E.error) { render(); return; }
    if (E.over) { E.t += dt; tickFx(dts); render(); return; }
    const pressed = {}, released = {};
    BTN.forEach((b) => { if (E.input[b] && !E.prev[b]) { pressed[b] = 1; E.stats.pressed[b] = (E.stats.pressed[b] || 0) + 1; } if (!E.input[b] && E.prev[b]) released[b] = 1; E.prev[b] = !!E.input[b]; });
    E.t += dt;
    if (E.splash !== null) {
      if (pressed.A || pressed.B) { E.splash = null; AU.sfx('click'); }
      runThreads(); render(); return;
    }
    E.stats.time += dt;
    E.h.button.forEach((h) => { if ((h.evt === 'Pressed' && pressed[h.b]) || (h.evt === 'Released' && released[h.b])) spawn(h.fn, [], null, true, 'btn:' + h.b); });
    for (const m of E.moving) {
      if (!m.s.alive) continue;
      const dx = (E.input.right ? 1 : 0) - (E.input.left ? 1 : 0), dy = (E.input.down ? 1 : 0) - (E.input.up ? 1 : 0);
      if (m.vx) m.s.vx = dx * m.vx;
      if (m.vy) m.s.vy = dy * m.vy;
    }
    // follow
    for (const s of E.sprites) {
      const f = s.follow_;
      if (!s.alive || !f) continue;
      if (!f.s.alive) { s.follow_ = null; continue; }
      const dx = f.s.x - s.x, dy = f.s.y - s.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < 2) { s.vx = 0; s.vy = 0; } else { s.vx = dx / d * f.v; s.vy = dy / d * f.v; }
      if (s.kind === 'Enemy' && f.s.kind === 'Player' && f.v > 0) E.stats.followMs += dt;
    }
    for (const s of E.sprites) {
      if (!s.alive || s.kind !== 'Enemy' || s.rec_ || E.t - s.born < 120) continue;
      s.rec_ = true; E.stats.enemies.push({ born: s.born, tag: s.tag, x: s.x, y: s.y, vx: s.vx, vy: s.vy, auto: s.auto, bounce: s.bounce });
      if (E.stats.enemies.length > 200) E.stats.enemies.shift();
    }
    // animations, effects attached to sprites, how many of each kind are alive
    const alive = {};
    for (const s of E.sprites) {
      if (!s.alive) continue;
      alive[s.kind] = (alive[s.kind] || 0) + 1;
      const a = s.anim;
      if (a) { a.acc += dt; if (a.acc >= a.ms) { a.acc -= a.ms; a.i++; if (a.i >= a.frames.length) { if (a.loop) a.i = 0; else { a.i = a.frames.length - 1; s.anim = null; } } const im = a.frames[a.i]; s.img = im; s.cv = IMG.canvas(im); s.w = s.cv.width; s.h = s.cv.height; E.stats.animFrames++; } }
      if (s.fxK && E.t < s.fxUntil && Math.random() < dt / 40) { const cols = FX[s.fxK]; E.fx.push({ x: s.x + (Math.random() - 0.5) * s.w, y: s.y + (Math.random() - 0.5) * s.h, vx: (Math.random() - 0.5) * 30, vy: -10 - Math.random() * 30, ttl: 300 + Math.random() * 300, c: PAL[parseInt(cols[rint(0, cols.length - 1)], 16)] }); }
    }
    Object.keys(alive).forEach((k) => { E.stats.maxAlive[k] = Math.max(E.stats.maxAlive[k] || 0, alive[k]); });
    // physics
    const MW = E.map ? E.map.W * 16 : W, MH = E.map ? E.map.H * 16 : H;
    for (const s of E.sprites) {
      if (!s.alive) continue;
      const ox = s.x, oy = s.y;
      s.hit = {};
      s.vx += s.ax * dts; s.vy += s.ay * dts;
      moveAxis(s, s.vx * dts, 0);
      moveAxis(s, 0, s.vy * dts);
      // resting contact: a wall exactly one pixel away still counts as "hitting" (standing on the ground)
      if (E.map && !s.ghost && !s.thruWalls) {
        const Bx = box(s);
        if (!Bx.empty) {
          if (!s.hit.Bottom && s.vy >= 0 && wallHit(s, Bx.x0, Bx.y1 + 1, Bx.x1, Bx.y1 + 1)) { s.hit.Bottom = true; if (!s.bounce) s.vy = 0; }
          if (!s.hit.Top && s.vy <= 0 && wallHit(s, Bx.x0, Bx.y0 - 1, Bx.x1, Bx.y0 - 1)) s.hit.Top = true;
          if (!s.hit.Left && s.vx <= 0 && wallHit(s, Bx.x0 - 1, Bx.y0, Bx.x0 - 1, Bx.y1)) s.hit.Left = true;
          if (!s.hit.Right && s.vx >= 0 && wallHit(s, Bx.x1 + 1, Bx.y0, Bx.x1 + 1, Bx.y1)) s.hit.Right = true;
        }
      }
      // world edges: the tilemap when there is one, otherwise the screen
      const L = E.map ? 0 : E.cam.x, T = E.map ? 0 : E.cam.y, R = E.map ? MW : E.cam.x + W, Bt = E.map ? MH : E.cam.y + H;
      if (s.bounce) {
        if (s.x - s.w / 2 < L) { s.x = L + s.w / 2; s.vx = Math.abs(s.vx); }
        if (s.x + s.w / 2 > R) { s.x = R - s.w / 2; s.vx = -Math.abs(s.vx); }
        if (s.y - s.h / 2 < T) { s.y = T + s.h / 2; s.vy = Math.abs(s.vy); }
        if (s.y + s.h / 2 > Bt) { s.y = Bt - s.h / 2; s.vy = -Math.abs(s.vy); }
      } else if (s.stay) {
        const nx = clamp(s.x, L + s.w / 2, R - s.w / 2), ny = clamp(s.y, T + s.h / 2, Bt - s.h / 2);
        if (ny < s.y && s.vy > 0) { s.hit.Bottom = true; s.vy = 0; }
        s.x = nx; s.y = ny;
      }
      const vx0 = E.cam.x, vy0 = E.cam.y;
      if (s.auto && (s.x + s.w / 2 < vx0 - 2 || s.x - s.w / 2 > vx0 + W + 2 || s.y + s.h / 2 < vy0 - 2 || s.y - s.h / 2 > vy0 + H + 2)) { s.alive = false; continue; }
      if (s.kind === 'Enemy' && s.bounce && !s.follow_) E.stats.patrolMoved += Math.abs(s.x - ox);
      if (s.kind === 'Player') {
        if (E.moving.some((m) => m.s === s)) E.stats.moved += Math.abs(s.x - ox) + Math.abs(s.y - oy);
        E.stats.maxX = Math.max(E.stats.maxX, s.x); E.stats.minY = Math.min(E.stats.minY, s.y);
        if (s.vy < -60 && oy - s.y > 0) E.stats.rising = true;
      }
      if (s.say !== null && E.t > s.sayUntil) s.say = null;
    }
    // camera
    if (E.camFollow && E.camFollow.alive) {
      const ox = E.cam.x, oy = E.cam.y;
      E.cam.x = E.camFollow.x - W / 2; E.cam.y = E.camFollow.y - H / 2;
      if (E.map) {
        E.cam.x = MW <= W ? (MW - W) / 2 : clamp(E.cam.x, 0, MW - W);
        E.cam.y = MH <= H ? (MH - H) / 2 : clamp(E.cam.y, 0, MH - H);
      }
      if (Math.abs(E.cam.x - ox) + Math.abs(E.cam.y - oy) > 0.01 && E.t > 300) E.stats.camMoved = true;
    }
    E.scroll.ox += E.scroll.vx * dts; E.scroll.oy += E.scroll.vy * dts;
    // countdown
    if (E.countdown !== null) {
      E.countdown -= dt;
      if (E.countdown <= 0) { E.countdown = null; if (E.h.countdown.length) E.h.countdown.forEach((h) => spawn(h.fn, [], null, false, 'cd')); else API.game.gameOver(false); }
    }
    // sprite overlaps
    for (const h of E.h.overlap) {
      const A = E.sprites.filter((s) => s.alive && !s.ghost && s.kind === h.k1), B = E.sprites.filter((s) => s.alive && !s.ghost && s.kind === h.k2);
      for (const a of A) for (const b of B) {
        if (a === b || !a.alive || !b.alive) continue;
        if (overlaps(a, b)) spawn(h.fn, [a, b], 'ov' + h.i + ':' + a.id + ':' + b.id, true, 'ov:' + h.k1 + '|' + h.k2);
      }
    }
    // tile overlaps
    if (E.map) for (const h of E.h.tile) {
      for (const s of E.sprites) {
        if (!s.alive || s.kind !== h.k) continue;
        const B = box(s); if (B.empty) continue;
        for (let r = Math.floor(B.y0 / 16); r <= Math.floor(B.y1 / 16); r++) for (let c = Math.floor(B.x0 / 16); c <= Math.floor(B.x1 / 16); c++) {
          if (tileAt(c, r) !== h.t) continue;
          E.stats.tileHits[h.t] = (E.stats.tileHits[h.t] || 0) + 1;
          spawn(h.fn, [s, { col: c, row: r, x: c * 16 + 8, y: r * 16 + 8 }], 'tl' + h.i + ':' + s.id + ':' + c + ',' + r, true, 'tile:' + h.k + '|' + h.t);
        }
      }
    }
    E.h.update.forEach((h) => spawn(h.fn, [], 'up' + h.i, false, 'upd'));
    E.h.interval.forEach((h) => { h.acc += dt; if (h.acc >= h.ms) { h.acc -= h.ms; spawn(h.fn, [], 'iv' + h.i, false, 'iv'); } });
    runThreads();
    E.sprites = E.sprites.filter((s) => s.alive);
    if (E.sprites.length > 300) E.sprites.splice(0, E.sprites.length - 300);
    tickFx(dts);
    render();
  }
  function tickFx(dts) { for (const p of E.fx) { p.x += p.vx * dts; p.y += p.vy * dts; p.ttl -= dts * 1000; } E.fx = E.fx.filter((p) => p.ttl > 0); }
  function runThreads() {
    const list = E.threads.slice();
    for (const th of list) if (!th.done && th.wake <= E.t && !E.error) step(th);
    E.threads = E.threads.filter((t) => !t.done);
  }

  // ---------------- drawing ----------------
  function setCanvas(c) { cv = c; g = c.getContext('2d'); render(); }
  function font(px, w) { return (w || 700) + ' ' + px + 'px "Segoe UI","Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif'; }
  function rbox(x, y, w, h, fill, stroke, r) {
    g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r || 8) : g.rect(x, y, w, h);
    g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = 4; g.strokeStyle = stroke; g.stroke(); }
  }
  function render() {
    if (!g) return;
    g.imageSmoothingEnabled = false;
    g.fillStyle = E.bg ? PAL[E.bg] : '#000';
    g.fillRect(0, 0, W * S, H * S);
    if (!E.running && !E.sprites.length) {
      g.fillStyle = 'rgba(255,255,255,.55)'; g.font = font(26); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('模擬器已停止', W * S / 2, H * S / 2 - 14); g.font = font(18, 500); g.fillText('按 ⟳ 重新開始', W * S / 2, H * S / 2 + 20);
      return;
    }
    const sh = E.shake && E.t < E.shake.until ? E.shake.a : 0;
    const cx = Math.round(E.cam.x + (sh ? (Math.random() - 0.5) * 2 * sh : 0)), cy = Math.round(E.cam.y + (sh ? (Math.random() - 0.5) * 2 * sh : 0));
    if (E.bgImg) {
      const bc = IMG.canvas(BACKGROUNDS[E.bgImg].img), bw = bc.width, bh = bc.height;
      const ox = ((Math.round(-E.scroll.ox) % bw) + bw) % bw, oy = ((Math.round(-E.scroll.oy) % bh) + bh) % bh;
      for (let y = -oy; y < H; y += bh) for (let x = -ox; x < W; x += bw) g.drawImage(bc, x * S, y * S, bw * S, bh * S);
    }
    if (E.map) {
      const c0 = Math.floor(cx / 16), r0 = Math.floor(cy / 16);
      for (let r = r0; r <= r0 + 8; r++) for (let c = c0; c <= c0 + 10; c++) {
        const t = tileAt(c, r); if (!t || t === 'sky') continue;
        g.drawImage(IMG.canvas(TILES[t].img), (c * 16 - cx) * S, (r * 16 - cy) * S, 16 * S, 16 * S);
      }
    }
    const list = E.sprites.filter((s) => s.alive).sort((a, b) => a.z - b.z || a.id - b.id);
    for (const s of list) g.drawImage(s.cv, (Math.floor(s.left) - cx) * S, (Math.floor(s.top) - cy) * S, s.w * S, s.h * S);
    for (const p of E.fx) { g.fillStyle = p.c; g.globalAlpha = Math.min(1, p.ttl / 300); g.fillRect(Math.round(p.x - cx) * S, Math.round(p.y - cy) * S, S * 2, S * 2); }
    g.globalAlpha = 1;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const s of list) {
      if (s.say === null || s.say === '') continue;
      g.font = font(18, 700);
      const tw = Math.min(W * S - 8, g.measureText(s.say).width + 20), bx = clamp((s.x - cx) * S - tw / 2, 4, W * S - tw - 4), by = Math.max(4, (s.top - cy) * S - 40);
      rbox(bx, by, tw, 32, '#fff', '#000', 8);
      g.fillStyle = '#000'; g.fillText(s.say, bx + tw / 2, by + 17, tw - 12);
    }
    if (E.life !== null) {
      const n = Math.max(0, E.life);
      if (n <= 5) for (let i = 0; i < n; i++) g.drawImage(HEART, (2 + i * 8) * S, 2 * S, 7 * S, 6 * S);
      else { g.drawImage(HEART, 2 * S, 2 * S, 7 * S, 6 * S); g.font = font(22); g.textAlign = 'left'; outlineText('x' + n, 11 * S, 5.5 * S, '#fff'); }
    }
    if (E.score !== null) {
      g.font = font(22); const t = String(E.score), tw = g.measureText(t).width + 18;
      rbox(W * S - tw - 6, 6, tw, 32, '#fff', '#000', 6); g.fillStyle = '#000'; g.textAlign = 'center'; g.fillText(t, W * S - 6 - tw / 2, 23);
    }
    if (E.countdown !== null) {
      g.font = font(22); const t = (Math.ceil(E.countdown / 100) / 10).toFixed(1), tw = 72;
      rbox(W * S / 2 - tw / 2, 6, tw, 32, '#fff', '#000', 6); g.fillStyle = E.countdown < 5000 ? '#d00' : '#000'; g.textAlign = 'center'; g.fillText(t, W * S / 2, 23);
    }
    if (E.splash !== null) {
      rbox(10, H * S - 120, W * S - 20, 108, '#fff', '#3b3b4f', 12);
      g.fillStyle = '#111'; g.font = font(24); g.textAlign = 'center'; wrap(E.splash, W * S / 2, H * S - 80, W * S - 70, 30);
      g.fillStyle = '#ff4f64'; g.beginPath(); g.arc(W * S - 34, H * S - 32, 13, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.font = font(16); g.fillText('A', W * S - 34, H * S - 31);
    }
    if (E.over) {
      const k = Math.min(1, (E.t - E.over.t) / 400);
      g.fillStyle = 'rgba(0,0,0,' + 0.45 * k + ')'; g.fillRect(0, 0, W * S, H * S);
      const bw = 440, bh = 150, bx = (W * S - bw) / 2, by = (H * S - bh) / 2 - (1 - k) * 60;
      rbox(bx, by, bw, bh, E.over.win ? '#fff609' : '#ff2121', '#000', 14);
      g.fillStyle = '#000'; g.font = font(44, 800); g.textAlign = 'center';
      g.fillText(E.over.win ? '你贏了！' : '遊戲結束', W * S / 2, by + 56);
      g.font = font(22, 700); g.fillText(E.over.win ? 'YOU WIN!' : 'GAME OVER', W * S / 2, by + 96);
      if (E.score !== null) { g.font = font(20, 600); g.fillText('分數 ' + E.score, W * S / 2, by + 128); }
    }
  }
  function outlineText(t, x, y, c) { g.lineWidth = 5; g.strokeStyle = '#000'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }
  function wrap(t, x, y, maxW, lh) {
    const lines = []; let cur = '';
    for (const ch of Array.from(t)) { if (g.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch; } else cur += ch; }
    lines.push(cur);
    const sy = y - (Math.min(lines.length, 3) - 1) * lh / 2;
    lines.slice(0, 3).forEach((l, i) => g.fillText(l, x, sy + i * lh));
  }

  return { E, API, NAMES, Sprite, by, byPrefix, start, stop, frame, setCanvas, render, find: (k) => E.sprites.filter((s) => s.alive && s.kind === k), tileAt };
})();
