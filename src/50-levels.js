// Curriculum: four MakeCode Arcade game genres, 40 levels each (20 new-concept levels, each followed by a review level), every track starting from the basics.
// Each level adds a few blocks to the toolbox, has a starter, a solution, a checklist and a hint.
const LV = (() => {
  // ---------- tiny builders for Blockly JSON ----------
  const n = (v) => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
  const t = (s) => ({ shadow: { type: 'text', fields: { TEXT: s } } });
  const blk = (b) => ({ block: b });
  const num = (v) => (typeof v === 'object' ? v : n(v));
  const rnd = (a, b) => ({ shadow: { type: 'math_number', fields: { NUM: a } }, block: { type: 'math_random_int', inputs: { FROM: n(a), TO: n(b) } } });
  const vget = (name) => ({ shadow: { type: 'math_number', fields: { NUM: 0 } }, block: { type: 'variables_get', fields: { VAR: { name } } } });
  const vr = (name) => ({ name });
  function chain(list) { list = list.filter(Boolean); for (let i = list.length - 2; i >= 0; i--) list[i].next = { block: list[i + 1] }; return list[0]; }
  const B = (type, fields, inputs) => { const o = { type }; if (fields) o.fields = fields; if (inputs) o.inputs = inputs; return o; };
  const EV = (type, fields, body, inputs) => { const o = B(type, fields, Object.assign({}, inputs || {})); if (body && body.length) o.inputs.DO = { block: chain(body) }; return o; };
  const WS = (...tops) => ({ blocks: { languageVersion: 0, blocks: tops.filter(Boolean) } });
  const gimg = (k) => GALLERY[k].img;
  // MakeCode-shaped pieces: sprite arguments are variable reporters, kinds and images are shadow pills
  const sv = (name) => ({ block: { type: 'variables_get', fields: { VAR: { name } } } });
  const imgS = (img) => ({ shadow: { type: 'img_picker', fields: { IMG: img } } });
  const kindS = (k) => ({ shadow: { type: 'spritekind', fields: { KIND: k } } });
  const create = (k, img) => ({ type: 'sp_create', inputs: { IMG: imgS(img || IMG.blank(16, 16)), KIND: kindS(k) } });
  const setVar = (v, blockValue) => ({ type: 'variables_set', fields: { VAR: { name: v } }, inputs: { VALUE: { block: blockValue } } });
  const mk = (v, k, img) => setVar(v, create(k, img ? gimg(img) : null));
  const pos = (v, x, y) => B('sp_set_pos', null, { VAR: sv(v), X: num(x), Y: num(y) });
  const setp = (v, p, val) => B('sp_set_prop', { P: p }, { VAR: sv(v), V: num(val) });
  const move = (v, vx, vy) => (vx === 100 && vy === 100 ? { type: 'ct_move', inputs: { VAR: sv(v) } } : { type: 'ct_move', extraState: { expanded: true }, inputs: { VAR: sv(v), VX: n(vx), VY: n(vy) } });
  const flag = (v, f) => B('sp_flag', { F: f, ON: 'true' }, { VAR: sv(v) });
  const stay = (v) => flag(v, 'StayInScreen');
  const bounce = (v) => flag(v, 'BounceOnWall');
  const place = (v, tile) => B('sc_place_random', { T: tile }, { VAR: sv(v) });
  const camera = (v) => B('sc_camera', null, { VAR: sv(v) });
  const score = (d) => ({ type: 'in_change_score', inputs: { V: n(d) } });
  const life = (d) => ({ type: 'in_change_life', inputs: { V: n(d) } });
  const setLife = (v) => ({ type: 'in_set_life', inputs: { V: n(v) } });
  const destroy = (v) => B('sp_destroy', null, { VAR: sv(v) });
  const destroyFx = (v, fx) => ({ type: 'sp_destroy', extraState: { expanded: true }, fields: { FX: fx }, inputs: { VAR: sv(v) } });
  const follow = (v, t2, speed) => ({ type: 'sp_follow', extraState: { expanded: true }, inputs: { VAR: sv(v), T: sv(t2), V: n(speed) } });
  const shoot = (vx, vy) => setVar('projectile', { type: 'sp_projectile', inputs: { FROM: sv('mySprite'), IMG: imgS(gimg('bolt')), VX: n(vx), VY: n(vy) } });
  const hitting = (v) => B('sc_hitting', { D: 'Bottom' }, { VAR: sv(v) });
  const sound = (k) => B('mu_play', { S: k, M: 'InBackground' });
  const overlap = (ka, kb, body) => EV('sp_on_overlap', { A: vr('sprite'), B: vr('otherSprite') }, body, { KA: kindS(ka), KB: kindS(kb) });
  const onTile = (tile, body) => EV('sc_on_tile', { A: vr('sprite'), T: tile, L: vr('location') }, body, { K: kindS('Player') });
  const onA = (body) => EV('ct_on_button', { BTN: 'A', E: 'Pressed' }, body);
  const every = (ms, body) => EV('gm_on_interval', null, body, { MS: n(ms) });
  const start = (body) => EV('mc_on_start', null, body);
  const winIf = (k) => EV('gm_on_update', null, [{ type: 'lg_if', inputs: { C: blk({ type: 'logic_compare', fields: { OP: 'GTE' }, inputs: { A: blk(B('in_score')), B: n(k) } }), DO: blk(B('gm_over', { WIN: 'true' })) } }]);

  // ---------- toolbox catalogue: key -> [category, item] ----------
  const KIT = {
    on_start: ['loops', B('mc_on_start')], forever: ['loops', B('mc_forever')], pause: ['loops', { type: 'mc_pause', inputs: { MS: n(100) } }],
    repeat: ['loops', { type: 'controls_repeat_ext', inputs: { TIMES: n(4) } }],
    sprite_player: ['sprites', mk('mySprite', 'Player'), '建立（Create）'],
    sprite_reporter: ['sprites', create('Player'), '建立（Create）'],
    sprite_food: ['sprites', mk('food', 'Food'), '建立（Create）'],
    sprite_enemy: ['sprites', mk('enemy1', 'Enemy'), '建立（Create）'],
    set_vel: ['sprites', { type: 'sp_set_vel', inputs: { VAR: sv('mySprite'), VX: n(50), VY: n(50) } }, '物理（Physics）'],
    set_pos: ['sprites', { type: 'sp_set_pos', inputs: { VAR: sv('mySprite'), X: n(0), Y: n(0) } }, '物理（Physics）'],
    set_prop: ['sprites', { type: 'sp_set_prop', fields: { P: 'x' }, inputs: { VAR: sv('mySprite'), V: n(0) } }, '物理（Physics）'],
    change_prop: ['sprites', { type: 'sp_change_prop', fields: { P: 'x' }, inputs: { VAR: sv('mySprite'), V: n(0) } }, '物理（Physics）'],
    get_prop: ['sprites', { type: 'sp_get_prop', fields: { P: 'x' }, inputs: { VAR: sv('mySprite') } }, '物理（Physics）'],
    follow: ['sprites', { type: 'sp_follow', inputs: { VAR: sv('enemy1'), T: sv('mySprite') } }, '物理（Physics）'],
    stay: ['sprites', B('sp_flag', { F: 'StayInScreen', ON: 'true' }, { VAR: sv('mySprite') }), '物理（Physics）'],
    bounce: ['sprites', B('sp_flag', { F: 'BounceOnWall', ON: 'true' }, { VAR: sv('mySprite') }), '物理（Physics）'],
    flag: ['sprites', B('sp_flag', { F: 'AutoDestroy', ON: 'true' }, { VAR: sv('mySprite') }), '物理（Physics）'],
    say: ['sprites', { type: 'sp_say', inputs: { VAR: sv('mySprite'), T: t(':)') } }, '特效（Effects）'],
    destroy: ['sprites', B('sp_destroy', null, { VAR: sv('mySprite') }), '特效（Effects）'],
    destroy_fx: ['sprites', destroyFx('otherSprite', 'fire'), '特效（Effects）'],
    projectile_up: ['sprites', shoot(0, -150), '投射物（Projectiles）'],
    projectile_right: ['sprites', shoot(200, 0), '投射物（Projectiles）'],
    on_overlap: ['sprites', overlap('Player', 'Food'), '重疊（Overlaps）'],
    move: ['controller', { type: 'ct_move', inputs: { VAR: sv('mySprite') } }],
    move_v: ['controller', move('mySprite', 0, 100)],
    move_h: ['controller', move('mySprite', 100, 0)],
    on_button: ['controller', B('ct_on_button', { BTN: 'A', E: 'Pressed' })], is_pressed: ['controller', B('ct_is_pressed', { BTN: 'A' })],
    on_update: ['game', B('gm_on_update')], on_interval: ['game', { type: 'gm_on_interval', inputs: { MS: n(500) } }],
    game_over: ['game', B('gm_over', { WIN: 'true' })], splash: ['game', { type: 'gm_splash', inputs: { T: t('') } }],
    music: ['music', sound('pewPew')],
    bg_color: ['scene', B('sc_bg', { C: 9 }), '背景（Background）'],
    bg_img: ['scene', B('sc_bg_img', { I: 'stars' }), '背景（Background）'], scroll: ['scene', { type: 'sc_scroll', inputs: { VX: n(-50), VY: n(0) } }, '背景（Background）'],
    tilemap_meadow: ['scene', B('sc_tilemap', { M: 'meadow' }), '圖塊地圖（Tilemaps）'], tilemap_hills: ['scene', B('sc_tilemap', { M: 'hills' }), '圖塊地圖（Tilemaps）'],
    on_tile_flag: ['scene', onTile('flag'), '圖塊地圖（Tilemaps）'], on_tile_coin: ['scene', onTile('coin'), '圖塊地圖（Tilemaps）'], on_tile_lava: ['scene', onTile('lava'), '圖塊地圖（Tilemaps）'],
    set_tile: ['scene', B('sc_set_tile', { L: vr('location'), T: 'sky' }), '圖塊地圖（Tilemaps）'],
    place_start: ['scene', place('mySprite', 'start'), '位置（Locations）'], place_sand: ['scene', place('food', 'sand'), '位置（Locations）'],
    hitting: ['scene', hitting('mySprite'), '位置（Locations）'],
    camera: ['scene', camera('mySprite'), '鏡頭（Camera）'],
    score_set: ['info', { type: 'in_set_score', inputs: { V: n(0) } }, '分數（Score）'], score_change: ['info', score(1), '分數（Score）'], score_get: ['info', B('in_score'), '分數（Score）'],
    life_set: ['info', setLife(3), '生命值（Life）'], life_change: ['info', life(-1), '生命值（Life）'], life_get: ['info', B('in_life'), '生命值（Life）'],
    countdown: ['info', { type: 'in_countdown', inputs: { V: n(10) } }, '倒數（Countdown）'], on_countdown: ['info', B('in_on_countdown'), '倒數（Countdown）'],
    if: ['logic', { type: 'lg_if', inputs: { C: { shadow: { type: 'logic_boolean', fields: { BOOL: 'TRUE' } } } } }],
    ifelse: ['logic', { type: 'lg_ifelse', inputs: { C: { shadow: { type: 'logic_boolean', fields: { BOOL: 'TRUE' } } } } }],
    compare: ['logic', { type: 'logic_compare', fields: { OP: 'GTE' }, inputs: { A: n(0), B: n(0) } }], and_or: ['logic', B('logic_operation')], not: ['logic', B('logic_negate')],
    variables: ['variables', null],
    number: ['math', { type: 'math_number', fields: { NUM: 0 } }], arith: ['math', { type: 'math_arithmetic', inputs: { A: n(0), B: n(0) } }], random: ['math', { type: 'math_random_int', inputs: { FROM: n(0), TO: n(10) } }],
  };
  const ORDER = ['sprites', 'controller', 'game', 'music', 'scene', 'info', 'loops', 'logic', 'variables', 'math', 'animation', 'functions', 'arrays', 'text'];
  function toolbox(level) {
    const keys = new Set();
    level.track.levels.slice(0, level.idx).forEach((l) => l.adds.forEach((k) => keys.add(k)));
    const byCat = {};
    Object.keys(KIT).forEach((k) => { if (!keys.has(k)) return; const [c, item, group] = KIT[k]; (byCat[c] = byCat[c] || []).push({ item, group }); if (k === 'sprite_player' && !keys.has('sprite_reporter')) byCat[c].push({ item: KIT.sprite_reporter[1], group }); });
    const contents = [];
    ORDER.forEach((c) => {
      if (!byCat[c]) return;
      if (c === 'loops' && contents.length) contents.push({ kind: 'sep' });
      const cat = { kind: 'category', name: CAT[c].name, colour: CAT[c].c, toolboxitemid: c };
      if (c === 'variables') cat.custom = 'VARIABLE';
      else if (c === 'functions') cat.custom = 'PROCEDURE';
      else {
        cat.contents = []; let g = null;
        byCat[c].forEach(({ item, group }) => { if (group && group !== g) { cat.contents.push({ kind: 'label', text: group }); g = group; } cat.contents.push(Object.assign({ kind: 'block' }, item)); });
      }
      contents.push(cat);
    });
    return { kind: 'categoryToolbox', contents };
  }

  // ---------- workspace queries ----------
  function Q(ws) {
    const all = ws.getAllBlocks(false).filter((b) => b.isEnabled() && !b.isShadow());
    const root = (b) => b.getRootBlock().type;
    const DEF = { VX: 100, VY: 100, V: 100 };
    const numIn = (b, k) => { if (!b.getInput(k)) return k in DEF ? DEF[k] : NaN; const c = b.getInputTargetBlock(k); return c && c.type === 'math_number' ? +c.getFieldValue('NUM') : NaN; };
    const kin = (b, k) => { const c = b.getInputTargetBlock(k); return c && c.type === 'spritekind' ? c.getFieldValue('KIND') : ''; };
    const inType = (b, k) => { const c = b.getInputTargetBlock(k); return c ? c.type : ''; };
    const inVar = (b, k) => { const c = b.getInputTargetBlock(k || 'VAR'); return c && c.type === 'variables_get' ? c.getField('VAR').getVariable().name : ''; };
    const kindOf = (b) => kin(b, 'KIND');
    const imgOf = (b) => { const c = b.getInputTargetBlock('IMG'); return c ? c.getFieldValue('IMG') : ''; };
    return {
      all, numIn, kin, inType, inVar, kindOf, imgOf,
      has: (type, f) => all.some((b) => b.type === type && (!f || f(b))),
      inside: (evt, type, f) => all.some((b) => b.type === type && root(b) === evt && (!f || f(b))),
      within: (evt, type, f) => all.some((b) => b.type === type && (!f || f(b)) && (() => { let p = b.getSurroundParent(); while (p) { if (p.type === evt) return true; p = p.getSurroundParent(); } return false; })()),
      fv: (b, k) => b.getFieldValue(k),
      vname: (b, k) => { const v = b.getField(k) && b.getField(k).getVariable && b.getField(k).getVariable(); return v ? v.name : ''; },
      desc: (b, type) => b.getDescendants(false).some((d) => d.type === type),
    };
  }
  const chip = (txt, cat) => '<span class="blk" style="background:' + CAT[cat].c + ';' + (cat === 'text' ? 'color:#333' : '') + '">' + txt + '</span>';
  // ---------- runtime evidence (what the program actually did, booked per event) ----------
  const by = (tag) => ENG.by(tag);
  const st = (k) => by('start')[k] || 0;
  const ov = (a, b, k) => (by('ov:' + a + '|' + b)[k] || 0) + (by('ov:' + b + '|' + a)[k] || 0);
  const anyKey = (tag, pre) => Object.keys(by(tag)).some((k) => k.startsWith(pre));
  const fresh = (tag, f) => ENG.E.stats.enemies.filter((e) => e.tag === tag && f(e)).length;
  const spreadX = (tag) => new Set(ENG.E.stats.enemies.filter((e) => e.tag === tag).map((e) => Math.round(e.x / 12))).size;
  const spreadY = (tag) => new Set(ENG.E.stats.enemies.filter((e) => e.tag === tag).map((e) => Math.round(e.y / 12))).size;
  const spread = (k) => new Set(ENG.find(k).map((s2) => Math.round(s2.x / 16) + ',' + Math.round(s2.y / 16))).size;
  const faster = (tag) => { const v = ENG.E.stats.enemies.filter((e) => e.tag === tag).map((e) => Math.hypot(e.vx, e.vy)); return v.length >= 4 && Math.max(...v.slice(-3)) >= Math.min(...v.slice(0, 2)) + 9; };
  // common checks. "s" = the blocks are there (shown as a hint while editing); "r" = it really happened in the simulator.
  const C = {
    player: { t: '在「當開機時」建立一個 Player 角色，並選一張圖', s: (q) => q.inside('mc_on_start', 'sp_create', (b) => q.kindOf(b) === 'Player' && !IMG.isBlank(q.imgOf(b))), r: () => st('created:Player') > 0 },
    shown: { t: '角色出現在模擬器上', r: () => ENG.find('Player').some((s2) => !s2.cv.box.empty) },
    moved: { t: '在模擬器裡用方向鍵移動主角', r: (E) => E.stats.moved >= 40 },
    fire: (tag, dir, n2, txt) => ({ t: txt, r: () => (by(tag)['fired:Player:' + dir] || 0) >= n2 }),
    win: { t: '遊戲勝利！', r: (E) => E.stats.over === 'win' },
    // a level that is about enemies cannot be passed without a real Enemy sprite
    enemy: (txt, more) => ({ t: txt, r: (E) => (E.stats.created.Enemy || 0) > 0 && more(E) }),
    winBy: (tag, minScore, txt) => ({ t: txt, r: (E) => E.stats.over === 'win' && E.stats.winCtx === tag && E.stats.winScore >= minScore }),
    chased: (sec) => ({ t: '被史萊姆追著跑，存活 ' + sec + ' 秒', r: (E) => E.stats.time >= sec * 1000 && E.life > 0 && !E.over && E.stats.followMs >= (sec - 5) * 1000 }),
    rain: (sec) => ({ t: '敵人不斷出現，存活 ' + sec + ' 秒', r: (E) => E.stats.time >= sec * 1000 && E.life > 0 && !E.over && (by('iv')['created:Enemy'] || 0) >= sec - 3 }),
    overlap: (a, b2, txt) => ({ t: txt, s: (q) => q.has('sp_on_overlap', (b) => (q.kin(b, 'KA') === a && q.kin(b, 'KB') === b2) || (q.kin(b, 'KA') === b2 && q.kin(b, 'KB') === a)), r: () => !!(ENG.E.stats.by['ov:' + a + '|' + b2] || ENG.E.stats.by['ov:' + b2 + '|' + a]) }),
  };

  // =====================================================================
  // Track 1 — 上方視角動作（Zelda-like）
  // =====================================================================
  const T1 = { id: 'topdown', name: '上方視角動作', short: '動作', icon: '🗡', desc: '在迷宮裡移動、收集寶石、躲避追擊的史萊姆，最後走到終點旗。', levels: [] };
  const t1base = () => [B('sc_tilemap', { M: 'meadow' }), mk('mySprite', 'Player', 'hero'), place('mySprite', 'start'), move('mySprite', 100, 100), camera('mySprite')];
  const gem = () => [mk('food', 'Food', 'gem'), place('food', 'sand')];
  const eatAgain = () => overlap('Player', 'Food', [score(1), place('otherSprite', 'sand')]);
  const slime = () => [mk('enemy1', 'Enemy', 'slime'), place('enemy1', 'sand'), follow('enemy1', 'mySprite', 25), setLife(3)];
  const hurtMove = () => overlap('Player', 'Enemy', [life(-1), place('otherSprite', 'sand')]);
  T1.levels = [
    { title: '建立主角', adds: ['on_start', 'sprite_player'], start: () => WS(start([])), sol: () => WS(start([mk('mySprite', 'Player', 'hero')])),
      story: 'Arcade 遊戲裡的每個角色都叫做 <b>Sprite（角色）</b>。先讓主角出現在螢幕上！',
      steps: '從 ' + chip('角色', 'sprites') + ' 拖出 ' + chip('變數 mySprite 設為 角色 … 類別 Player', 'sprites') + '，放進 ' + chip('當開機時', 'loops') + '。點灰色框裡的<b>白色方格</b>，到「圖庫」挑一張圖。',
      checks: [C.player, C.shown], hint: '「當開機時」在 <b>迴圈</b> 分類。「變數 mySprite 設為」積木要卡進它的嘴巴裡。' },
    { title: '用方向鍵移動', adds: ['move', 'stay'], start: 'prev', sol: () => WS(start([mk('mySprite', 'Player', 'hero'), move('mySprite', 100, 100), stay('mySprite')])),
      story: '讓玩家用方向鍵控制主角，而且不會跑出螢幕。',
      steps: '在建立角色下面接 ' + chip('使用按鍵移動 mySprite', 'controller') + ' 和 ' + chip('設定 mySprite 留在螢幕內 開啟', 'sprites') + '。用鍵盤 <kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> 試試。',
      checks: [{ t: '開機時「使用按鍵移動」主角', s: (q) => q.inside('mc_on_start', 'ct_move'), r: () => st('move:Player') > 0 }, { t: '主角「留在螢幕內」開啟', s: (q) => q.inside('mc_on_start', 'sp_flag', (b) => q.fv(b, 'F') === 'StayInScreen'), r: () => st('flag:StayInScreen:Player:true') > 0 }, C.moved], hint: '移動積木要放在建立角色的<b>下面</b>。把紅色的 mySprite 變數放進圓洞裡。' },
    { title: '地圖與鏡頭', adds: ['tilemap_meadow', 'place_start', 'camera'], start: 'prev', sol: () => WS(start(t1base())),
      story: '真正的冒險需要一張大地圖！地圖比螢幕大，所以要讓<b>鏡頭跟著主角</b>移動。',
      steps: '用 ' + chip('設定圖塊地圖為', 'scene') + ' 選「草原迷宮」，' + chip('將 mySprite 放在隨機 起點 的上方', 'scene') + '，最後加 ' + chip('鏡頭跟隨角色 mySprite', 'scene') + '。磚牆會擋住角色，不用「留在螢幕內」了。',
      checks: [{ t: '開機時設定地圖', r: () => anyKey('start', 'map:') }, { t: '先有地圖，再把主角放在起點格子上', r: () => st('placed:Player:start') > 0 }, { t: '鏡頭跟隨主角', r: () => st('camera:Player') > 0 }, { t: '走動時鏡頭跟著移動', r: (E) => E.stats.camMoved }],
      hint: '「設定圖塊地圖」要放在建立角色<b>之前</b>，否則角色會找不到起點格子。' },
    { title: '收集寶石', adds: ['sprite_food', 'place_sand', 'on_overlap', 'score_change'], start: 'prev', sol: () => WS(start(t1base().concat(gem())), eatAgain()),
      story: '迷宮的沙地上藏著寶石。碰到寶石就加 1 分，寶石再跑到別的沙地。',
      steps: '建立 ' + chip('變數 food 設為 角色 … 類別 Food', 'sprites') + '，用 ' + chip('將 food 放在隨機 沙地 的上方', 'scene') + '。拖出 ' + chip('當 sprite 的類別 Player 重疊 otherSprite 的類別 Food 時', 'sprites') + '，裡面放 ' + chip('分數變更 1', 'info') + ' 和「將 otherSprite 放在隨機 沙地 的上方」。',
      checks: [{ t: '開機時建立 Food 寶石並放在沙地上', r: () => st('created:Food') > 0 && st('placed:Food:sand') > 0 }, C.overlap('Player', 'Food', 'Player 碰到 Food 的重疊事件'), { t: 'Player 碰到 Food（寶石）的重疊事件裡：分數變更 1、把 otherSprite 放到隨機沙地', s: (q) => q.within('sp_on_overlap', 'in_change_score') && q.within('sp_on_overlap', 'sc_place_random', (b) => q.inVar(b) === 'otherSprite' && q.fv(b, 'T') === 'sand') }, { t: '走過去吃寶石：加分，寶石跑到別的沙地', r: () => ov('Player', 'Food', 'score') > 0 && ov('Player', 'Food', 'placed:Food:sand') > 0, k: 'play' }, { t: '吃寶石拿到 3 分', r: () => ov('Player', 'Food', 'score') >= 3 }],
      hint: '重疊事件裡的 <b>otherSprite</b> 就是被碰到的寶石。' },
    { title: '追擊的史萊姆', adds: ['sprite_enemy', 'follow', 'life_set', 'life_change'], start: 'prev', sol: () => WS(start(t1base().concat(gem(), slime())), eatAgain(), hurtMove()),
      story: '史萊姆會一直<b>跟著</b>你！碰到它會扣 1 條命。',
      steps: '建立 ' + chip('變數 enemy1 設為 角色 … 類別 Enemy', 'sprites') + ' 放在沙地，加 ' + chip('角色 enemy1 跟隨角色 mySprite ⊕ 速度 25', 'sprites') + ' 和 ' + chip('設定生命值為 3', 'info') + '。再做 Player 與 Enemy 的重疊事件：' + chip('生命值變更 -1', 'info') + '，並把史萊姆放回隨機沙地。',
      checks: [C.enemy('開機時建立 Enemy 史萊姆並放在沙地上', () => st('placed:Enemy:sand') > 0), { t: '史萊姆真的在追主角（追 3 秒以上）', r: (E) => E.stats.followMs >= 3000 }, { t: '開機時設定生命值', r: () => st('lifeSet') > 0 }, { t: '被史萊姆碰到：扣 1 命，並把史萊姆移走', r: () => ov('Player', 'Enemy', 'life') < 0 && ov('Player', 'Enemy', 'placed:Enemy:sand') > 0 }, C.chased(20)],
      hint: '按積木右邊的 ⊕ 就能設定速度，25 到 40 剛好。扣命後一定要把史萊姆移走，不然會一直扣。' },
    { title: '倒數挑戰', adds: ['countdown', 'on_update', 'if', 'compare', 'score_get', 'game_over'], start: 'prev',
      sol: () => WS(start(t1base().concat(gem(), slime(), [{ type: 'in_countdown', inputs: { V: n(60) } }])), eatAgain(), hurtMove(), winIf(5)),
      story: '在時間內收集 5 顆寶石就獲勝！這需要<b>條件判斷</b>。',
      steps: '在開機時加 ' + chip('開始倒數 60 (秒)', 'info') + '。拖出 ' + chip('當遊戲更新時', 'game') + '，放 ' + chip('如果 … 則', 'logic') + '：條件用 ' + chip('分數 ≥ 5', 'logic') + '，裡面放 ' + chip('遊戲結束 贏', 'game') + '。',
      checks: [{ t: '開機時開始倒數', r: () => st('countdown') > 0 }, C.enemy('史萊姆還在追你', (E) => E.stats.following > 0), C.winBy('upd', 5, '在「當遊戲更新時」判斷：分數 ≥ 5 才贏')],
      hint: '比較積木在 <b>邏輯</b>。左邊放「分數」（資訊分類），符號選 ≥。' },
    { title: '一次放很多寶石', adds: ['repeat', 'destroy'], start: 'prev',
      sol: () => WS(start(t1base().concat([{ type: 'controls_repeat_ext', inputs: { TIMES: n(6), DO: blk(chain(gem())) } }], slime())), overlap('Player', 'Food', [score(1), destroy('otherSprite')]), hurtMove(), winIf(6)),
      story: '一次放 6 顆寶石，要拖 6 次積木嗎？用<b>迴圈</b>只要寫一次！',
      steps: '把建立寶石的積木放進 ' + chip('重複 6 次', 'loops') + '。吃到寶石改成 ' + chip('銷毀 otherSprite', 'sprites') + '，分數 ≥ 6 時勝利。',
      checks: [{ t: '用「重複」建立多顆寶石', s: (q) => q.within('controls_repeat_ext', 'sp_create', (b) => q.kindOf(b) === 'Food'), r: (E) => (E.stats.startCreated.Food || 0) >= 5 }, { t: '寶石分散在不同的沙地', r: () => st('placed:Food:sand') >= 5 && spread('Food') >= 3 }, { t: '吃到寶石就把它銷毀', r: () => ov('Player', 'Food', 'destroyed:Food') > 0 }, C.winBy('upd', 6, '分數 ≥ 6 時在「當遊戲更新時」獲勝')],
      hint: '「把 food 放在隨機的沙地上面」也要放進迴圈裡，6 顆寶石才不會疊在一起。' },
    { title: '走到終點旗', adds: ['on_tile_flag', 'splash', 'music'], start: 'prev',
      sol: () => WS(start([{ type: 'gm_splash', inputs: { T: t('走到右下角的旗子！') } }].concat(t1base(), slime())), hurtMove(), onTile('flag', [sound('powerUp'), B('gm_over', { WIN: 'true' })])),
      story: '最後一關：穿過迷宮，碰到<b>終點旗</b>就過關！這次要用「碰到格子」的事件。',
      steps: '拖出 ' + chip('當 sprite 的類別 Player 重疊 旗子 在 location 時', 'scene') + '，裡面放 ' + chip('播放 … 在背景', 'music') + ' 和 ' + chip('遊戲結束 贏', 'game') + '。也可以用 ' + chip('顯示文字', 'game') + ' 告訴玩家目標。',
      checks: [{ t: '碰到旗子格子的事件', s: (q) => q.has('sc_on_tile', (b) => q.fv(b, 'T') === 'flag' && q.desc(b, 'gm_over')) }, C.enemy('迷宮裡還有追擊的史萊姆', (E) => E.stats.following > 0), C.winBy('tile:Player|flag', 0, '主角真的走到旗子上獲勝')],
      hint: '「重疊圖塊」事件在 <b>場景</b> 分類，記得把圖塊選成旗子。' },
  ];

  // =====================================================================
  // Track 2 — 上方視角射擊（Space-shooter）
  // =====================================================================
  const T2 = { id: 'shooter', name: '上方視角射擊', short: '射擊', icon: '🚀', desc: '駕駛火箭往上發射，擊落從天而降的幽浮，越來越快也不怕！', levels: [] };
  const ship = () => [B('sc_bg', { C: 15 }), mk('mySprite', 'Player', 'rocket'), pos('mySprite', 80, 100), move('mySprite', 100, 100), stay('mySprite')];
  const shootUp = () => onA([shoot(0, -150), sound('pewPew')]);
  const ufoRain = (vy) => every(1000, [mk('enemy1', 'Enemy', 'ufo'), pos('enemy1', rnd(10, 150), 0), B('sp_set_prop', { P: 'vy' }, { VAR: sv('enemy1'), V: vy || n(40) }), flag('enemy1', 'AutoDestroy')]);
  const zap = () => overlap('Projectile', 'Enemy', [destroy('sprite'), destroyFx('otherSprite', 'fire'), score(1)]);
  const crash = () => overlap('Player', 'Enemy', [life(-1), destroyFx('otherSprite', 'disintegrate')]);
  T2.levels = [
    { title: '建立火箭', adds: ['on_start', 'sprite_player'], start: () => WS(start([])), sol: () => WS(start([mk('mySprite', 'Player', 'rocket')])),
      story: '射擊遊戲的主角是一艘火箭。先讓它出現！', steps: '從 ' + chip('角色', 'sprites') + ' 拖出 ' + chip('變數 mySprite 設為 角色 … 類別 Player', 'sprites') + ' 放進 ' + chip('當開機時', 'loops') + '，到圖庫挑「火箭」。',
      checks: [C.player, C.shown], hint: '點積木上灰色框裡的白色方格，就能打開圖庫。' },
    { title: '火箭就位', adds: ['set_pos', 'move', 'stay', 'bg_color'], start: 'prev', sol: () => WS(start(ship())),
      story: '把火箭放到畫面下方，換上太空的黑色背景，讓它能左右上下移動。',
      steps: chip('設定背景顏色為', 'scene') + ' 選黑色，' + chip('角色 mySprite 的位置設為 x 80 y 100', 'sprites') + '，再加 ' + chip('使用按鍵移動', 'controller') + ' 和 ' + chip('留在螢幕內', 'sprites') + '。',
      checks: [{ t: '背景換成太空色', r: () => st('bgColor') > 0 }, { t: '火箭放在畫面下方（y 大於 80）', s: (q) => q.inside('mc_on_start', 'sp_set_pos', (b) => q.numIn(b, 'Y') > 80), r: () => ENG.find('Player').some((p2) => p2.y > 70) }, { t: '使用按鍵移動並留在螢幕內', r: () => st('move:Player') > 0 && st('flag:StayInScreen:Player:true') > 0 }, C.moved], hint: '螢幕寬 160、高 120，y = 100 就在下面。' },
    { title: '按 A 發射', adds: ['on_button', 'projectile_up', 'music'], start: 'prev', sol: () => WS(start(ship()), shootUp()),
      story: '按下 A 鍵，火箭往上發射能量彈！', steps: '拖出 ' + chip('當按鍵 A 按下 時', 'controller') + '，放入 ' + chip('變數 projectile 設為 從 mySprite 發射投射物', 'sprites') + '（vy = -150 往上），再加 ' + chip('播放 … 在背景', 'music') + '。鍵盤 <kbd>空白鍵</kbd> 就是 A。',
      checks: [C.fire('btn:A', 'up', 3, '按 A 往上發射 3 次')], hint: 'vy 是上下速度，負數代表往上。' },
    { title: '幽浮從天而降', adds: ['on_interval', 'sprite_enemy', 'set_prop', 'random', 'flag'], start: 'prev', sol: () => WS(start(ship()), shootUp(), ufoRain()),
      story: '幽浮每秒從天上掉下來。飛出畫面的幽浮要<b>自動銷毀</b>，不然會越積越多。',
      steps: '用 ' + chip('每隔 1000 毫秒更新遊戲時', 'game') + '：建立 ' + chip('變數 enemy1 設為 角色 … 類別 Enemy', 'sprites') + '、位置 x = ' + chip('隨機選取 10 到 150', 'math') + ' y = 0、' + chip('將 enemy1 vy 設為 40', 'sprites') + '、' + chip('設定 enemy1 自動銷毀 開啟', 'sprites') + '。',
      checks: [{ t: '每隔 1 秒建立一個 Enemy', r: () => by('iv')['created:Enemy'] >= 3 }, { t: '幽浮往下掉（vy 正數）', r: () => fresh('iv', (e) => e.vy > 0) >= 3 }, { t: '出現的位置是隨機的', r: () => spreadX('iv') >= 3 }, { t: '飛出畫面的幽浮自動銷毀', r: () => by('iv')['flag:AutoDestroy:Enemy:true'] > 0 }],
      hint: '「設定 mySprite 自動銷毀 開啟」在角色分類，下拉選單可以換成其他設定。' },
    { title: '擊落幽浮', adds: ['on_overlap', 'destroy', 'destroy_fx', 'score_change'], start: 'prev', sol: () => WS(start(ship()), shootUp(), ufoRain(), zap()),
      story: '能量彈打中幽浮：兩個都銷毀，還要有爆炸效果和加分！',
      steps: '做 ' + chip('當 sprite 的類別 Projectile 重疊 otherSprite 的類別 Enemy 時', 'sprites') + '：' + chip('銷毀 sprite', 'sprites') + '、' + chip('銷毀 otherSprite ⊕ 以 火焰 特效', 'sprites') + '、' + chip('分數變更 1', 'info') + '。',
      checks: [C.overlap('Projectile', 'Enemy', 'Projectile 碰到 Enemy 的重疊事件'), { t: '打中時：銷毀子彈，幽浮用特效爆炸', r: () => ov('Projectile', 'Enemy', 'destroyed:Projectile') > 0 && ov('Projectile', 'Enemy', 'fx:Enemy') > 0 }, { t: '擊落 3 架幽浮得分', r: () => ov('Projectile', 'Enemy', 'score') >= 3 }], hint: 'sprite 是能量彈，otherSprite 是幽浮。' },
    { title: '保護火箭', adds: ['life_set', 'life_change'], start: 'prev', sol: () => WS(start(ship().concat([setLife(3)])), shootUp(), ufoRain(), zap(), crash()),
      story: '幽浮撞到火箭會扣命，3 條命用完就輸了。',
      steps: '開機時 ' + chip('設定生命值為 3', 'info') + '。再做 Player 與 Enemy 的重疊事件：' + chip('生命值變更 -1', 'info') + '、用效果銷毀 otherSprite。',
      checks: [{ t: '開機時設定生命值', r: () => st('lifeSet') > 0 }, { t: '被幽浮撞到：扣 1 命，並銷毀那架幽浮', r: () => ov('Player', 'Enemy', 'life') < 0 && ov('Player', 'Enemy', 'destroyed:Enemy') > 0 }, C.rain(15)],
      hint: '一定要銷毀撞到的幽浮，不然它會一直扣你的命。' },
    { title: '越來越快', adds: ['variables', 'arith'], start: 'prev',
      sol: () => WS(start(ship().concat([setLife(3), { type: 'variables_set', fields: { VAR: vr('speed') }, inputs: { VALUE: n(30) } }])), shootUp(), ufoRain(vget('speed')), zap(), crash(), every(5000, [{ type: 'math_change', fields: { VAR: vr('speed') }, inputs: { DELTA: n(10) } }])),
      story: '用<b>變數</b>記住幽浮的速度，每 5 秒讓它變快一點！',
      steps: '在 ' + chip('變數', 'variables') + ' 建立 <b>speed</b>，開機時 ' + chip('設定 speed 為 30', 'variables') + '。幽浮的 vy 改成 ' + chip('speed', 'variables') + '。再做 ' + chip('每隔 5000 毫秒更新遊戲時', 'game') + '：' + chip('變數 speed 改變 10', 'variables') + '。',
      checks: [{ t: '幽浮的速度用變數 speed', s: (q) => q.has('sp_set_prop', (b) => q.fv(b, 'P') === 'vy' && q.inType(b, 'V') === 'variables_get') }, { t: '幽浮真的越來越快', r: () => faster('iv') }, C.rain(12)],
      hint: '變數積木在「變數」分類，先按「建立變數…」取名 speed。' },
    { title: '擊落 10 架就贏', adds: ['on_update', 'if', 'compare', 'score_get', 'game_over', 'splash'], start: 'prev',
      sol: () => WS(start([{ type: 'gm_splash', inputs: { T: t('擊落 10 架幽浮！') } }].concat(ship(), [setLife(3)])), shootUp(), ufoRain(), zap(), crash(), winIf(10)),
      story: '加上勝利條件：分數到 10 就贏！', steps: '用 ' + chip('當遊戲更新時', 'game') + ' + ' + chip('如果 分數 ≥ 10 則', 'logic') + ' + ' + chip('遊戲結束 贏', 'game') + '。',
      checks: [C.winBy('upd', 10, '在「當遊戲更新時」判斷：分數 ≥ 10 才贏'), { t: '分數是擊落幽浮得來的', r: () => ov('Projectile', 'Enemy', 'score') >= 10 }], hint: '比較積木在邏輯分類，符號選 ≥。' },
  ];

  // =====================================================================
  // Track 3 — 側邊視角射擊（Side-scrolling shooter）
  // =====================================================================
  const T3 = { id: 'sideshoot', name: '側邊視角射擊', short: '橫向射擊', icon: '✈', desc: '火箭停在左邊上下閃避，背景往後捲動，向右擊落迎面而來的敵機。', levels: [] };
  const sship = () => [mk('mySprite', 'Player', 'rocket'), pos('mySprite', 20, 60), move('mySprite', 0, 100), stay('mySprite')];
  const sky = () => [B('sc_bg_img', { I: 'stars' }), { type: 'sc_scroll', inputs: { VX: n(-50), VY: n(0) } }];
  const shootRight = () => onA([shoot(200, 0), sound('pewPew')]);
  const wave3 = (wobble) => every(1000, [mk('enemy1', 'Enemy', 'm2'), pos('enemy1', 165, rnd(10, 110)), setp('enemy1', 'vx', -60), wobble ? B('sp_set_prop', { P: 'vy' }, { VAR: sv('enemy1'), V: rnd(-30, 30) }) : null, flag('enemy1', 'AutoDestroy')]);
  T3.levels = [
    { title: '建立戰機', adds: ['on_start', 'sprite_player', 'set_pos'], start: () => WS(start([])), sol: () => WS(start([mk('mySprite', 'Player', 'rocket'), pos('mySprite', 20, 60)])),
      story: '橫向射擊遊戲的主角在畫面<b>左邊</b>。', steps: '建立 Player 角色（選火箭），再用 ' + chip('角色 mySprite 的位置設為 x 20 y 60', 'sprites') + ' 把它放到左邊。',
      checks: [C.player, { t: '戰機在畫面左邊（x 小於 40）', s: (q) => q.inside('mc_on_start', 'sp_set_pos', (b) => q.numIn(b, 'X') < 40), r: () => ENG.find('Player').some((p2) => p2.x < 40) }, C.shown], hint: 'x 越小越靠左。' },
    { title: '只能上下移動', adds: ['move_v', 'stay'], start: 'prev', sol: () => WS(start(sship())),
      story: '戰機只需要上下閃避。把 vx 設成 0，左右鍵就不會動了。', steps: '加 ' + chip('使用按鍵移動 mySprite ⊕ vx 0 vy 100', 'controller') + ' 和 ' + chip('留在螢幕內', 'sprites') + '。',
      checks: [{ t: '移動時 vx = 0（只能上下）', s: (q) => q.inside('mc_on_start', 'ct_move', (b) => q.numIn(b, 'VX') === 0 && q.numIn(b, 'VY') > 0), r: () => st('move:Player') > 0 }, { t: '上下移動', r: (E) => E.stats.moved >= 40 && ENG.find('Player').every((p2) => p2.x < 40) }], hint: 'vx 是左右、vy 是上下。' },
    { title: '背景捲動', adds: ['bg_img', 'scroll'], start: 'prev', sol: () => WS(start(sky().concat(sship()))),
      story: '讓星空往左捲動，看起來就像戰機在往前飛！', steps: chip('設定背景圖片為 星空', 'scene') + '，再加 ' + chip('以 vx -50 vy 0 捲動背景', 'scene') + '。',
      checks: [{ t: '設定背景圖片', r: () => st('bgImage') > 0 }, { t: '背景往左捲動', r: (E) => st('scroll') > 0 && E.scroll.vx < 0 }], hint: 'vx 是負的，背景就往左移。' },
    { title: '向右發射', adds: ['on_button', 'projectile_right', 'music'], start: 'prev', sol: () => WS(start(sky().concat(sship())), shootRight()),
      story: '按 A 鍵向右發射！', steps: chip('當按鍵 A 按下 時', 'controller') + ' 裡放 ' + chip('從 mySprite 發射投射物 … vx 200 vy 0', 'sprites') + ' 和音效。',
      checks: [C.fire('btn:A', 'right', 3, '按 A 向右發射 3 次')], hint: 'vx 正數往右。' },
    { title: '敵機來襲', adds: ['on_interval', 'sprite_enemy', 'set_prop', 'random', 'flag'], start: 'prev', sol: () => WS(start(sky().concat(sship())), shootRight(), wave3(false)),
      story: '敵機每秒從右邊飛進來，高度隨機。', steps: chip('每隔 1000 毫秒更新遊戲時', 'game') + '：建立 Enemy，位置 x 165、y ' + chip('隨機 10 到 110', 'math') + '，' + chip('將 enemy1 vx 設為 -60', 'sprites') + '，' + chip('自動銷毀 開啟', 'sprites') + '。',
      checks: [{ t: '每隔 1 秒建立一架 Enemy', r: () => by('iv')['created:Enemy'] >= 3 }, { t: '敵機從右邊往左飛（vx 負數）', r: () => fresh('iv', (e) => e.vx < 0 && e.x > 100) >= 3 }, { t: '高度是隨機的', r: () => spreadY('iv') >= 3 }],
      hint: 'x = 165 比螢幕寬度 160 還大，敵機會從畫面外飛進來。' },
    { title: '擊落敵機', adds: ['on_overlap', 'destroy', 'destroy_fx', 'score_change'], start: 'prev', sol: () => WS(start(sky().concat(sship())), shootRight(), wave3(false), zap()),
      story: '打中敵機就爆炸、加分！', steps: 'Projectile 與 Enemy 重疊：銷毀 sprite、用效果銷毀 otherSprite、分數加 1。',
      checks: [C.overlap('Projectile', 'Enemy', 'Projectile 碰到 Enemy 的重疊事件'), { t: '打中時：銷毀子彈，敵機用特效爆炸', r: () => ov('Projectile', 'Enemy', 'destroyed:Projectile') > 0 && ov('Projectile', 'Enemy', 'fx:Enemy') > 0 }, { t: '擊落 3 架敵機得分', r: () => ov('Projectile', 'Enemy', 'score') >= 3 }], hint: '可以參考上方射擊路線的做法，邏輯一模一樣！' },
    { title: '敵機亂飄', adds: ['life_set', 'life_change'], start: 'prev', sol: () => WS(start(sky().concat(sship(), [setLife(3)])), shootRight(), wave3(true), zap(), crash()),
      story: '敵機會上下亂飄，還會撞你！', steps: '敵機加上 ' + chip('將 enemy1 vy 設為 隨機 -30 到 30', 'sprites') + '。設定生命值 3，Player 碰到 Enemy 扣命並銷毀敵機。',
      checks: [{ t: '敵機的 vy 是隨機的（會上下飄）', r: () => fresh('iv', (e) => e.vy !== 0) >= 3 && new Set(ENG.E.stats.enemies.filter((e) => e.tag === 'iv').map((e) => Math.round(e.vy))).size >= 3 }, { t: '開機時設定生命值', r: () => st('lifeSet') > 0 }, { t: '被敵機撞到：扣 1 命，並銷毀那架敵機', r: () => ov('Player', 'Enemy', 'life') < 0 && ov('Player', 'Enemy', 'destroyed:Enemy') > 0 }, C.rain(15)],
      hint: '隨機的範圍可以有負數，-30 往上、30 往下。' },
    { title: '勝利條件', adds: ['on_update', 'if', 'compare', 'score_get', 'game_over', 'splash'], start: 'prev', sol: () => WS(start(sky().concat(sship(), [setLife(3)])), shootRight(), wave3(true), zap(), crash(), winIf(10)),
      story: '擊落 10 架敵機就贏！', steps: chip('當遊戲更新時', 'game') + ' + ' + chip('如果 分數 ≥ 10', 'logic') + ' + ' + chip('遊戲結束 贏', 'game') + '。',
      checks: [C.winBy('upd', 10, '在「當遊戲更新時」判斷：分數 ≥ 10 才贏'), { t: '分數是擊落敵機得來的', r: () => ov('Projectile', 'Enemy', 'score') >= 10 }], hint: '條件判斷要放在「當遊戲更新時」，每一刻都會檢查一次。' },
  ];

  // =====================================================================
  // Track 4 — 側邊視角平台（Platformer）
  // =====================================================================
  const T4 = { id: 'platform', name: '側邊視角平台', short: '平台', icon: '🍄', desc: '有重力的世界：左右走、跳上平台、吃金幣、躲開岩漿，抵達終點旗。', levels: [] };
  const plat = () => [B('sc_tilemap', { M: 'hills' }), mk('mySprite', 'Player', 'hero'), place('mySprite', 'start'), setp('mySprite', 'ay', 300), camera('mySprite')];
  const walk = () => move('mySprite', 100, 0);
  const jump = () => onA([{ type: 'lg_if', inputs: { C: blk(hitting('mySprite')), DO: blk(chain([setp('mySprite', 'vy', -180), sound('jumpUp')])) } }]);
  const coins = () => onTile('coin', [B('sc_set_tile', { L: vr('location'), T: 'sky' }), score(1), sound('baDing')]);
  const patrol = () => [mk('enemy1', 'Enemy', 'slime'), pos('enemy1', 200, 90), setp('enemy1', 'ay', 300), setp('enemy1', 'vx', 40), bounce('enemy1'), setLife(3)];
  const bump = () => overlap('Player', 'Enemy', [life(-1), destroyFx('otherSprite', 'disintegrate')]);
  const lava = () => onTile('lava', [life(-1), place('mySprite', 'start')]);
  T4.levels = [
    { title: '建立主角', adds: ['on_start', 'sprite_player'], start: () => WS(start([])), sol: () => WS(start([mk('mySprite', 'Player', 'hero')])),
      story: '平台遊戲的主角要能跑、能跳。先讓它出現！', steps: '建立 Player 角色並選一張圖。', checks: [C.player, C.shown], hint: '圖庫裡的小雞很適合當平台主角。' },
    { title: '地圖、重力與鏡頭', adds: ['tilemap_hills', 'place_start', 'set_prop', 'camera'], start: 'prev', sol: () => WS(start(plat())),
      story: '平台遊戲有<b>重力</b>：設定 <b>ay（往下的加速度）</b>，角色就會掉到地面上。',
      steps: chip('設定圖塊地圖為 跳跳山丘', 'scene') + '，把角色放在起點，' + chip('將 mySprite ay 設為 300', 'sprites') + '，再 ' + chip('鏡頭跟隨角色', 'scene') + '。',
      checks: [{ t: '開機時設定地圖並把主角放在起點', r: () => anyKey('start', 'map:') && st('placed:Player:start') > 0 }, { t: '設定重力 ay（正數）', s: (q) => q.inside('mc_on_start', 'sp_set_prop', (b) => q.fv(b, 'P') === 'ay' && q.numIn(b, 'V') > 0), r: () => ENG.find('Player').some((p2) => p2.ay > 0) }, { t: '鏡頭跟隨主角', r: () => st('camera:Player') > 0 }, { t: '角色落在地面上', r: () => ENG.find('Player').some((p2) => p2.hit.Bottom) }],
      hint: '「將 mySprite x 設為」的下拉選單可以換成 ay。' },
    { title: '左右走', adds: ['move_h'], start: 'prev', sol: () => WS(start(plat().concat([walk()]))),
      story: '平台遊戲只能左右走；上下交給重力和跳躍。', steps: chip('使用按鍵移動 mySprite ⊕ vx 100 vy 0', 'controller') + '。',
      checks: [{ t: '移動時 vy = 0（只能左右）', s: (q) => q.inside('mc_on_start', 'ct_move', (b) => q.numIn(b, 'VY') === 0 && q.numIn(b, 'VX') > 0), r: () => st('move:Player') > 0 }, { t: '往右走一段路', r: (E) => E.stats.maxX > 60 }], hint: '如果 vy 不是 0，按上下鍵會破壞重力的感覺。' },
    { title: '跳躍', adds: ['on_button', 'if', 'hitting', 'music'], start: 'prev', sol: () => WS(start(plat().concat([walk()])), jump()),
      story: '按 A 跳躍——但只有<b>站在地上</b>才能跳，不然會無限跳到天上！',
      steps: chip('當按鍵 A 按下 時', 'controller') + '：' + chip('如果 mySprite 碰到 下方 的牆 則', 'logic') + ' → ' + chip('將 mySprite vy 設為 -180', 'sprites') + '，再加跳躍音效。',
      checks: [{ t: '按 A 時先判斷「是否碰到下方的牆」', s: (q) => q.within('lg_if', 'sp_set_prop', (b) => q.fv(b, 'P') === 'vy') && q.has('lg_if', (b) => q.desc(b, 'sc_hitting')) }, { t: '站在地上按 A 跳起來 2 次', r: (E) => E.stats.groundJumps >= 2 && E.stats.rising }, { t: '在空中按 A 不會再跳（不能無限跳）', r: (E) => E.stats.groundJumps >= 2 && E.stats.airJumps === 0 && E.stats.pressed.A >= 3 }], hint: '「碰到下方的牆」在 <b>場景</b> 分類，把它放進「如果」的六角形洞裡。' },
    { title: '吃金幣', adds: ['on_tile_coin', 'set_tile', 'score_change'], start: 'prev', sol: () => WS(start(plat().concat([walk()])), jump(), coins()),
      story: '地圖上的金幣是<b>格子</b>，碰到後把那一格換成空白，就像吃掉了！',
      steps: chip('當 sprite 的類別 Player 重疊 金幣 在 location 時', 'scene') + '：' + chip('在 location 設定 空白', 'scene') + '、分數加 1、播放音效。',
      checks: [{ t: '碰到金幣的事件裡：在 location 設定 空白', s: (q) => q.within('sc_on_tile', 'sc_set_tile', (b) => q.fv(b, 'T') === 'sky') }, { t: '走過去碰金幣：那一格真的變成空白', r: () => by('tile:Player|coin').tilesSet > 0, k: 'play' }, { t: '吃金幣拿到 3 分', r: () => (by('tile:Player|coin').score || 0) >= 3 }], hint: 'location 就是被碰到的那一格的位置。' },
    { title: '巡邏的史萊姆', adds: ['sprite_enemy', 'set_pos', 'bounce', 'on_overlap', 'life_set', 'life_change', 'destroy_fx'], start: 'prev', sol: () => WS(start(plat().concat([walk()], patrol())), jump(), coins(), bump()),
      story: '史萊姆在平台上來回走，撞到牆就反彈。', steps: '建立 Enemy、位置 x 200 y 90、ay 300、vx 40，' + chip('撞到牆壁反彈 開啟', 'sprites') + '。生命值 3，Player 碰到 Enemy 扣命。',
      checks: [C.enemy('開機時建立 Enemy 史萊姆', () => true), { t: '史萊姆會走動並撞牆反彈', r: (E) => E.stats.patrolMoved >= 80 && st('flag:BounceOnWall:Enemy:true') > 0 }, { t: '開機時設定生命值', r: () => st('lifeSet') > 0 }, { t: '被史萊姆碰到：扣 1 命，並用特效銷毀它', r: () => ov('Player', 'Enemy', 'life') < 0 && ov('Player', 'Enemy', 'destroyed:Enemy') > 0 }],
      hint: '史萊姆也要設 ay，才會站在地上。' },
    { title: '岩漿陷阱', adds: ['on_tile_lava'], start: 'prev', sol: () => WS(start(plat().concat([walk()], patrol())), jump(), coins(), bump(), lava()),
      story: '掉進岩漿會扣命，然後回到起點！', steps: chip('當 sprite 的類別 Player 重疊 岩漿 在 location 時', 'scene') + '：' + chip('生命值變更 -1', 'info') + '、' + chip('將 mySprite 放在隨機 起點 的上方', 'scene') + '。',
      checks: [{ t: '掉進岩漿：扣 1 命', r: () => (by('tile:Player|lava').life || 0) < 0 }, { t: '掉進岩漿後回到起點', r: () => by('tile:Player|lava')['placed:Player:start'] > 0 }], hint: '把角色放回起點，玩家才能重新挑戰。' },
    { title: '抵達終點', adds: ['on_tile_flag', 'game_over', 'splash'], start: 'prev', sol: () => WS(start([{ type: 'gm_splash', inputs: { T: t('跳到最右邊的旗子！') } }].concat(plat(), [walk()], patrol())), jump(), coins(), bump(), lava(), onTile('flag', [sound('powerUp'), B('gm_over', { WIN: 'true' })])),
      story: '碰到終點旗就過關！', steps: chip('當 sprite 的類別 Player 重疊 旗子 在 location 時', 'scene') + '：' + chip('遊戲結束 贏', 'game') + '。',
      checks: [{ t: '碰到旗子格子的事件', s: (q) => q.has('sc_on_tile', (b) => q.fv(b, 'T') === 'flag' && q.desc(b, 'gm_over')) }, C.winBy('tile:Player|flag', 0, '主角真的跳到旗子上獲勝')], hint: '旗子在地圖最右邊，一路跳過去吧！' },
  ];


  // =====================================================================
  // Levels 9–20 of every track. All four tracks walk the same ladder of MakeCode Arcade skills, each in its
  // own genre: 9 說話與文字 · 10 生命歸零 · 11 按鍵判斷＋換圖片（如果／否則）· 12 動畫 · 13 建立事件 ·
  // 14 機率／變數 · 15 新武器 · 16 陣列（數角色）· 17 函式 · 18 特效與鏡頭搖晃 · 19 重複無限次／全部銷毀 · 20 魔王戰
  // =====================================================================
  const KIT2 = {
    say: ['sprites', { type: 'sp_say', inputs: { VAR: sv('mySprite'), T: t(':)') } }, '特效（Effects）'],
    join: ['text', { type: 'tx_join', inputs: { A: t('分數 '), B: t('') } }],
    life_zero: ['info', B('in_on_life_zero'), '生命值（Life）'],
    set_img: ['sprites', { type: 'sp_set_img', inputs: { VAR: sv('mySprite'), IMG: imgS(IMG.blank(16, 16)) } }, '圖片（Image）'],
    anim: ['animation', { type: 'an_run', fields: { LOOP: 'true' }, inputs: { VAR: sv('mySprite'), IMG: imgS(IMG.blank(16, 16)), IMG2: imgS(IMG.blank(16, 16)), MS: n(200) } }],
    on_created: ['sprites', EV('sp_on_created', { A: vr('sprite') }, null, { K: kindS('Enemy') }), '生命週期（Lifecycle）'],
    on_destroyed: ['sprites', EV('sp_on_destroyed', { A: vr('sprite') }, null, { K: kindS('Enemy') }), '生命週期（Lifecycle）'],
    chance: ['math', { type: 'mt_chance', inputs: { P: n(50) } }],
    count: ['arrays', { type: 'ar_count', inputs: { K: kindS('Enemy') } }],
    functions: ['functions', null],
    start_fx: ['sprites', { type: 'sp_start_fx', fields: { FX: 'fire' }, inputs: { VAR: sv('mySprite') } }, '特效（Effects）'],
    shake: ['scene', { type: 'sc_shake', inputs: { A: n(4), MS: n(500) } }, '鏡頭（Camera）'],
    destroy_all: ['sprites', { type: 'sp_destroy_all', inputs: { K: kindS('Enemy') } }, '特效（Effects）'],
    overlaps: ['sprites', { type: 'sp_overlaps', inputs: { VAR: sv('mySprite'), T: sv('enemy1') } }, '重疊（Overlaps）'],
    life_get2: ['info', B('in_life'), '生命值（Life）'],
    eq: ['logic', { type: 'logic_compare', fields: { OP: 'EQ' }, inputs: { A: n(0), B: n(0) } }],
  };
  Object.assign(KIT, KIT2);
  // ---- builders ----
  const blkOr = (x) => (typeof x === 'number' ? n(x) : x && x.type ? { block: x } : x);
  const sayJ = (v, label, rep2, ms) => ({ type: 'sp_say', extraState: ms ? { expanded: true } : undefined, inputs: Object.assign({ VAR: sv(v), T: { shadow: { type: 'text', fields: { TEXT: '' } }, block: { type: 'tx_join', inputs: { A: t(label), B: { shadow: { type: 'text', fields: { TEXT: '' } }, block: rep2 } } } } }, ms ? { MS: n(ms) } : {}) });
  const sayT = (v, txt) => ({ type: 'sp_say', inputs: { VAR: sv(v), T: t(txt) } });
  const splash = (txt) => ({ type: 'gm_splash', inputs: { T: t(txt) } });
  const over = (win) => B('gm_over', { WIN: win ? 'true' : 'false' });
  const lifeZero = (msg) => EV('in_on_life_zero', null, [splash(msg), over(false)]);
  const pressedB = (btn) => B('ct_is_pressed', { BTN: btn || 'B' });
  const IF = (c, then) => ({ type: 'lg_if', inputs: { C: blk(c), DO: blk(chain(then)) } });
  const IFE = (c, then, els) => ({ type: 'lg_ifelse', inputs: { C: blk(c), DO: blk(chain(then)), ELSE: blk(chain(els)) } });
  const cmp = (op, a, b2) => ({ type: 'logic_compare', fields: { OP: op }, inputs: { A: blkOr(a), B: blkOr(b2) } });
  const setImg = (v, k) => ({ type: 'sp_set_img', inputs: { VAR: sv(v), IMG: imgS(gimg(k)) } });
  const anim = (v, a, b2, ms) => ({ type: 'an_run', fields: { LOOP: 'true' }, inputs: { VAR: sv(v), IMG: imgS(gimg(a)), IMG2: imgS(gimg(b2)), MS: n(ms || 200) } });
  const onCreated = (k, body) => EV('sp_on_created', { A: vr('sprite') }, body, { K: kindS(k) });
  const onDestroyed = (k, body) => EV('sp_on_destroyed', { A: vr('sprite') }, body, { K: kindS(k) });
  const chance = (p) => ({ type: 'mt_chance', inputs: { P: n(p) } });
  const count = (k) => ({ type: 'ar_count', inputs: { K: kindS(k) } });
  const fnDef = (name, body) => ({ type: 'procedures_defnoreturn', fields: { NAME: name }, inputs: body.length ? { STACK: { block: chain(body) } } : undefined });
  const fnCall = (name) => ({ type: 'procedures_callnoreturn', extraState: { name } });
  const forever = (body) => EV('mc_forever', null, body);
  const pauseMs = (ms) => ({ type: 'mc_pause', inputs: { MS: n(ms) } });
  const fx = (v, k, ms) => ({ type: 'sp_start_fx', extraState: { expanded: true }, fields: { FX: k }, inputs: { VAR: sv(v), MS: n(ms) } });
  const shake = (a, ms) => ({ type: 'sc_shake', inputs: { A: n(a), MS: n(ms) } });
  const destroyAll = (k) => ({ type: 'sp_destroy_all', inputs: { K: kindS(k) } });
  const getp = (v, p) => ({ type: 'sp_get_prop', fields: { P: p }, inputs: { VAR: sv(v) } });
  const vb = (name) => ({ type: 'variables_get', fields: { VAR: { name } } });
  const setN = (name, v) => ({ type: 'variables_set', fields: { VAR: vr(name) }, inputs: { VALUE: typeof v === 'number' ? n(v) : { shadow: { type: 'math_number', fields: { NUM: 0 } }, block: v } } });
  const chg = (name, d) => ({ type: 'math_change', fields: { VAR: vr(name) }, inputs: { DELTA: n(d) } });
  const sub = (a, k) => ({ type: 'math_arithmetic', fields: { OP: 'MINUS' }, inputs: { A: { shadow: { type: 'math_number', fields: { NUM: 0 } }, block: a }, B: n(k) } });
  const mul = (a, k) => ({ type: 'math_arithmetic', fields: { OP: 'MULTIPLY' }, inputs: { A: { shadow: { type: 'math_number', fields: { NUM: 0 } }, block: a }, B: n(k) } });
  const posB = (v, xb, yb) => ({ type: 'sp_set_pos', inputs: { VAR: sv(v), X: { shadow: { type: 'math_number', fields: { NUM: 0 } }, block: xb }, Y: { shadow: { type: 'math_number', fields: { NUM: 0 } }, block: yb } } });
  const proj = (from, k, vx, vy) => setVar('projectile', { type: 'sp_projectile', inputs: { FROM: sv(from), IMG: imgS(gimg(k)), VX: typeof vx === 'number' ? n(vx) : { shadow: { type: 'math_number', fields: { NUM: 0 } }, block: vx }, VY: typeof vy === 'number' ? n(vy) : { shadow: { type: 'math_number', fields: { NUM: 0 } }, block: vy } } });
  const onB = (btn, body) => EV('ct_on_button', { BTN: btn, E: 'Pressed' }, body);
  const hasFn = (q) => q.has('procedures_defnoreturn') && q.all.filter((b) => b.type === 'procedures_callnoreturn').length >= 1;
  // ---- checks shared by the ladder ----
  const D = {
    sayStart: (k) => ({ t: '開機時讓角色說一句話', r: () => st('say:' + (k || 'Player')) > 0 }),
    lifeZero: { t: '生命歸零時：顯示訊息並「遊戲結束 輸」', s: (q) => q.has('in_on_life_zero', (b) => q.desc(b, 'gm_over')), r: () => (by('lz').lose || 0) > 0 },
    shieldImg: { t: '按住 B 時換成護盾圖片', s: (q) => q.has('lg_ifelse', (b) => q.desc(b, 'ct_is_pressed') && q.desc(b, 'sp_set_img')), r: () => (by('upd')['img:Player'] || 0) > 0 && (ENG.E.stats.pressed.B || 0) > 0 },
    shieldSafe: { t: '按住 B 時被敵人碰到不會扣命', r: () => { const o = ENG.E.stats.by; const g = (k) => (o['ov:Player|Enemy'] || {})[k] || 0; return g('runs') > -g('life') && g('runs') > 0; } },
    anim: (k) => ({ t: '播放動畫（兩張圖片輪流）', r: (E) => (by('start')['anim:' + k] || 0) + Object.keys(E.stats.by).reduce((a, x) => a + (E.stats.by[x]['anim:' + k] || 0), 0) > 0 && E.stats.animFrames >= 6 }),
    created: (what) => ({ t: '在「當 Enemy 被建立時」' + what, s: (q) => q.has('sp_on_created', (b) => q.kin(b, 'K') === 'Enemy'), r: () => (by('cr:Enemy').runs || 0) >= 2 }),
    fn: (txt) => ({ t: txt, s: hasFn }),
    shake: (pair) => ({ t: '撞到時鏡頭搖晃', r: () => ov(pair[0], pair[1], 'shake') > 0 }),
    fxOn: (pair) => ({ t: '撞到時主角冒出特效', r: () => ov(pair[0], pair[1], 'effect:Player') > 0 }),
    bossWin: (txt) => ({ t: txt, r: (E) => E.stats.over === 'win' && /^ov:/.test(E.stats.winCtx || '') }),
    bossSay: { t: '魔王被打中時說出剩下的血量', s: (q) => q.has('tx_join'), r: () => ov('Projectile', 'Enemy', 'say:Enemy') > 0 },
  };

  // ---------------- Track 1 topdown, levels 9–20 ----------------
  const td9 = () => t1base().concat([sayT('mySprite', '出發！')], gem());
  const eatSay = () => overlap('Player', 'Food', [score(1), place('otherSprite', 'sand'), sayJ('mySprite', '分數 ', B('in_score'), 800)]);
  const slime1 = () => [mk('enemy1', 'Enemy', 'slime'), place('enemy1', 'sand'), follow('enemy1', 'mySprite', 25)];
  const tdShieldUpd = () => EV('gm_on_update', null, [IFE(pressedB('B'), [setImg('mySprite', 'heroShield')], [setImg('mySprite', 'hero')])]);
  const tdHurtShield = (extra) => overlap('Player', 'Enemy', [IFE(pressedB('B'), [place('otherSprite', 'sand')], [life(-1), place('otherSprite', 'sand')].concat(extra || []))]);
  const slimeSetup = () => [place('sprite', 'sand'), follow('sprite', 'mySprite', 22), anim('sprite', 'slime', 'slime2', 250)];
  const slimes3 = (k) => [{ type: 'controls_repeat_ext', inputs: { TIMES: n(k || 3), DO: blk(mk('enemy1', 'Enemy', 'slime')) } }];
  const swordA = () => onA([proj('mySprite', 'sword', mul(getp('mySprite', 'vx'), 2), mul(getp('mySprite', 'vy'), 2)), sound('pewPew')]);
  const slash = () => overlap('Projectile', 'Enemy', [destroy('sprite'), destroyFx('otherSprite', 'fire'), score(1)]);
  const dropGem = () => onDestroyed('Enemy', [IF(chance(50), [mk('food', 'Food', 'gem'), posB('food', getp('sprite', 'x'), getp('sprite', 'y'))])]);
  const clearWin = () => EV('gm_on_update', null, [IF(cmp('EQ', count('Enemy'), 0), [over(true)])]);
  const spawnFn = (name, k, img, setup) => fnDef(name, [mk('enemy1', k, img)].concat(setup || []));
  const td20 = () => [mk('boss', 'Enemy', 'bossSlime'), place('boss', 'sand'), flag('boss', 'GhostThroughWalls'), follow('boss', 'mySprite', 15), setN('bossHp', 8)];
  const bossHit = (bossVar, hpVar, win) => overlap('Projectile', 'Enemy', [destroy('sprite'), IFE(cmp('EQ', vb('otherSprite'), vb(bossVar)),
    [chg(hpVar, -1), sayJ(bossVar, 'HP ', vb(hpVar), 600), shake(2, 200), IF(cmp('LTE', vb(hpVar), 0), [destroyFx(bossVar, 'confetti'), over(true)])],
    [destroyFx('otherSprite', 'fire'), score(1)].concat(win || []))]);
  const T1x = [
    { title: '角色說話', adds: ['say', 'join'], start: 'prev', sol: () => WS(start(td9()), eatSay()),
      story: '角色可以<b>說話</b>！開機時說「出發！」，吃到寶石時說出目前的分數。',
      steps: '開機時加 ' + chip('角色 mySprite 說 出發！', 'sprites') + '。在吃寶石的事件裡加 ' + chip('角色 mySprite 說', 'sprites') + '，文字放 ' + chip('組合 分數 ＋ 分數', 'text') + '（按 ⊕ 可以設定說多久）。',
      checks: [D.sayStart(), { t: '說的話用「組合」把文字和分數接起來', s: (q) => q.has('tx_join', (b) => q.desc(b, 'in_score')) }, { t: '吃到寶石時說出分數', r: () => ov('Player', 'Food', 'say:Player') > 0 && ov('Player', 'Food', 'score') >= 2 }],
      hint: '「組合」在 <b>文字</b> 分類。左邊放文字「分數 」，右邊放資訊分類的「分數」。' },
    { title: '生命歸零', adds: ['life_zero', 'game_over', 'splash'], start: 'prev', sol: () => WS(start(td9().concat(slime1(), [setLife(2)])), eatSay(), hurtMove(), lifeZero('被史萊姆抓到了！')),
      story: '命用完的時候要告訴玩家發生了什麼事。用<b>當生命值歸零時</b>事件來處理。',
      steps: '加入追擊的史萊姆、' + chip('設定生命值為 2', 'info') + ' 和碰到扣命。拖出 ' + chip('當生命值歸零時', 'info') + '：' + chip('顯示文字 被史萊姆抓到了！', 'game') + '、' + chip('遊戲結束 輸', 'game') + '。',
      checks: [{ t: '有追擊的史萊姆', r: (E) => (E.stats.created.Enemy || 0) > 0 && E.stats.followMs > 500 }, D.lifeZero],
      hint: '測試方法：故意被史萊姆碰兩次，就會看到你的訊息。' },
    { title: '按住 B 開護盾', adds: ['on_update', 'ifelse', 'is_pressed', 'set_img'], start: 'prev', sol: () => WS(start(td9().concat(slime1(), [setLife(3)])), eatSay(), tdHurtShield(), lifeZero('被史萊姆抓到了！'), tdShieldUpd()),
      story: '按住 B 時開啟護盾：圖片換成藍色護盾小雞，被史萊姆碰到也不會扣命！這要用 <b>如果…否則</b>。',
      steps: chip('當遊戲更新時', 'game') + '：' + chip('如果 按鍵 B 被按下 則', 'logic') + ' 換成護盾圖片，' + chip('否則', 'logic') + ' 換回原本的圖片。碰到史萊姆的事件也改成：如果按著 B 只把史萊姆移走，否則才扣命。',
      checks: [D.shieldImg, D.shieldSafe, { t: '沒按 B 時被碰到還是會扣命', r: () => ov('Player', 'Enemy', 'life') < 0 }],
      hint: '「按鍵 B 被按下」在 <b>控制器</b> 分類，是六角形的條件積木。鍵盤的 B 是 <kbd>Enter</kbd>。' },
    { title: '會動的史萊姆', adds: ['anim'], start: 'prev', sol: () => WS(start(td9().concat(slime1(), [anim('enemy1', 'slime', 'slime2', 250), setLife(3)])), eatSay(), tdHurtShield(), lifeZero('被史萊姆抓到了！'), tdShieldUpd()),
      story: '<b>動畫</b>就是幾張圖片輪流播放。讓史萊姆一跳一跳地追你！',
      steps: '用 ' + chip('播放動畫 enemy1 圖片 … … 間隔 250 循環 開啟', 'animation') + '，兩張圖片選「史萊姆」和「史萊姆（跳）」。',
      checks: [D.anim('Enemy')], hint: '間隔是每張圖片停留的毫秒數，越小動得越快。' },
    { title: '史萊姆大軍', adds: ['on_created', 'repeat'], start: 'prev', sol: () => WS(start(td9().concat(slimes3(), [setLife(3)])), onCreated('Enemy', slimeSetup()), eatSay(), tdHurtShield(), lifeZero('被史萊姆抓到了！'), tdShieldUpd()),
      story: '三隻史萊姆都要放到沙地、跟著你、會動。不用寫三次！用 <b>當 Enemy 被建立時</b> 事件，每隻一出生就自動設定好。',
      steps: '開機時用 ' + chip('重複 3 次', 'loops') + ' 建立史萊姆。拖出 ' + chip('當 sprite 的類別 Enemy 被建立時', 'sprites') + '，把「放在沙地、跟隨、播放動畫」搬進去，角色改用 <b>sprite</b>。',
      checks: [D.created('放到沙地、跟隨主角'), { t: '三隻史萊姆都在追你', r: () => (by('cr:Enemy')['follow:Enemy>Player'] || 0) >= 3 && (by('cr:Enemy')['placed:Enemy:sand'] || 0) >= 3 }],
      hint: '事件裡的 sprite 就是剛被建立的那一隻。' },
    { title: '揮劍', adds: ['projectile_up', 'get_prop', 'arith', 'destroy_fx', 'score_change', 'on_button'], start: 'prev', sol: () => WS(start(td9().concat(slimes3(), [setLife(3)])), onCreated('Enemy', slimeSetup()), eatSay(), tdHurtShield(), lifeZero('被史萊姆抓到了！'), tdShieldUpd(), swordA(), slash()),
      story: '按 A 揮出劍氣，方向跟著你走路的方向：劍氣的速度 = 主角的速度 × 2。',
      steps: chip('當按鍵 A 按下 時', 'controller') + '：從 mySprite 發射「劍氣」，vx 放 ' + chip('mySprite vx × 2', 'math') + '、vy 放 ' + chip('mySprite vy × 2', 'math') + '。再做 Projectile 碰到 Enemy：銷毀劍氣、用特效銷毀史萊姆、加分。',
      checks: [{ t: '劍氣的速度用「主角的速度 × 2」', s: (q) => q.has('sp_projectile', (b) => q.desc(b, 'sp_get_prop') && q.desc(b, 'math_arithmetic')) }, { t: '邊走邊按 A 揮劍', r: () => (by('btn:A')['fired:Player'] || 0) >= 2 }, { t: '劍氣打倒史萊姆', r: () => ov('Projectile', 'Enemy', 'fx:Enemy') > 0 }],
      hint: '「mySprite x」積木的下拉選單可以換成 vx。站著不動時速度是 0，劍氣就不會飛出去喔。' },
    { title: '掉寶的機率', adds: ['on_destroyed', 'chance', 'set_pos'], start: 'prev', sol: () => WS(start(td9().concat(slimes3(5), [setLife(3)])), onCreated('Enemy', slimeSetup()), eatSay(), tdHurtShield(), lifeZero('被史萊姆抓到了！'), tdShieldUpd(), swordA(), slash(), dropGem()),
      story: '打倒史萊姆時，有一半的機率掉出寶石。用 <b>機率</b> 積木決定要不要掉寶。史萊姆多一點，比較容易看到寶石：開機時改成建立 5 隻。',
      steps: chip('重複 5 次', 'loops') + ' 建立史萊姆。' + chip('當 sprite 的類別 Enemy 被銷毀時', 'sprites') + '：' + chip('如果 50 % 的機率 則', 'logic') + ' 建立寶石，' + chip('位置設為 x sprite x、y sprite y', 'sprites') + '。',
      checks: [{ t: '「如果」裡用機率積木', s: (q) => q.within('lg_if', 'sp_create', () => true) && q.has('mt_chance') }, { t: '史萊姆被打倒的地方掉出寶石', r: () => (by('de:Enemy')['created:Food'] || 0) > 0 }],
      hint: '「50 % 的機率」在 <b>數學</b> 分類。運氣不好一顆都沒掉時，按重新開始再打一次。' },
    { title: '全部打倒', adds: ['count', 'eq'], start: 'prev', sol: () => WS(start(td9().concat(slimes3(), [setLife(3)])), onCreated('Enemy', slimeSetup()), eatSay(), tdHurtShield(), lifeZero('被史萊姆抓到了！'), tdShieldUpd(), swordA(), slash(), dropGem(), clearWin()),
      story: '把迷宮裡的史萊姆<b>全部</b>打倒就贏！用 <b>陣列</b> 分類的「類別 Enemy 的角色數量」數數看還剩幾隻。',
      steps: chip('當遊戲更新時', 'game') + '：' + chip('如果 類別 Enemy 的角色數量 = 0 則', 'logic') + ' ' + chip('遊戲結束 贏', 'game') + '。',
      checks: [{ t: '用「角色數量」判斷是否全部打倒', s: (q) => q.has('logic_compare', (b) => q.desc(b, 'ar_count')) }, { t: '打倒 3 隻史萊姆', r: () => ov('Projectile', 'Enemy', 'destroyed:Enemy') >= 3 }, C.winBy('upd', 0, '史萊姆一隻不剩時獲勝')],
      hint: '「角色數量」在 <b>陣列</b> 分類，比較符號選 =。' },
    { title: '函式：史萊姆工廠', adds: ['functions', 'on_interval'], start: 'prev',
      sol: () => WS(start(td9().concat([{ type: 'controls_repeat_ext', inputs: { TIMES: n(3), DO: blk(fnCall('召喚史萊姆')) } }], [setLife(3)])), spawnFn('召喚史萊姆', 'Enemy', 'slime'), every(6000, [fnCall('召喚史萊姆')]), onCreated('Enemy', slimeSetup()), eatSay(), tdHurtShield(), lifeZero('被史萊姆抓到了！'), tdShieldUpd(), swordA(), slash(), dropGem(), winIf(8)),
      story: '「建立史萊姆」在好幾個地方都要用。把它包成<b>函式</b>，取名「召喚史萊姆」，要用時<b>呼叫</b>它就好。',
      steps: '在 ' + chip('函式', 'functions') + ' 建立「召喚史萊姆」，裡面放建立史萊姆。開機時重複 3 次 ' + chip('呼叫 召喚史萊姆', 'functions') + '，再用 ' + chip('每隔 6000 毫秒', 'game') + ' 也呼叫它。勝利條件改成分數 ≥ 8。',
      checks: [D.fn('建立函式並呼叫它'), { t: '開機時呼叫函式建立 3 隻', r: (E) => (E.stats.startCreated.Enemy || 0) >= 3 }, { t: '每隔一段時間再呼叫一次', r: () => (by('iv')['created:Enemy'] || 0) >= 1 }],
      hint: '按「函式」分類裡的「建立函式…」取名字。函式寫好後，「呼叫」積木就會出現在函式分類裡。' },
    { title: '特效與鏡頭搖晃', adds: ['start_fx', 'shake'], start: 'prev',
      sol: () => WS(start(td9().concat([{ type: 'controls_repeat_ext', inputs: { TIMES: n(3), DO: blk(fnCall('召喚史萊姆')) } }], [setLife(3)])), spawnFn('召喚史萊姆', 'Enemy', 'slime'), every(6000, [fnCall('召喚史萊姆')]), onCreated('Enemy', slimeSetup()), eatSay(), tdHurtShield([shake(4, 300), fx('mySprite', 'fire', 500)]), lifeZero('被史萊姆抓到了！'), tdShieldUpd(), swordA(), slash(), dropGem(), winIf(8)),
      story: '被打到時要有「痛」的感覺：鏡頭搖一下，主角身上冒出火花。',
      steps: '在扣命的地方加 ' + chip('鏡頭搖晃 4 像素 持續 300', 'scene') + ' 和 ' + chip('角色 mySprite 開始 火焰 特效 ⊕ 500', 'sprites') + '。',
      checks: [D.shake(['Player', 'Enemy']), D.fxOn(['Player', 'Enemy'])], hint: '要放在「否則」裡面，開護盾時就不會搖。' },
    { title: '重複無限次', adds: ['forever', 'pause'], start: 'prev',
      sol: () => WS(start(td9().concat([{ type: 'controls_repeat_ext', inputs: { TIMES: n(3), DO: blk(fnCall('召喚史萊姆')) } }], [setLife(3)])), spawnFn('召喚史萊姆', 'Enemy', 'slime'), forever([pauseMs(5000), fnCall('召喚史萊姆')]), onCreated('Enemy', slimeSetup()), eatSay(), tdHurtShield([shake(4, 300), fx('mySprite', 'fire', 500)]), lifeZero('被史萊姆抓到了！'), tdShieldUpd(), swordA(), slash(), dropGem(), winIf(8)),
      story: '另一種「每隔一段時間」的寫法：<b>重複無限次</b> 加上 <b>暫停</b>。',
      steps: '把「每隔 6000 毫秒」換成 ' + chip('重複無限次', 'loops') + '，裡面放 ' + chip('暫停 5000', 'loops') + ' 和 ' + chip('呼叫 召喚史萊姆', 'functions') + '。',
      checks: [{ t: '用「重複無限次」和「暫停」', s: (q) => q.has('mc_forever', (b) => q.desc(b, 'mc_pause')) }, { t: '迴圈裡真的召喚了史萊姆', r: () => (by('forever')['created:Enemy'] || 0) >= 1 }],
      hint: '沒有「暫停」的話，重複無限次會一下子召喚好多好多隻！' },
    { title: '魔王：史萊姆大王', adds: ['variables'], start: 'prev',
      sol: () => WS(start([B('sc_tilemap', { M: 'arena' })].concat(td9().slice(1), td20(), [setLife(5)])), eatSay(), tdHurtShield([shake(4, 300), fx('mySprite', 'fire', 500)]), lifeZero('被史萊姆大王打敗了'), tdShieldUpd(), swordA(), bossHit('boss', 'bossHp')),
      story: '最終關！史萊姆大王有 8 點血，被劍氣打中 8 次才會倒下。用變數 <b>bossHp</b> 記住它的血量。大王太胖了擠不進迷宮，把地圖換成「石頭競技場」。',
      steps: '建立 ' + chip('變數 boss 設為 角色 史萊姆大王 類別 Enemy', 'sprites') + '（設定 ' + chip('穿牆 開啟', 'sprites') + '，大王才不會卡在牆裡）、' + chip('變數 bossHp 設為 8', 'variables') + '。劍氣碰到 Enemy 時：' + chip('如果 otherSprite = boss 則', 'logic') + ' bossHp 減 1、魔王說出「HP」＋血量、鏡頭搖晃；如果 bossHp ≤ 0 就用特效銷毀魔王並獲勝。',
      checks: [{ t: '用變數記住魔王的血量', s: (q) => q.has('math_change') && q.has('logic_compare', (b) => q.desc(b, 'variables_get')) }, D.bossSay, D.bossWin('打倒魔王獲勝')],
      hint: '比較積木的兩邊都可以放變數：otherSprite = boss 就是「被打中的是不是魔王」。' },
  ];
  T1.levels.push(...T1x);

  // ---------------- Track 2 shooter, levels 9–20 ----------------
  const sh9 = () => ship().concat([setLife(3), sayT('mySprite', '出發！')]);
  const zapSay = (extra) => overlap('Projectile', 'Enemy', [destroy('sprite'), destroyFx('otherSprite', 'fire'), score(1), sayJ('mySprite', '擊落 ', B('in_score'), 600)].concat(extra || []));
  const ufoMake = () => [mk('enemy1', 'Enemy', 'ufo'), pos('enemy1', rnd(10, 150), 0)];
  const ufoSetup = () => [setp('sprite', 'vy', 40), flag('sprite', 'AutoDestroy'), anim('sprite', 'ufo', 'ufo2', 200)];
  const shShieldUpd = () => EV('gm_on_update', null, [IFE(pressedB('B'), [setImg('mySprite', 'rocketShield')], [setImg('mySprite', 'rocket')])]);
  const shCrashShield = (extra) => overlap('Player', 'Enemy', [IFE(pressedB('B'), [destroyFx('otherSprite', 'disintegrate')], [life(-1), destroyFx('otherSprite', 'disintegrate')].concat(extra || []))]);
  const starOrUfo = () => every(1000, [IFE(chance(25), [mk('bonus', 'Food', 'star'), pos('bonus', rnd(10, 150), 0), setp('bonus', 'vy', 40), flag('bonus', 'AutoDestroy')], ufoMake())]);
  const catchStar = () => overlap('Player', 'Food', [score(3), destroyFx('otherSprite', 'confetti')]);
  const spreadShot = () => onB('B', [proj('mySprite', 'bolt', -60, -150), proj('mySprite', 'bolt', 0, -150), proj('mySprite', 'bolt', 60, -150), sound('magicWand')]);
  const limitRain = (call) => every(800, [IF(cmp('LT', count('Enemy'), 4), call ? [fnCall('召喚幽浮')] : ufoMake())]);
  const shBoss = () => [mk('boss', 'Enemy', 'bossUfo'), pos('boss', 80, 18), setp('boss', 'vx', 40), bounce('boss'), setN('bossHp', 12)];
  const shStart = () => start(sh9());
  const T2x = [
    { title: '火箭說話', adds: ['say', 'join'], start: 'prev', sol: () => WS(start(sh9()), shootUp(), ufoRain(), zapSay(), crash(), winIf(10)),
      story: '擊落幽浮時，讓火箭說出「擊落 3」這樣的戰績。', steps: '開機時讓火箭說「出發！」。在擊落幽浮的事件裡加 ' + chip('角色 mySprite 說 組合 擊落 ＋ 分數', 'sprites') + '。',
      checks: [D.sayStart(), { t: '說的話用「組合」把文字和分數接起來', s: (q) => q.has('tx_join', (b) => q.desc(b, 'in_score')) }, { t: '擊落幽浮時說出戰績', r: () => ov('Projectile', 'Enemy', 'say:Player') > 0 }], hint: '「組合」在文字分類。' },
    { title: '生命歸零', adds: ['life_zero'], start: 'prev', sol: () => WS(start(sh9()), shootUp(), ufoRain(), zapSay(), crash(), winIf(10), lifeZero('火箭被擊毀了！')),
      story: '3 條命用完時，顯示「火箭被擊毀了！」然後遊戲結束。', steps: chip('當生命值歸零時', 'info') + '：' + chip('顯示文字', 'game') + ' + ' + chip('遊戲結束 輸', 'game') + '。',
      checks: [D.lifeZero], hint: '測試：故意撞 3 架幽浮。' },
    { title: '按住 B 開護盾', adds: ['ifelse', 'is_pressed', 'set_img'], start: 'prev', sol: () => WS(start(sh9()), shootUp(), ufoRain(), zapSay(), shCrashShield(), winIf(10), lifeZero('火箭被擊毀了！'), shShieldUpd()),
      story: '按住 B 時火箭變成藍色護盾模式，撞到幽浮不扣命！', steps: '在 ' + chip('當遊戲更新時', 'game') + ' 用 ' + chip('如果 按鍵 B 被按下 則 … 否則 …', 'logic') + ' 換圖片；撞到幽浮的事件也用「如果 … 否則」決定要不要扣命。',
      checks: [D.shieldImg, D.shieldSafe, { t: '沒開護盾時撞到還是會扣命', r: () => ov('Player', 'Enemy', 'life') < 0 }], hint: '鍵盤的 B 是 <kbd>Enter</kbd>。' },
    { title: '閃燈幽浮', adds: ['anim'], start: 'prev', sol: () => WS(start(sh9()), shootUp(), every(1000, ufoMake().concat([setp('enemy1', 'vy', 40), flag('enemy1', 'AutoDestroy'), anim('enemy1', 'ufo', 'ufo2', 200)])), zapSay(), shCrashShield(), winIf(10), lifeZero('火箭被擊毀了！'), shShieldUpd()),
      story: '讓每架幽浮的燈一閃一閃：兩張圖片輪流播放就是<b>動畫</b>。', steps: '建立幽浮後加 ' + chip('播放動畫 enemy1 圖片 幽浮 幽浮（閃燈） 間隔 200 循環 開啟', 'animation') + '。',
      checks: [D.anim('Enemy')], hint: '動畫在「動畫」分類。' },
    { title: '建立事件', adds: ['on_created'], start: 'prev', sol: () => WS(start(sh9()), shootUp(), every(1000, ufoMake()), onCreated('Enemy', ufoSetup()), zapSay(), shCrashShield(), winIf(10), lifeZero('火箭被擊毀了！'), shShieldUpd()),
      story: '幽浮的速度、自動銷毀、動畫，都搬到 <b>當 Enemy 被建立時</b>。之後不管從哪裡建立幽浮，都會自動設定好。',
      steps: '拖出 ' + chip('當 sprite 的類別 Enemy 被建立時', 'sprites') + '，把 vy、自動銷毀、動畫搬進去，角色改成 sprite。每秒的事件只留「建立＋位置」。',
      checks: [D.created('設定速度、自動銷毀和動畫'), { t: '在建立事件裡設定自動銷毀', r: () => (by('cr:Enemy')['flag:AutoDestroy:Enemy:true'] || 0) >= 2 }], hint: '事件裡的 sprite 就是剛出生的那架幽浮。' },
    { title: '幸運星星', adds: ['chance', 'on_overlap'], start: 'prev', sol: () => WS(start(sh9()), shootUp(), starOrUfo(), onCreated('Enemy', ufoSetup()), zapSay(), shCrashShield(), catchStar(), winIf(10), lifeZero('火箭被擊毀了！'), shShieldUpd()),
      story: '每次有 25% 的機率掉下<b>幸運星星</b>（Food），接到加 3 分；其他時候掉幽浮。', steps: '每秒的事件改成 ' + chip('如果 25 % 的機率 則 建立星星 否則 建立幽浮', 'logic') + '。再做 Player 碰到 Food：加 3 分、用彩色紙花銷毀星星。',
      checks: [{ t: '用機率決定掉星星還是幽浮', s: (q) => q.has('lg_ifelse', (b) => q.desc(b, 'mt_chance')) , r: () => (by('iv')['created:Food'] || 0) >= 1 && (by('iv')['created:Enemy'] || 0) >= 3 }, { t: '接到星星加 3 分', r: () => ov('Player', 'Food', 'score') >= 3 }], hint: '星星也要設 vy 和自動銷毀，因為它不是 Enemy，建立事件不會幫它設定。' },
    { title: '散射砲', adds: [], start: 'prev', sol: () => WS(start(sh9()), shootUp(), spreadShot(), starOrUfo(), onCreated('Enemy', ufoSetup()), zapSay(), shCrashShield(), catchStar(), winIf(10), lifeZero('火箭被擊毀了！'), shShieldUpd()),
      story: '按 B 一次射出三發，左、中、右散開！（按住 B 是護盾，按一下是散射）', steps: chip('當按鍵 B 按下 時', 'controller') + '：發射三發，vx 分別是 -60、0、60，vy 都是 -150。',
      checks: [{ t: '按 B 一次射出 3 發', r: () => { const o = by('btn:B'); return (o.runs || 0) >= 1 && (o['fired:Player'] || 0) >= 3 * (o.runs || 1); } }], hint: '把 A 的發射積木複製三份放到 B 的事件裡，改 vx。' },
    { title: '同時最多 4 架', adds: ['count', 'compare'], start: 'prev', sol: () => WS(start(sh9()), shootUp(), spreadShot(), limitRain(false), onCreated('Enemy', ufoSetup()), zapSay(), shCrashShield(), winIf(10), lifeZero('火箭被擊毀了！'), shShieldUpd()),
      story: '幽浮太多會很難玩。用陣列的<b>角色數量</b>：畫面上少於 4 架才建立新的。', steps: '每隔 800 毫秒：' + chip('如果 類別 Enemy 的角色數量 < 4 則', 'logic') + ' 才建立幽浮。（這一關先拿掉幸運星星。）',
      checks: [{ t: '用「角色數量」限制幽浮', s: (q) => q.has('lg_if', (b) => q.desc(b, 'ar_count')) }, { t: '畫面上的幽浮從來沒超過 4 架', r: (E) => E.stats.time > 8000 && (E.stats.maxAlive.Enemy || 0) <= 4 && (by('iv')['created:Enemy'] || 0) >= 6 }], hint: '比較符號選 <。' },
    { title: '函式：召喚幽浮', adds: ['functions'], start: 'prev', sol: () => WS(start(sh9()), fnDef('召喚幽浮', ufoMake()), shootUp(), spreadShot(), limitRain(true), onCreated('Enemy', ufoSetup()), zapSay(), shCrashShield(), winIf(10), lifeZero('火箭被擊毀了！'), shShieldUpd()),
      story: '把「建立幽浮＋隨機位置」包成函式「召喚幽浮」。', steps: '在 ' + chip('函式', 'functions') + ' 建立「召喚幽浮」，把建立和位置搬進去；每隔 800 毫秒的事件改成 ' + chip('呼叫 召喚幽浮', 'functions') + '。',
      checks: [D.fn('建立函式並呼叫它'), { t: '用函式召喚的幽浮真的出現', r: () => (by('iv')['created:Enemy'] || 0) >= 3 }], hint: '函式的名字可以用中文。' },
    { title: '特效與鏡頭搖晃', adds: ['start_fx', 'shake'], start: 'prev', sol: () => WS(start(sh9()), fnDef('召喚幽浮', ufoMake()), shootUp(), spreadShot(), limitRain(true), onCreated('Enemy', ufoSetup()), zapSay(), shCrashShield([shake(4, 300), fx('mySprite', 'fire', 600)]), winIf(10), lifeZero('火箭被擊毀了！'), shShieldUpd()),
      story: '被撞到時鏡頭搖一下、火箭冒火！', steps: '在扣命的地方加 ' + chip('鏡頭搖晃 4 300', 'scene') + ' 和 ' + chip('角色 mySprite 開始 火焰 特效', 'sprites') + '。',
      checks: [D.shake(['Player', 'Enemy']), D.fxOn(['Player', 'Enemy'])], hint: '放在「否則」裡，開護盾時就不會晃。' },
    { title: '隕石雨', adds: ['forever', 'pause'], start: 'prev', sol: () => WS(start(sh9()), fnDef('召喚幽浮', ufoMake()), shootUp(), spreadShot(), limitRain(true), forever([mk('rock', 'Food', 'meteor'), pos('rock', rnd(10, 150), 0), setp('rock', 'vy', 70), flag('rock', 'AutoDestroy'), pauseMs(1500)]), overlap('Player', 'Food', [life(-1), destroyFx('otherSprite', 'fire')]), onCreated('Enemy', ufoSetup()), zapSay(), shCrashShield([shake(4, 300), fx('mySprite', 'fire', 600)]), winIf(10), lifeZero('火箭被擊毀了！'), shShieldUpd()),
      story: '用 <b>重複無限次</b> 再加一場隕石雨：建立隕石，暫停 1.5 秒，一直重複。', steps: chip('重複無限次', 'loops') + '：建立隕石、隨機位置、vy 70、自動銷毀、' + chip('暫停 1500', 'loops') + '。隕石用 <b>Food</b> 類別，再做 Player 碰到 Food 扣命。',
      checks: [{ t: '用「重複無限次」和「暫停」', s: (q) => q.has('mc_forever', (b) => q.desc(b, 'mc_pause')) }, { t: '迴圈裡真的掉下隕石', r: () => (by('forever')['created:Food'] || 0) >= 2 }], hint: '為什麼不用 Enemy？因為「當 Enemy 被建立時」會把隕石也變成閃燈幽浮！類別會決定哪些事件對它有效。' },
    { title: '魔王：幽浮母艦', adds: ['bounce'], start: 'prev', sol: () => WS(start(sh9().concat(shBoss())), fnDef('召喚幽浮', ufoMake()), shootUp(), spreadShot(), every(2500, [IF(cmp('LT', count('Enemy'), 3), [fnCall('召喚幽浮')])]), onCreated('Enemy', ufoSetup()), bossHit('boss', 'bossHp'), shCrashShield([shake(4, 300), fx('mySprite', 'fire', 600)]), lifeZero('火箭被擊毀了！'), shShieldUpd()),
      story: '幽浮母艦在上方左右移動，有 12 點血！用變數 <b>bossHp</b> 記住血量。', steps: '開機時建立母艦（類別 Enemy）、位置 x 80 y 18、vx 40、撞到牆壁反彈、' + chip('變數 bossHp 設為 12', 'variables') + '。子彈碰到 Enemy 時：' + chip('如果 otherSprite = boss', 'logic') + ' 就扣魔王血，否則照舊擊落幽浮。拿掉原本「分數 ≥ 10 獲勝」。',
      checks: [{ t: '用變數記住魔王的血量', s: (q) => q.has('math_change') && q.has('logic_compare', (b) => q.desc(b, 'variables_get')) }, D.bossSay, D.bossWin('打倒母艦獲勝')],
      hint: '母艦也是 Enemy，所以建立事件會給它 vy 40——在建立母艦之後把 vy 設回 0，或改成只在「每隔一段時間」設定速度。' },
  ];
  const ufoFull = () => ufoMake().concat([setp('enemy1', 'vy', 40), flag('enemy1', 'AutoDestroy'), anim('enemy1', 'ufo', 'ufo2', 200)]);
  T2x[11].sol = () => WS(start(sh9().concat(shBoss())), fnDef('召喚幽浮', ufoFull()), shootUp(), spreadShot(), every(2500, [IF(cmp('LT', count('Enemy'), 3), [fnCall('召喚幽浮')])]), bossHit('boss', 'bossHp'), shCrashShield([shake(4, 300), fx('mySprite', 'fire', 600)]), lifeZero('火箭被擊毀了！'), shShieldUpd());
  T2x[11].hint = '「當 Enemy 被建立時」會對<b>每一個</b> Enemy 生效，母艦也會被設成往下掉、變成小幽浮。所以這一關把幽浮的設定搬回函式「召喚幽浮」裡。';
  T2x[11].steps += '另外把建立事件拿掉，幽浮的 vy、自動銷毀、動畫搬到「召喚幽浮」函式裡。';
  T2.levels.push(...T2x);

  // ---------------- Track 3 side-view shooter, levels 9–20 ----------------
  const ss9 = () => sky().concat(sship(), [setLife(3), sayT('mySprite', '出擊！')]);
  const jetMake = () => [mk('enemy1', 'Enemy', 'm2'), pos('enemy1', 165, rnd(10, 110))];
  const jetSetup = () => [setp('sprite', 'vx', -60), B('sp_set_prop', { P: 'vy' }, { VAR: sv('sprite'), V: rnd(-30, 30) }), flag('sprite', 'AutoDestroy'), anim('sprite', 'm2', 'm2b', 250)];
  const ssShieldUpd = () => EV('gm_on_update', null, [IFE(pressedB('B'), [setImg('mySprite', 'rocketShield')], [setImg('mySprite', 'rocket')])]);
  const powerUp = () => overlap('Player', 'Food', [IFE(cmp('LT', B('in_life'), 3), [life(1), sayT('mySprite', '+1 命')], [score(5), sayT('mySprite', '+5 分')]), destroyFx('otherSprite', 'confetti')]);
  const powerRain = () => every(1000, [IFE(chance(20), [mk('pw', 'Food', 'apple'), pos('pw', 165, rnd(10, 110)), setp('pw', 'vx', -40), flag('pw', 'AutoDestroy')], jetMake())]);
  const twin = () => onA([proj('mySprite', 'bolt', 200, -15), proj('mySprite', 'bolt', 200, 15), sound('pewPew')]);
  const bomb = () => onB('B', [IF(cmp('GT', vb('bombs'), 0), [destroyAll('Enemy'), chg('bombs', -1), shake(6, 500), sayJ('mySprite', '炸彈 ', vb('bombs'), 800)])]);
  const ssBoss = () => [mk('boss', 'Enemy', 'bossM'), pos('boss', 140, 60), setp('boss', 'vy', 35), bounce('boss'), setN('bossHp', 15)];
  const T3x = [
    { title: '戰機說話', adds: ['say', 'join'], start: 'prev', sol: () => WS(start(ss9()), shootRight(), wave3(true), zapSay(), crash(), winIf(10)),
      story: '擊落敵機時，戰機說出目前的戰績。', steps: '開機時說「出擊！」；擊落時說 ' + chip('組合 擊落 ＋ 分數', 'text') + '。',
      checks: [D.sayStart(), { t: '說的話用「組合」把文字和分數接起來', s: (q) => q.has('tx_join', (b) => q.desc(b, 'in_score')) }, { t: '擊落敵機時說出戰績', r: () => ov('Projectile', 'Enemy', 'say:Player') > 0 }], hint: '「組合」在文字分類。' },
    { title: '生命歸零', adds: ['life_zero'], start: 'prev', sol: () => WS(start(ss9()), shootRight(), wave3(true), zapSay(), crash(), winIf(10), lifeZero('戰機墜毀了！')),
      story: '命用完時顯示「戰機墜毀了！」並結束遊戲。', steps: chip('當生命值歸零時', 'info') + '：顯示文字、遊戲結束 輸。', checks: [D.lifeZero], hint: '測試：故意撞 3 架敵機。' },
    { title: '按住 B 開護盾', adds: ['ifelse', 'is_pressed', 'set_img'], start: 'prev', sol: () => WS(start(ss9()), shootRight(), wave3(true), zapSay(), shCrashShield(), winIf(10), lifeZero('戰機墜毀了！'), ssShieldUpd()),
      story: '按住 B 開護盾，撞到敵機不扣命。', steps: '跟上方射擊一樣：遊戲更新時用「如果…否則」換圖片，撞到時也用「如果…否則」決定要不要扣命。',
      checks: [D.shieldImg, D.shieldSafe, { t: '沒開護盾時撞到還是會扣命', r: () => ov('Player', 'Enemy', 'life') < 0 }], hint: '鍵盤的 B 是 <kbd>Enter</kbd>。' },
    { title: '張嘴的怪獸', adds: ['anim'], start: 'prev', sol: () => WS(start(ss9()), shootRight(), every(1000, jetMake().concat([setp('enemy1', 'vx', -60), flag('enemy1', 'AutoDestroy'), anim('enemy1', 'm2', 'm2b', 250)])), zapSay(), shCrashShield(), winIf(10), lifeZero('戰機墜毀了！'), ssShieldUpd()),
      story: '讓飛過來的怪獸一開一合地張嘴。', steps: '建立敵機後 ' + chip('播放動畫 enemy1 怪獸 2 / 怪獸 2（張嘴） 250 循環', 'animation') + '。', checks: [D.anim('Enemy')], hint: '間隔 250 毫秒。' },
    { title: '建立事件', adds: ['on_created'], start: 'prev', sol: () => WS(start(ss9()), shootRight(), every(1000, jetMake()), onCreated('Enemy', jetSetup()), zapSay(), shCrashShield(), winIf(10), lifeZero('戰機墜毀了！'), ssShieldUpd()),
      story: '敵機的速度、亂飄、自動銷毀、動畫都搬到 <b>當 Enemy 被建立時</b>。', steps: '每秒事件只留「建立＋位置」，其他搬進建立事件，角色改成 sprite。',
      checks: [D.created('設定速度、自動銷毀和動畫'), { t: '在建立事件裡設定往左飛', r: () => fresh('iv', (e) => e.vx < 0) >= 2 && (by('cr:Enemy')['flag:AutoDestroy:Enemy:true'] || 0) >= 2 }], hint: '事件裡的 sprite 就是剛出生的敵機。' },
    { title: '補給：如果…否則', adds: ['chance', 'life_get2', 'compare'], start: 'prev', sol: () => WS(start(ss9()), shootRight(), powerRain(), onCreated('Enemy', jetSetup()), zapSay(), shCrashShield(), powerUp(), winIf(10), lifeZero('戰機墜毀了！'), ssShieldUpd()),
      story: '有 20% 機率飛來<b>補給蘋果</b>。接到時：如果命少於 3 就補 1 命，否則加 5 分。', steps: '每秒事件：' + chip('如果 20 % 的機率', 'logic') + ' 建立補給（類別 Food），否則建立敵機。Player 碰到 Food：' + chip('如果 生命值 < 3 則 生命值 +1 否則 分數 +5', 'logic') + '。',
      checks: [{ t: '用機率決定補給或敵機', s: (q) => q.has('lg_ifelse', (b) => q.desc(b, 'mt_chance')), r: () => (by('iv')['created:Food'] || 0) >= 1 }, { t: '接到補給（依生命值決定獎勵）', s: (q) => q.has('lg_ifelse', (b) => q.desc(b, 'in_life')), r: () => ov('Player', 'Food', 'life') > 0 || ov('Player', 'Food', 'score') >= 5 }], hint: '「生命值」在資訊分類。' },
    { title: '雙管砲', adds: [], start: 'prev', sol: () => WS(start(ss9()), twin(), powerRain(), onCreated('Enemy', jetSetup()), zapSay(), shCrashShield(), powerUp(), winIf(10), lifeZero('戰機墜毀了！'), ssShieldUpd()),
      story: '按 A 一次射出兩發，一發偏上一發偏下。', steps: '把 A 的發射改成兩發：vy -15 和 vy 15。',
      checks: [{ t: '按 A 一次射出 2 發', r: () => { const o = by('btn:A'); return (o.runs || 0) >= 2 && (o['fired:Player'] || 0) >= 2 * (o.runs || 1); } }], hint: '複製發射積木，改 vy。' },
    { title: '同時最多 4 架', adds: ['count'], start: 'prev', sol: () => WS(start(ss9()), twin(), every(800, [IF(cmp('LT', count('Enemy'), 4), jetMake())]), onCreated('Enemy', jetSetup()), zapSay(), shCrashShield(), powerUp(), winIf(10), lifeZero('戰機墜毀了！'), ssShieldUpd()),
      story: '用陣列的<b>角色數量</b>：畫面上少於 4 架才建立新的。', steps: '每隔 800 毫秒：' + chip('如果 類別 Enemy 的角色數量 < 4', 'logic') + ' 才建立敵機。',
      checks: [{ t: '用「角色數量」限制敵機', s: (q) => q.has('lg_if', (b) => q.desc(b, 'ar_count')) }, { t: '畫面上的敵機從來沒超過 4 架', r: (E) => E.stats.time > 8000 && (E.stats.maxAlive.Enemy || 0) <= 4 && (by('iv')['created:Enemy'] || 0) >= 6 }], hint: '比較符號選 <。' },
    { title: '函式：召喚敵機', adds: ['functions'], start: 'prev', sol: () => WS(start(ss9()), fnDef('召喚敵機', jetMake()), twin(), every(800, [IF(cmp('LT', count('Enemy'), 4), [fnCall('召喚敵機')])]), onCreated('Enemy', jetSetup()), zapSay(), shCrashShield(), powerUp(), winIf(10), lifeZero('戰機墜毀了！'), ssShieldUpd()),
      story: '把「建立敵機＋位置」包成函式「召喚敵機」。', steps: '建立函式，再把每隔 800 毫秒裡的建立換成 ' + chip('呼叫 召喚敵機', 'functions') + '。',
      checks: [D.fn('建立函式並呼叫它'), { t: '用函式召喚的敵機真的出現', r: () => (by('iv')['created:Enemy'] || 0) >= 3 }], hint: '函式分類 → 建立函式…' },
    { title: '特效與鏡頭搖晃', adds: ['start_fx', 'shake'], start: 'prev', sol: () => WS(start(ss9()), fnDef('召喚敵機', jetMake()), twin(), every(800, [IF(cmp('LT', count('Enemy'), 4), [fnCall('召喚敵機')])]), onCreated('Enemy', jetSetup()), zapSay(), shCrashShield([shake(4, 300), fx('mySprite', 'fire', 600)]), powerUp(), winIf(10), lifeZero('戰機墜毀了！'), ssShieldUpd()),
      story: '被撞到時鏡頭搖晃、戰機冒火。', steps: '在扣命的地方加 ' + chip('鏡頭搖晃', 'scene') + ' 和 ' + chip('開始 火焰 特效', 'sprites') + '。',
      checks: [D.shake(['Player', 'Enemy']), D.fxOn(['Player', 'Enemy'])], hint: '放在「否則」裡。' },
    { title: '超級炸彈', adds: ['destroy_all', 'variables'], start: 'prev', sol: () => WS(start(ss9().concat([setN('bombs', 2)])), fnDef('召喚敵機', jetMake()), twin(), bomb(), every(800, [IF(cmp('LT', count('Enemy'), 4), [fnCall('召喚敵機')])]), onCreated('Enemy', jetSetup()), zapSay(), shCrashShield([shake(4, 300), fx('mySprite', 'fire', 600)]), powerUp(), winIf(10), lifeZero('戰機墜毀了！'), ssShieldUpd()),
      story: '按 B 丟超級炸彈：<b>一次銷毀所有敵機</b>！但只有 2 顆，用變數 bombs 記住。', steps: chip('變數 bombs 設為 2', 'variables') + '。按 B：' + chip('如果 bombs > 0 則', 'logic') + ' ' + chip('銷毀所有類別 Enemy 的角色', 'sprites') + '、bombs 減 1、鏡頭搖晃、說出剩幾顆。（按住 B 還是護盾。）',
      checks: [{ t: '用變數限制炸彈數量', s: (q) => q.has('lg_if', (b) => q.desc(b, 'sp_destroy_all') && q.desc(b, 'variables_get')) }, { t: '按 B 炸掉全部敵機', r: () => (by('btn:B')['destroyAll:Enemy'] || 0) >= 1 }, { t: '炸彈用完就不能再炸', r: () => (by('btn:B').runs || 0) >= 3 && (by('btn:B')['destroyAll:Enemy'] || 0) <= 2 }], hint: '測試：按 B 三次，第三次不該再爆炸。' },
    { title: '魔王：怪獸魔王', adds: ['bounce'], start: 'prev', sol: () => WS(start(ss9().concat(ssBoss())), fnDef('召喚敵機', jetMake().concat([setp('enemy1', 'vx', -60), flag('enemy1', 'AutoDestroy'), anim('enemy1', 'm2', 'm2b', 250)])), twin(), every(2500, [IF(cmp('LT', count('Enemy'), 3), [fnCall('召喚敵機')])]), bossHit('boss', 'bossHp'), shCrashShield([shake(4, 300), fx('mySprite', 'fire', 600)]), lifeZero('戰機墜毀了！'), ssShieldUpd()),
      story: '怪獸魔王在右邊上下移動，有 15 點血。這關不能用炸彈喔！', steps: '建立魔王（位置 x 140 y 60、vy 35、撞牆反彈）和 ' + chip('變數 bossHp 設為 15', 'variables') + '。子彈打中時判斷是不是魔王。建立事件會對每個 Enemy 生效，所以把敵機的設定搬回「召喚敵機」函式，拿掉建立事件。',
      checks: [{ t: '用變數記住魔王的血量', s: (q) => q.has('math_change') && q.has('logic_compare', (b) => q.desc(b, 'variables_get')) }, D.bossSay, D.bossWin('打倒魔王獲勝')], hint: '如果還留著建立事件，魔王一出生就會往左飛走、還會變小！' },
  ];
  T3.levels.push(...T3x);

  // ---------------- Track 4 platformer, levels 9–20 ----------------
  const pl9 = () => plat().concat([walk()], patrol(), [sayT('mySprite', '衝啊！')]);
  const coinSay = () => onTile('coin', [B('sc_set_tile', { L: vr('location'), T: 'sky' }), score(1), sound('baDing'), sayJ('mySprite', '金幣 ', B('in_score'), 600)]);
  const flagWin = () => onTile('flag', [sound('powerUp'), over(true)]);
  const runUpd = () => EV('gm_on_update', null, [IFE(pressedB('B'), [move('mySprite', 160, 0), setImg('mySprite', 'heroRun')], [move('mySprite', 90, 0), setImg('mySprite', 'hero')])]);
  const dblJump = () => onA([IFE(hitting('mySprite'), [setN('jumps', 1), setp('mySprite', 'vy', -180), sound('jumpUp')], [IF(cmp('LT', vb('jumps'), 2), [chg('jumps', 1), setp('mySprite', 'vy', -150)])])]);
  const enemies3 = () => [{ type: 'controls_repeat_ext', inputs: { TIMES: n(3), DO: blk(mk('enemy1', 'Enemy', 'slime')) } }];
  const plSetup = () => [posB('sprite', { type: 'math_random_int', inputs: { FROM: n(150), TO: n(500) } }, { type: 'math_number', fields: { NUM: 40 } }), setp('sprite', 'ay', 300), setp('sprite', 'vx', 40), bounce('sprite'), anim('sprite', 'slime', 'slime2', 300)];
  const fireball = () => onB('B', [proj('mySprite', 'fireball', 160, 0), sound('pewPew')]);
  const burn = () => overlap('Projectile', 'Enemy', [destroy('sprite'), destroyFx('otherSprite', 'fire'), score(2)]);
  const gate = () => onTile('flag', [IFE(cmp('EQ', count('Enemy'), 0), [sound('powerUp'), over(true)], [sayJ('mySprite', '還有敵人：', count('Enemy'), 800)])]);
  const stomp = () => overlap('Player', 'Enemy', [IFE(cmp('GT', getp('mySprite', 'vy'), 0), [destroyFx('otherSprite', 'disintegrate'), setp('mySprite', 'vy', -120), shake(3, 200), score(1)], [life(-1), destroyFx('otherSprite', 'disintegrate')])]);
  const plBoss = () => [mk('boss', 'Enemy', 'bossSlime'), pos('boss', 300, 40), setp('boss', 'ay', 300), setp('boss', 'vx', 30), bounce('boss'), setN('bossHp', 6)];
  const T4x = [
    { title: '角色說話', adds: ['say', 'join', 'score_get'], start: 'prev', sol: () => WS(start(pl9()), jump(), coinSay(), bump(), lava(), flagWin()),
      story: '吃到金幣時說出「金幣 3」。', steps: '開機時說「衝啊！」；吃金幣的事件加 ' + chip('角色 mySprite 說 組合 金幣 ＋ 分數', 'sprites') + '。',
      checks: [D.sayStart(), { t: '說的話用「組合」把文字和分數接起來', s: (q) => q.has('tx_join', (b) => q.desc(b, 'in_score')) }, { t: '吃金幣時說出分數', r: () => (by('tile:Player|coin')['say:Player'] || 0) > 0 }], hint: '「組合」在文字分類。' },
    { title: '生命歸零', adds: ['life_zero'], start: 'prev', sol: () => WS(start(pl9()), jump(), coinSay(), bump(), lava(), flagWin(), lifeZero('挑戰失敗！')),
      story: '命用完時顯示「挑戰失敗！」。', steps: chip('當生命值歸零時', 'info') + '：顯示文字、遊戲結束 輸。', checks: [D.lifeZero], hint: '測試：掉進岩漿 3 次。' },
    { title: '按住 B 衝刺', adds: ['on_update', 'ifelse', 'is_pressed', 'set_img'], start: 'prev', sol: () => WS(start(pl9()), runUpd(), jump(), coinSay(), bump(), lava(), flagWin(), lifeZero('挑戰失敗！')),
      story: '按住 B 衝刺：跑得更快，圖片換成衝刺小雞；放開就恢復。', steps: chip('當遊戲更新時', 'game') + '：' + chip('如果 按鍵 B 被按下 則', 'logic') + ' ' + chip('使用按鍵移動 vx 160 vy 0', 'controller') + ' 並換衝刺圖片，' + chip('否則', 'logic') + ' vx 90 並換回原圖。',
      checks: [D.shieldImg, { t: '衝刺時移動速度變快', r: () => (by('upd')['move:Player'] || 0) > 0 && (ENG.E.stats.pressed.B || 0) > 0 && ENG.E.stats.maxX > 80 }], hint: '鍵盤的 B 是 <kbd>Enter</kbd>。' },
    { title: '走路動畫', adds: ['anim'], start: 'prev', sol: () => WS(start(pl9().concat([anim('mySprite', 'hero', 'hero2', 150)])), runUpd(), jump(), coinSay(), bump(), lava(), flagWin(), lifeZero('挑戰失敗！')),
      story: '讓小雞的腳動起來！', steps: chip('播放動畫 mySprite 小雞 / 小雞（走路） 150 循環', 'animation') + '。',
      checks: [D.anim('Player')], hint: '注意：衝刺時會換圖片，動畫就停了——下一關之後可以想想怎麼改。' },
    { title: '建立事件', adds: ['on_created', 'repeat', 'random'], start: 'prev', sol: () => WS(start(plat().concat([walk()], enemies3(), [setLife(3), sayT('mySprite', '衝啊！')])), onCreated('Enemy', plSetup()), runUpd(), jump(), coinSay(), bump(), lava(), flagWin(), lifeZero('挑戰失敗！')),
      story: '用重複建立 3 隻史萊姆，再用 <b>當 Enemy 被建立時</b> 幫每一隻設定位置、重力、速度、反彈和動畫。', steps: '開機時 ' + chip('重複 3 次', 'loops') + ' 建立史萊姆；建立事件裡：位置 x ' + chip('隨機 150 到 500', 'math') + ' y 40、ay 300、vx 40、撞牆反彈、動畫。',
      checks: [D.created('設定位置、重力和反彈'), { t: '三隻史萊姆都在巡邏', r: (E) => (by('cr:Enemy')['flag:BounceOnWall:Enemy:true'] || 0) >= 3 && E.stats.patrolMoved > 60 }], hint: '事件裡的 sprite 就是剛被建立的那一隻。' },
    { title: '二段跳', adds: ['variables', 'compare'], start: 'prev', sol: () => WS(start(plat().concat([walk()], enemies3(), [setLife(3), sayT('mySprite', '衝啊！')])), onCreated('Enemy', plSetup()), runUpd(), dblJump(), coinSay(), bump(), lava(), flagWin(), lifeZero('挑戰失敗！')),
      story: '在空中還能再跳<b>一次</b>！用變數 <b>jumps</b> 記住跳了幾次。', steps: '按 A：' + chip('如果 碰到下方的牆 則', 'logic') + ' jumps 設為 1 並跳；' + chip('否則', 'logic') + ' ' + chip('如果 jumps < 2 則', 'logic') + ' jumps 加 1 再跳一次。',
      checks: [{ t: '用變數記住跳了幾次', s: (q) => q.has('lg_ifelse', (b) => q.desc(b, 'sc_hitting') && q.desc(b, 'variables_get')) }, { t: '在空中再跳一次', r: (E) => E.stats.airJumps >= 1 }, { t: '不能無限跳（空中最多一次）', r: (E) => E.stats.airJumps >= 1 && E.stats.airJumps <= E.stats.groundJumps }], hint: '測試：跳起來後在空中再按一次 A，再按第三次應該不會跳。' },
    { title: '火球', adds: ['projectile_right', 'destroy_fx', 'score_change'], start: 'prev', sol: () => WS(start(plat().concat([walk()], enemies3(), [setLife(3), sayT('mySprite', '衝啊！')])), onCreated('Enemy', plSetup()), dblJump(), fireball(), burn(), coinSay(), bump(), lava(), flagWin(), lifeZero('挑戰失敗！')),
      story: '按 B 丟出火球，燒掉史萊姆！（這關先拿掉衝刺。）', steps: chip('當按鍵 B 按下 時', 'controller') + '：發射火球 vx 160。Projectile 碰到 Enemy：銷毀火球、用火焰銷毀史萊姆、加 2 分。',
      checks: [{ t: '按 B 丟火球', r: () => (by('btn:B')['fired:Player'] || 0) >= 2 }, { t: '火球燒掉史萊姆', r: () => ov('Projectile', 'Enemy', 'fx:Enemy') > 0 }], hint: '投射物會穿過地形，火球不會被牆擋住。' },
    { title: '清光才能過關', adds: ['count', 'eq'], start: 'prev', sol: () => WS(start(plat().concat([walk()], enemies3(), [setLife(3), sayT('mySprite', '衝啊！')])), onCreated('Enemy', plSetup()), dblJump(), fireball(), burn(), coinSay(), bump(), lava(), gate(), lifeZero('挑戰失敗！')),
      story: '終點旗只有在史萊姆<b>全部被打倒</b>時才算數；還有敵人時，小雞說出還剩幾隻。', steps: '碰到旗子：' + chip('如果 類別 Enemy 的角色數量 = 0 則', 'logic') + ' 獲勝，' + chip('否則', 'logic') + ' 說 ' + chip('組合 還有敵人： ＋ 角色數量', 'text') + '。',
      checks: [{ t: '用「角色數量」判斷能不能過關', s: (q) => q.has('sc_on_tile', (b) => q.desc(b, 'ar_count')) }, { t: '打倒全部史萊姆', r: (E) => (E.stats.destroyed.Enemy || 0) >= 3 }, C.winBy('tile:Player|flag', 0, '清光後碰到旗子獲勝')], hint: '「角色數量」在陣列分類。' },
    { title: '函式：召喚史萊姆', adds: ['functions'], start: 'prev', sol: () => WS(start(plat().concat([walk()], [{ type: 'controls_repeat_ext', inputs: { TIMES: n(3), DO: blk(fnCall('召喚史萊姆')) } }], [setLife(3), sayT('mySprite', '衝啊！')])), fnDef('召喚史萊姆', [mk('enemy1', 'Enemy', 'slime')]), onCreated('Enemy', plSetup()), dblJump(), fireball(), burn(), coinSay(), bump(), lava(), gate(), lifeZero('挑戰失敗！')),
      story: '把「建立史萊姆」包成函式。', steps: '建立函式「召喚史萊姆」，開機時重複 3 次呼叫它。',
      checks: [D.fn('建立函式並呼叫它'), { t: '用函式召喚了 3 隻', r: (E) => (E.stats.startCreated.Enemy || 0) >= 3 }], hint: '函式分類 → 建立函式…' },
    { title: '踩扁史萊姆', adds: ['get_prop', 'compare', 'shake'], start: 'prev', sol: () => WS(start(plat().concat([walk()], [{ type: 'controls_repeat_ext', inputs: { TIMES: n(3), DO: blk(fnCall('召喚史萊姆')) } }], [setLife(3), sayT('mySprite', '衝啊！')])), fnDef('召喚史萊姆', [mk('enemy1', 'Enemy', 'slime')]), onCreated('Enemy', plSetup()), dblJump(), fireball(), burn(), coinSay(), stomp(), lava(), gate(), lifeZero('挑戰失敗！')),
      story: '從上面<b>踩</b>史萊姆就能打倒它：碰到時如果小雞正在往下掉（vy > 0），就踩扁並彈起來；否則才扣命。', steps: 'Player 碰到 Enemy：' + chip('如果 mySprite vy > 0 則', 'logic') + ' 銷毀史萊姆、vy 設為 -120、' + chip('鏡頭搖晃', 'scene') + '、加分；' + chip('否則', 'logic') + ' 扣命。',
      checks: [{ t: '用「mySprite vy > 0」判斷是不是踩下去', s: (q) => q.has('lg_ifelse', (b) => q.desc(b, 'sp_get_prop')) }, { t: '踩扁史萊姆時鏡頭搖晃', r: () => ov('Player', 'Enemy', 'shake') > 0 }], hint: 'vy 是正的代表往下掉。' },
    { title: '天降補給：重複無限次', adds: ['forever', 'pause', 'start_fx', 'life_change', 'arith'], start: 'prev', sol: () => WS(start(plat().concat([walk()], [{ type: 'controls_repeat_ext', inputs: { TIMES: n(3), DO: blk(fnCall('召喚史萊姆')) } }], [setLife(3), sayT('mySprite', '衝啊！')])), fnDef('召喚史萊姆', [mk('enemy1', 'Enemy', 'slime')]), onCreated('Enemy', plSetup()), forever([pauseMs(2500), mk('apple', 'Food', 'apple'), posB('apple', getp('mySprite', 'x'), sub(getp('mySprite', 'y'), 50)), setp('apple', 'vy', 60), flag('apple', 'GhostThroughWalls'), flag('apple', 'AutoDestroy'), fx('apple', 'warmRadial', 3000)]), overlap('Player', 'Food', [life(1), destroyFx('otherSprite', 'confetti')]), dblJump(), fireball(), burn(), coinSay(), stomp(), lava(), gate(), lifeZero('挑戰失敗！')),
      story: '天上每 2.5 秒掉下一顆發光的補血蘋果，就落在小雞頭上！', steps: chip('重複無限次', 'loops') + '：' + chip('暫停 2500', 'loops') + '、建立蘋果（類別 Food）、位置 x = mySprite x、y = ' + chip('mySprite y − 50', 'math') + '、vy 60、穿牆、自動銷毀、' + chip('開始 暖色光環 特效', 'sprites') + '。Player 碰到 Food：生命值 +1。',
      checks: [{ t: '用「重複無限次」和「暫停」', s: (q) => q.has('mc_forever', (b) => q.desc(b, 'mc_pause')) }, { t: '迴圈裡真的掉下發光的蘋果', r: () => (by('forever')['effect:Food'] || 0) >= 1 }, { t: '接到蘋果補 1 命', r: () => ov('Player', 'Food', 'life') > 0 }], hint: '「穿牆」讓蘋果穿過平台掉下來。' },
    { title: '魔王：史萊姆大王', adds: [], start: 'prev', sol: () => WS(start(plat().concat([walk()], plBoss(), [setLife(5), sayT('mySprite', '衝啊！')])), dblJump(), fireball(), bossHit('boss', 'bossHp'), coinSay(), bump(), lava(), lifeZero('挑戰失敗！')),
      story: '史萊姆大王有 6 點血，用火球打倒它！', steps: '建立魔王（x 300、ay 300、vx 30、反彈）和 ' + chip('變數 bossHp 設為 6', 'variables') + '。火球碰到 Enemy 時判斷是不是魔王，扣血、說出血量，歸零就獲勝。',
      checks: [{ t: '用變數記住魔王的血量', s: (q) => q.has('math_change') && q.has('logic_compare', (b) => q.desc(b, 'variables_get')) }, D.bossSay, D.bossWin('打倒魔王獲勝')], hint: '火球是 Projectile，魔王是 Enemy。' },
  ];
  T4.levels.push(...T4x);

  const PLAY = /移動主角|走動|上下移動|往右走|拿到|得分|擊落|吃|碰到：|被.*(碰|撞)|存活|發射|獲勝|贏|跳|掉進|重疊事件|分數是|按住|按 [AB]|打倒|揮劍|接到|撞到時|踩|炸|說出|一隻不剩|清光|掉出|衝刺|燒掉|歸零|還是會扣命/;
  const TRACKS = [T1, T2, T3, T4];
  // ---------- spiral curriculum: 學 → 練 ----------
  // Every new-concept level is followed by a review level that starts from the code as it was BEFORE the previous
  // level, so the student rebuilds the last two concepts from memory (each concept is built three times: once when it
  // is taught, then in the next two review levels). Review levels add no new blocks and are checked by both levels' tasks.
  // RECAP_SKIP: earlier-level tasks that no longer hold after the next level changes the program on purpose.
  const RECAP_SKIP = new Set([
    'platform:13:播放動畫（兩張圖片輪流）',
    'platform:20:用「重複無限次」和「暫停」',
    'platform:20:迴圈裡真的掉下發光的蘋果',
    'shooter:8:幽浮的速度用變數 speed',
    'shooter:8:幽浮真的越來越快',
    'shooter:15:用機率決定掉星星還是幽浮',
    'shooter:17:畫面上的幽浮從來沒超過 4 架',
    'shooter:20:用「重複無限次」和「暫停」',
    'shooter:20:迴圈裡真的掉下隕石',
    'sideshoot:15:用機率決定補給或敵機',
    'sideshoot:17:畫面上的敵機從來沒超過 4 架',
    'sideshoot:20:用變數限制炸彈數量',
    'topdown:3:主角「留在螢幕內」開啟',
    'topdown:6:史萊姆真的在追主角（追 3 秒以上）',
    'topdown:7:開機時開始倒數',
    'topdown:8:用「重複」建立多顆寶石',
    'topdown:8:寶石分散在不同的沙地',
    'topdown:9:碰到旗子格子的事件',
    'topdown:9:迷宮裡還有追擊的史萊姆',
    'topdown:17:用「角色數量」判斷是否全部打倒',
    'topdown:18:每隔一段時間再呼叫一次',
    'topdown:20:用「重複無限次」和「暫停」',
    'topdown:20:迴圈裡真的召喚了史萊姆',
  ]);
  TRACKS.forEach((tr) => {
    const orig = tr.levels;
    orig.forEach((l, i) => { if (l.start === 'prev') { const prev = orig[i - 1]; l.start = () => prev.sol(); } l.concept = i + 1; });
    const out = [];
    orig.forEach((l, i) => {
      out.push(l);
      const a = orig[i - 1], from = a ? a.start : l.start;
      // recap the previous concept's program tasks (its play tasks were about that level's own game situation)
      const kindOf = (c) => c.k || (c.r && PLAY.test(c.t) ? 'play' : 'code');
      const recap = a ? a.checks.filter((c) => kindOf(c) === 'code' && !l.checks.some((d) => d.t === c.t) && !RECAP_SKIP.has(tr.id + ':' + l.concept + ':' + c.t)) : [];
      out.push({
        title: '🔁 複習：' + (a ? a.title + ' ＋ ' : '') + l.title, review: true, concept: l.concept, adds: [], start: from, sol: l.sol,
        story: '<b>螺旋複習</b>：這一關的程式回到' + (a ? '「' + esc(a.title) + '」之前' : '一開始') + '的樣子。不看上一關，憑記憶把' + (a ? '「' + esc(a.title) + '」和' : '') + '「' + esc(l.title) + '」的功能重新拼出來！',
        // recall first: the goal is the checklist; the step-by-step reminder stays folded until the student asks for it
        steps: '先看下面的任務清單，試著自己拼。<details class="recall"><summary>忘記了？打開步驟提醒</summary>' + (a ? '<b>①</b> ' + a.steps + '<br><b>②</b> ' : '') + l.steps + '</details>',
        checks: recap.concat(l.checks),
        hint: (a && a.hint ? a.hint + '<br>' : '') + (l.hint || ''),
      });
    });
    tr.levels = out;
  });
  // rewards: the 20 concept steps keep their growth; a new-concept level pays 60% and its review level 40%
  const baseOf = (i) => Math.round(25 * Math.pow(1.18, Math.floor(i / 2)) * (i % 2 ? 0.4 : 0.6));
  TRACKS.forEach((tr) => tr.levels.forEach((l, i) => {
    l.track = tr; l.idx = i + 1; l.id = tr.id + '-' + (i + 1); l.base = baseOf(i);
    l.solution = l.sol;
    // the checklist is judged by what really happens in the simulator, so tell students what to try
    if (l.checks.some((c) => /扣 1 命/.test(c.t))) l.steps += '<br><b>✅ 自己測試：</b>故意讓敵人碰你一次，確認生命值真的減少。';
    // 🧩 程式任務: done by the program itself as soon as it runs. 🎮 操作驗證: the student must play to prove it works.
    l.checks.forEach((c) => { if (!c.k) c.k = c.r && PLAY.test(c.t) ? 'play' : 'code'; });
  }));
  const byId = (id) => { for (const tr of TRACKS) for (const l of tr.levels) if (l.id === id) return l; return null; };
  const track = (id) => TRACKS.find((t2) => t2.id === id) || TRACKS[0];

  // ---------- 積木配置 tasks, generated from each level's solution ----------
  // Every event block of the solution becomes one program task that names the event and lists the blocks that
  // go inside it (in the words printed on the blocks), so the checklist alone says exactly what to build.
  // It ticks when the student's workspace has the same event (same kinds / button / tile) containing at least
  // those block types — values are left to the level's other tasks, which check the behaviour.
  const label = (b) => b.toString(120).replace(/\s*(展開|收合)\s*/g, ' ').replace(/🖼/g, '（圖片）').replace(/\s+/g, ' ').trim();
  function headText(b) {
    const parts = [];
    b.inputList.forEach((inp) => {
      if (inp.connection && inp.connection.type === Blockly.NEXT_STATEMENT) return;
      inp.fieldRow.forEach((f) => { const t = f.getText(); if (t && t.trim()) parts.push(t.trim()); });
      const c = inp.connection && inp.connection.targetBlock(); if (c) parts.push(label(c));
    });
    return parts.join(' ').replace(/🖼/g, '（圖片）').replace(/\s+/g, ' ').trim();
  }
  // what makes two event blocks "the same event"
  function eventKey(b) {
    const f = (k) => (b.getField(k) ? b.getFieldValue(k) : '');
    const kin = (k) => { const c = b.getInputTargetBlock(k); return c && c.type === 'spritekind' ? c.getFieldValue('KIND') : ''; };
    if (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn') return b.type + ':' + f('NAME');
    return [b.type, kin('KA'), kin('KB'), kin('K'), f('BTN'), f('E'), f('T'), f('KIND')].join('|');
  }
  function stmtChildren(b) {
    const out = [];
    b.inputList.forEach((inp) => { if (!inp.connection || inp.connection.type !== Blockly.NEXT_STATEMENT) return; let c = inp.connection.targetBlock(); while (c) { out.push(c); c = c.getNextBlock(); } });
    return out;
  }
  function blueprint(l) {
    if (typeof Blockly === 'undefined' || !Blockly.Workspace) return [];
    const ws = new Blockly.Workspace();
    try { Blockly.serialization.workspaces.load(l.solution(), ws); } catch (e) { ws.dispose(); return []; }
    const out = ws.getTopBlocks(true).filter((t) => GEN.EVENTS.has(t.type)).map((t) => {
      const kids = stmtChildren(t), key = eventKey(t), need = {};
      kids.forEach((k) => { need[k.type] = (need[k.type] || 0) + 1; });
      const head = headText(t), items = kids.map(label), seen = {};
      const slots = kids.map((k) => { seen[k.type] = (seen[k.type] || 0) + 1; return [k.type, seen[k.type]]; });
      const findEv = (q) => q.all.find((b) => !b.getParent() && GEN.EVENTS.has(b.type) && eventKey(b) === key);
      return {
        t: '「' + head + '」裡面要有：' + (items.join('；') || '（空的也可以）'),
        html: '<b>「' + esc(head) + '」</b>裡面要有：' + (items.length ? '<ol class="bp">' + items.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol>' : '（空的也可以）'),
        k: 'code', bp: true,
        // which listed blocks are already there (shown as small ticks inside the task)
        parts: (q) => { const ev = findEv(q); const have = {}; if (ev) ev.getDescendants(false).forEach((d) => { if (d !== ev && d.isEnabled()) have[d.type] = (have[d.type] || 0) + 1; }); return slots.map(([ty, nth]) => !!ev && (have[ty] || 0) >= nth); },
        s: (q) => q.all.some((b) => !b.getParent() && GEN.EVENTS.has(b.type) && eventKey(b) === key && Object.keys(need).every((ty) => b.getDescendants(false).filter((d) => d !== b && d.type === ty && d.isEnabled()).length >= need[ty])),
      };
    });
    ws.dispose();
    return out;
  }
  // add the generated tasks once, before a level is first shown or judged
  function prepare(l) {
    if (!l || l.prepared || l.special) return l;
    l.prepared = true;
    l.checks = blueprint(l).concat(l.checks);
    return l;
  }
  // ---------- checklist state ----------
  const latch = new Set();
  let statOk = [];
  function resetRun(all) { latch.clear(); if (all) statOk = []; }
  function evalStatic(level, ws) { prepare(level); const q = Q(ws); level.checks.forEach((c) => { if (c.parts) c.partsOk = safe(() => c.parts(q)) || []; }); statOk = level.checks.map((c) => (c.s ? !!safe(() => c.s(q)) : true)); }
  function evalRun(level) {
    const E = ENG.E;
    level.checks.forEach((c, i) => { if (c.r && !latch.has(i) && E.running && !E.error && safe(() => c.r(E))) latch.add(i); });
  }
  function state(level) { prepare(level); return level.checks.map((c, i) => statOk[i] !== false && (!c.r || latch.has(i))); }
  function safe(f) { try { return f(); } catch (e) { return false; } }
  return { TRACKS, byId, track, toolbox, evalStatic, evalRun, state, resetRun, chip, KIT, baseOf, prepare };
})();
