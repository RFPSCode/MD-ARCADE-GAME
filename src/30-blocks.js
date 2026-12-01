// Block definitions shaped like MakeCode Arcade (zh-TW wording) and the code generator.
// Like MakeCode: sprite arguments are red variable reporters plugged into round slots, sprites are created
// by a blue reporter ("角色 [圖片] 類別 [Player]") inside "變數 mySprite 設為", kinds are dark-blue shadow pills,
// images sit in a grey picker pill, and optional arguments open with ⊕.
// One generator, two modes: "run" emits generator functions for the scheduler; "display" emits
// MakeCode-style JavaScript for the JavaScript tab.
const GEN = (() => {
  const G = Blockly.JavaScript, O = window.javascript.Order;
  let display = false;
  const FN = () => (display ? 'function' : 'function*');
  const YD = () => (display ? '' : 'yield* ');
  const FV = (b, f) => G.getVariableName(b.getFieldValue(f));
  const val = (b, n, d) => G.valueToCode(b, n, O.NONE) || (d === undefined ? '0' : d);
  // a sprite argument; in run mode it is checked, so using a variable that was never made into a sprite
  // stops the program with a clear message instead of silently doing nothing
  const S = (b, n) => {
    const code = val(b, n || 'VAR', 'null');
    if (display) return code;
    const t = b.getInputTargetBlock(n || 'VAR');
    const name = t && t.type === 'variables_get' ? t.getField('VAR').getText() : '角色';
    return '__S(' + code + ', ' + JSON.stringify(name) + ')';
  };
  const K = (b, n) => val(b, n, 'SpriteKind.Player');
  const body = (b, n) => G.statementToCode(b, n || 'DO');
  const spriteVars = new Set();

  const BLOCKS = [], EXPAND = {};
  function def(type, cat, json, gen, expand) {
    json.type = type; json.style = cat + '_blocks';
    if (json.inputsInline === undefined) json.inputsInline = true;
    BLOCKS.push(json);
    G.forBlock[type] = gen;
    if (expand) EXPAND[type] = expand;
  }
  const inp = (name) => ({ type: 'input_value', name });
  const stmt = { type: 'input_statement', name: 'DO' };
  const pill = (name, v) => ({ type: 'field_var_pill', name, variable: v });
  const dd = (name, options) => ({ type: 'field_dropdown', name, options });
  const ev = (msg, args) => ({ message0: msg, args0: args || [], message1: '%1', args1: [stmt], tooltip: '' });
  const st = (msg, args) => ({ message0: msg, args0: args || [], previousStatement: null, nextStatement: null, tooltip: '' });
  const rep = (msg, args, out) => ({ message0: msg, args0: args || [], output: out || null, tooltip: '' });
  const PROPS = [['x', 'x'], ['y', 'y'], ['vx', 'vx'], ['vy', 'vy'], ['ax', 'ax'], ['ay', 'ay']];
  const BTNS = [['A', 'A'], ['B', 'B'], ['上', 'up'], ['下', 'down'], ['左', 'left'], ['右', 'right']];
  const FX = [['分解', 'disintegrate'], ['火焰', 'fire'], ['暖色光環', 'warmRadial'], ['泡泡', 'bubbles'], ['五彩碎紙', 'confetti']];

  // ---------------- shadow pills ----------------
  def('spritekind', 'sprites', rep('%1', [dd('KIND', KINDS)]), (b) => ['SpriteKind.' + b.getFieldValue('KIND'), O.MEMBER]);
  def('img_picker', 'images', rep('%1', [{ type: 'field_sprite', name: 'IMG' }]), (b) => [IMG.literal(b.getFieldValue('IMG')), O.ATOMIC]);

  // ---------------- loops ----------------
  def('mc_on_start', 'loops', ev('當開機時'), (b) => display ? body(b).replace(/^ {2}/gm, '') : 'game.onStart(' + FN() + ' () {\n' + body(b) + '})\n');
  def('mc_forever', 'loops', ev('重複無限次'), (b) => 'forever(' + FN() + ' () {\n' + body(b) + '})\n');
  def('mc_pause', 'loops', st('暫停 (ms) %1', [inp('MS')]), (b) => YD() + 'pause(' + val(b, 'MS', '100') + ')\n');

  // ---------------- sprites ----------------
  def('sp_create', 'sprites', rep('角色 %1 類別 %2', [inp('IMG'), inp('KIND')], 'Sprite'),
    (b) => ['sprites.create(' + val(b, 'IMG', 'img``') + ', ' + K(b, 'KIND') + ')', O.FUNCTION_CALL]);
  def('sp_projectile', 'sprites', rep('從 %1 發射投射物 %2 vx %3 vy %4', [inp('FROM'), inp('IMG'), inp('VX'), inp('VY')], 'Sprite'),
    (b) => ['sprites.createProjectileFromSprite(' + val(b, 'IMG', 'img``') + ', ' + S(b, 'FROM') + ', ' + val(b, 'VX') + ', ' + val(b, 'VY') + ')', O.FUNCTION_CALL]);
  def('sp_set_vel', 'sprites', st('角色 %1 的速度設為 vx %2 vy %3', [inp('VAR'), inp('VX'), inp('VY')]), (b) => S(b) + '.setVelocity(' + val(b, 'VX') + ', ' + val(b, 'VY') + ')\n');
  def('sp_set_pos', 'sprites', st('角色 %1 的位置設為 x %2 y %3', [inp('VAR'), inp('X'), inp('Y')]), (b) => S(b) + '.setPosition(' + val(b, 'X') + ', ' + val(b, 'Y') + ')\n');
  def('sp_set_prop', 'sprites', st('將 %1 %2 設為 %3', [inp('VAR'), dd('P', PROPS), inp('V')]), (b) => S(b) + '.' + b.getFieldValue('P') + ' = ' + val(b, 'V') + '\n');
  def('sp_change_prop', 'sprites', st('透過 %1 變更 %2 %3', [inp('VAR'), dd('P', PROPS), inp('V')]), (b) => S(b) + '.' + b.getFieldValue('P') + ' += ' + val(b, 'V') + '\n');
  def('sp_get_prop', 'sprites', rep('%1 %2', [inp('VAR'), dd('P', PROPS)], 'Number'), (b) => [S(b) + '.' + b.getFieldValue('P'), O.MEMBER]);
  def('sp_say', 'sprites', st('角色 %1 說 %2', [inp('VAR'), inp('T')]), (b) => S(b) + '.sayText(' + val(b, 'T', '""') + (b.expanded_ ? ', ' + val(b, 'MS', '2000') : '') + ')\n',
    [{ name: 'MS', label: '持續 (ms)', num: 2000 }]);
  def('sp_overlaps', 'sprites', rep('%1 重疊 %2', [inp('VAR'), inp('T')], 'Boolean'), (b) => [S(b) + '.overlapsWith(' + S(b, 'T') + ')', O.FUNCTION_CALL]);
  def('sp_start_fx', 'sprites', st('角色 %1 開始 %2 特效', [inp('VAR'), dd('FX', FX)]), (b) => S(b) + '.startEffect(effects.' + b.getFieldValue('FX') + (b.expanded_ ? ', ' + val(b, 'MS', '500') : '') + ')\n',
    [{ name: 'MS', label: '持續 (ms)', num: 500 }]);
  def('sp_destroy_all', 'sprites', st('銷毀所有類別 %1 的角色', [inp('K')]), (b) => 'sprites.destroyAllSpritesOfKind(' + K(b, 'K') + ')\n');
  def('sp_flag', 'sprites', st('設定 %1 %2 %3', [inp('VAR'), dd('F', [['留在螢幕內', 'StayInScreen'], ['撞到牆壁反彈', 'BounceOnWall'], ['自動銷毀', 'AutoDestroy'], ['幽靈（不碰撞）', 'Ghost'], ['穿牆', 'GhostThroughWalls']]), dd('ON', [['開啟', 'true'], ['關閉', 'false']])]),
    (b) => S(b) + '.setFlag(SpriteFlag.' + b.getFieldValue('F') + ', ' + b.getFieldValue('ON') + ')\n');
  def('sp_set_img', 'sprites', st('將 %1 的圖片設為 %2', [inp('VAR'), inp('IMG')]), (b) => S(b) + '.setImage(' + val(b, 'IMG', 'img``') + ')\n');
  def('sp_destroy', 'sprites', st('銷毀 %1', [inp('VAR')]),
    (b) => 'sprites.destroy(' + S(b) + (b.expanded_ ? ', effects.' + b.getFieldValue('FX') + ', 500' : '') + ')\n',
    [{ name: 'FX', label: '以', field: () => new Blockly.FieldDropdown(FX), tail: '特效' }]);
  def('sp_follow', 'sprites', st('角色 %1 跟隨角色 %2', [inp('VAR'), inp('T')]),
    (b) => S(b) + '.follow(' + S(b, 'T') + (b.expanded_ ? ', ' + val(b, 'V', '100') : '') + ')\n',
    [{ name: 'V', label: '速度', num: 100 }]);
  def('sp_on_overlap', 'sprites', ev('當 %1 的類別 %2 重疊 %3 的類別 %4 時', [pill('A', 'sprite'), inp('KA'), pill('B', 'otherSprite'), inp('KB')]),
    (b) => 'sprites.onOverlap(' + K(b, 'KA') + ', ' + K(b, 'KB') + ', ' + FN() + ' (' + mark(FV(b, 'A')) + ', ' + mark(FV(b, 'B')) + ') {\n' + body(b) + '})\n');
  def('sp_on_created', 'sprites', ev('當 %1 的類別 %2 被建立時', [pill('A', 'sprite'), inp('K')]),
    (b) => 'sprites.onCreated(' + K(b, 'K') + ', ' + FN() + ' (' + mark(FV(b, 'A')) + ') {\n' + body(b) + '})\n');
  def('sp_on_destroyed', 'sprites', ev('當 %1 的類別 %2 被銷毀時', [pill('A', 'sprite'), inp('K')]),
    (b) => 'sprites.onDestroyed(' + K(b, 'K') + ', ' + FN() + ' (' + mark(FV(b, 'A')) + ') {\n' + body(b) + '})\n');

  // ---------------- controller ----------------
  def('ct_move', 'controller', st('使用按鍵移動 %1', [inp('VAR')]),
    (b) => 'controller.moveSprite(' + S(b) + (b.expanded_ ? ', ' + val(b, 'VX', '100') + ', ' + val(b, 'VY', '100') : '') + ')\n',
    [{ name: 'VX', label: 'vx', num: 100 }, { name: 'VY', label: 'vy', num: 100 }]);
  def('ct_on_button', 'controller', ev('當按鍵 %1 %2 時', [dd('BTN', BTNS), dd('E', [['按下', 'Pressed'], ['放開', 'Released']])]),
    (b) => 'controller.' + b.getFieldValue('BTN') + '.onEvent(ControllerButtonEvent.' + b.getFieldValue('E') + ', ' + FN() + ' () {\n' + body(b) + '})\n');
  def('ct_is_pressed', 'controller', rep('按鍵 %1 被按下', [dd('BTN', BTNS)], 'Boolean'), (b) => ['controller.' + b.getFieldValue('BTN') + '.isPressed()', O.FUNCTION_CALL]);

  // ---------------- game ----------------
  def('gm_on_update', 'game', ev('當遊戲更新時'), (b) => 'game.onUpdate(' + FN() + ' () {\n' + body(b) + '})\n');
  def('gm_on_interval', 'game', ev('每隔 %1 毫秒更新遊戲時', [inp('MS')]), (b) => 'game.onUpdateInterval(' + val(b, 'MS', '500') + ', ' + FN() + ' () {\n' + body(b) + '})\n');
  def('gm_over', 'game', st('遊戲結束 %1', [dd('WIN', [['贏', 'true'], ['輸', 'false']])]), (b) => 'game.gameOver(' + b.getFieldValue('WIN') + ')\n');
  def('gm_splash', 'game', st('顯示文字 %1', [inp('T')]), (b) => YD() + 'game.splash(' + val(b, 'T', '""') + ')\n');

  // ---------------- music ----------------
  def('mu_play', 'music', st('播放 %1 %2', [dd('S', [['升級音效 power up', 'powerUp'], ['叮咚 ba ding', 'baDing'], ['跳躍 jump up', 'jumpUp'], ['咻咻 pew pew', 'pewPew'], ['魔杖 magic wand', 'magicWand'], ['失敗 wawawawaa', 'wawawawaa']]), dd('M', [['在背景', 'InBackground'], ['直到結束', 'UntilDone']])]),
    (b) => 'music.play(music.melodyPlayable(music.' + b.getFieldValue('S') + '), music.PlaybackMode.' + b.getFieldValue('M') + ')\n');

  // ---------------- scene ----------------
  const tileField = (name) => ({ type: 'field_dropdown', name, options: LOOK.tileOptions() });
  def('sc_bg', 'scene', st('設定背景顏色為 %1', [{ type: 'field_arcade_color', name: 'C', value: 9 }]), (b) => 'scene.setBackgroundColor(' + b.getFieldValue('C') + ')\n');
  def('sc_bg_img', 'scene', st('設定背景圖片為 %1', [{ type: 'field_dropdown', name: 'I', options: LOOK.bgOptions() }]), (b) => 'scene.setBackgroundImage(assets.image`' + b.getFieldValue('I') + '`)\n');
  def('sc_scroll', 'scene', st('以 vx %1 vy %2 捲動背景', [inp('VX'), inp('VY')]), (b) => 'scroller.scrollBackgroundWithSpeed(' + val(b, 'VX') + ', ' + val(b, 'VY') + ')\n');
  def('sc_tilemap', 'scene', st('設定圖塊地圖為 %1', [{ type: 'field_dropdown', name: 'M', options: LOOK.mapOptions() }]), (b) => 'tiles.setCurrentTilemap(tilemap`' + b.getFieldValue('M') + '`)\n');
  def('sc_camera', 'scene', st('鏡頭跟隨角色 %1', [inp('VAR')]), (b) => 'scene.cameraFollowSprite(' + S(b) + ')\n');
  def('sc_place_random', 'scene', st('將 %1 放在隨機 %2 的上方', [inp('VAR'), tileField('T')]), (b) => 'tiles.placeOnRandomTile(' + S(b) + ', assets.tile`' + b.getFieldValue('T') + '`)\n');
  def('sc_on_tile', 'scene', ev('當 %1 的類別 %2 重疊 %3 在 %4 時', [pill('A', 'sprite'), inp('K'), tileField('T'), pill('L', 'location')]),
    (b) => 'scene.onOverlapTile(' + K(b, 'K') + ', assets.tile`' + b.getFieldValue('T') + '`, ' + FN() + ' (' + mark(FV(b, 'A')) + ', ' + FV(b, 'L') + ') {\n' + body(b) + '})\n');
  def('sc_set_tile', 'scene', st('在 %1 設定 %2', [pill('L', 'location'), tileField('T')]), (b) => 'tiles.setTileAt(' + FV(b, 'L') + ', assets.tile`' + b.getFieldValue('T') + '`)\n');
  def('sc_hitting', 'scene', rep('%1 碰到 %2 的牆', [inp('VAR'), dd('D', [['下方', 'Bottom'], ['上方', 'Top'], ['左邊', 'Left'], ['右邊', 'Right']])], 'Boolean'),
    (b) => [S(b) + '.isHittingTile(CollisionDirection.' + b.getFieldValue('D') + ')', O.FUNCTION_CALL]);

  // ---------------- info ----------------
  def('in_set_score', 'info', st('設定分數為 %1', [inp('V')]), (b) => 'info.setScore(' + val(b, 'V') + ')\n');
  def('in_change_score', 'info', st('分數變更 %1', [inp('V')]), (b) => 'info.changeScoreBy(' + val(b, 'V', '1') + ')\n');
  def('in_score', 'info', rep('分數', [], 'Number'), () => ['info.score()', O.FUNCTION_CALL]);
  def('in_set_life', 'info', st('設定生命值為 %1', [inp('V')]), (b) => 'info.setLife(' + val(b, 'V', '3') + ')\n');
  def('in_change_life', 'info', st('生命值變更 %1', [inp('V')]), (b) => 'info.changeLifeBy(' + val(b, 'V', '-1') + ')\n');
  def('in_life', 'info', rep('生命值', [], 'Number'), () => ['info.life()', O.FUNCTION_CALL]);
  def('in_countdown', 'info', st('開始倒數 %1 (秒)', [inp('V')]), (b) => 'info.startCountdown(' + val(b, 'V', '10') + ')\n');
  def('in_on_countdown', 'info', ev('當倒數結束時'), (b) => 'info.onCountdownEnd(' + FN() + ' () {\n' + body(b) + '})\n');
  def('in_on_life_zero', 'info', ev('當生命值歸零時'), (b) => 'info.onLifeZero(' + FN() + ' () {\n' + body(b) + '})\n');

  // ---------------- logic ----------------
  def('lg_if', 'logic', { message0: '如果 %1 則', args0: [inp('C')], message1: '%1', args1: [stmt], previousStatement: null, nextStatement: null },
    (b) => 'if (' + val(b, 'C', 'false') + ') {\n' + body(b) + '}\n');
  def('lg_ifelse', 'logic', { message0: '如果 %1 則', args0: [inp('C')], message1: '%1', args1: [stmt], message2: '否則', message3: '%1', args3: [{ type: 'input_statement', name: 'ELSE' }], previousStatement: null, nextStatement: null },
    (b) => 'if (' + val(b, 'C', 'false') + ') {\n' + body(b) + '} else {\n' + body(b, 'ELSE') + '}\n');

  // ---------------- arrays / animation / text / math extras ----------------
  def('ar_count', 'arrays', rep('類別 %1 的角色數量', [inp('K')], 'Number'), (b) => ['sprites.allOfKind(' + K(b, 'K') + ').length', O.MEMBER]);
  def('an_run', 'animation', st('播放動畫 %1 圖片 %2 %3 間隔 (ms) %4 循環 %5', [inp('VAR'), inp('IMG'), inp('IMG2'), inp('MS'), dd('LOOP', [['開啟', 'true'], ['關閉', 'false']])]),
    (b) => 'animation.runImageAnimation(' + S(b) + ', [' + val(b, 'IMG', 'img``') + ', ' + val(b, 'IMG2', 'img``') + '], ' + val(b, 'MS', '200') + ', ' + b.getFieldValue('LOOP') + ')\n');
  def('sc_shake', 'scene', st('鏡頭搖晃 %1 像素 持續 %2 (ms)', [inp('A'), inp('MS')]), (b) => 'scene.cameraShake(' + val(b, 'A', '4') + ', ' + val(b, 'MS', '500') + ')\n');
  def('tx_join', 'text', rep('組合 %1 %2', [inp('A'), inp('B')], 'String'), (b) => ['("" + ' + val(b, 'A', '""') + ' + ' + val(b, 'B', '""') + ')', O.ADDITION]);
  def('mt_chance', 'math', rep('%1 % 的機率', [inp('P')], 'Boolean'), (b) => ['Math.percentChance(' + val(b, 'P', '50') + ')', O.FUNCTION_CALL]);

  // MakeCode's text slot is a plain white oval (no quote marks)
  BLOCKS.push({ type: 'text', message0: '%1', args0: [{ type: 'field_input', name: 'TEXT', text: '' }], output: 'String', style: 'text_blocks', tooltip: '' });
  delete Blockly.Blocks.text;
  Blockly.common.defineBlocksWithJsonArray(BLOCKS);

  // ---------------- ⊕ / ⊖ optional arguments ----------------
  Object.keys(EXPAND).forEach((type) => {
    const spec = EXPAND[type], B = Blockly.Blocks[type], init0 = B.init;
    B.init = function () { init0.call(this); this.expanded_ = false; this.addToggle_(); };
    B.addToggle_ = function () {
      if (this.getInput('EXPBTN')) this.removeInput('EXPBTN');
      this.appendDummyInput('EXPBTN').appendField(new Blockly.FieldImage(this.expanded_ ? LOOK.ICON_MINUS : LOOK.ICON_PLUS, 22, 22, this.expanded_ ? '收合' : '展開', () => {
        if (this.isInFlyout) return;
        this.setExpanded(!this.expanded_);
        BUS.emit('block-expanded');
      }));
    };
    B.setExpanded = function (on) {
      if (on === this.expanded_) return;
      this.expanded_ = on;
      if (on) {
        spec.forEach((p) => {
          if (p.field) { const i = this.appendDummyInput(p.name + '_IN'); i.appendField(p.label); i.appendField(p.field(), p.name); if (p.tail) i.appendField(p.tail); }
          else { const i = this.appendValueInput(p.name).appendField(p.label); if (this.workspace && !this.isInFlyout) i.connection.setShadowState({ type: 'math_number', fields: { NUM: p.num } }); else i.connection.setShadowState({ type: 'math_number', fields: { NUM: p.num } }); }
        });
      } else spec.forEach((p) => this.removeInput(p.field ? p.name + '_IN' : p.name, true));
      this.addToggle_();
    };
    B.saveExtraState = function () { return this.expanded_ ? { expanded: true } : null; };
    B.loadExtraState = function (s) { this.setExpanded(!!(s && s.expanded)); };
  });

  // ---------------- built-ins ----------------
  ['procedures_callnoreturn', 'procedures_callreturn'].forEach((type) => {
    const B = Blockly.Blocks[type]; if (!B || B.__mc) return; const init0 = B.init; B.__mc = true;
    B.init = function () { init0.call(this); const r = this.getInput('TOPROW'); if (r) r.insertFieldAt(0, '呼叫'); };
  });
  Object.assign(Blockly.Msg, { PROCEDURES_DEFNORETURN_TITLE: '函式', PROCEDURES_DEFRETURN_TITLE: '函式', PROCEDURES_DEFNORETURN_PROCEDURE: 'doSomething', PROCEDURES_DEFRETURN_PROCEDURE: 'doSomething', PROCEDURES_BEFORE_PARAMS: '參數：', PROCEDURES_CALL_BEFORE_PARAMS: '參數：', PROCEDURES_DEFRETURN_RETURN: '回傳' });
  G.forBlock.variables_set = (b) => {
    const v = FV(b, 'VAR'), c = b.getInputTargetBlock('VALUE');
    if (c && (c.type === 'sp_create' || c.type === 'sp_projectile')) mark(v);
    return v + ' = ' + val(b, 'VALUE', '0') + '\n';
  };
  G.forBlock.math_change = (b) => FV(b, 'VAR') + ' += ' + val(b, 'DELTA', '1') + '\n';
  G.forBlock.math_random_int = (b) => ['randint(' + val(b, 'FROM') + ', ' + val(b, 'TO') + ')', O.FUNCTION_CALL];
  G.forBlock.procedures_defnoreturn = G.forBlock.procedures_defreturn = (b) => {
    const name = G.getProcedureName(b.getFieldValue('NAME'));
    const args = b.getVarModels().map((v) => G.getVariableName(v.getId()));
    let code = body(b, 'STACK');
    if (b.getInput('RETURN')) code += '  return ' + val(b, 'RETURN', 'null') + '\n';
    G.definitions_['%' + name] = FN() + ' ' + name + '(' + args.join(', ') + ') {\n' + code + '}';
    return null;
  };
  const callArgs = (b) => (b.arguments_ || []).map((_, i) => val(b, 'ARG' + i, 'null')).join(', ');
  G.forBlock.procedures_callnoreturn = (b) => YD() + G.getProcedureName(b.getFieldValue('NAME')) + '(' + callArgs(b) + ')\n';
  G.forBlock.procedures_callreturn = (b) => ['(' + YD() + G.getProcedureName(b.getFieldValue('NAME')) + '(' + callArgs(b) + '))', O.ATOMIC];
  G.addReservedWords('animation,Math,sprites,controller,game,scene,info,music,SpriteKind,pause,forever,randint,img,ControllerButtonEvent,__LT,Sprite,tiles,tilemap,assets,scroller,SpriteFlag,CollisionDirection,effects');
  function mark(n) { spriteVars.add(n); return n; }

  const EVENTS = new Set(['sc_on_tile', 'mc_on_start', 'mc_forever', 'sp_on_overlap', 'sp_on_created', 'sp_on_destroyed', 'ct_on_button', 'gm_on_update', 'gm_on_interval', 'in_on_countdown', 'in_on_life_zero', 'procedures_defnoreturn', 'procedures_defreturn']);

  function build(ws, asDisplay) {
    display = !!asDisplay;
    spriteVars.clear();
    G.INFINITE_LOOP_TRAP = display ? null : 'if (--__LT < 0) { __LT = 400; yield 0; }\n';
    G.init(ws);
    let code = '';
    const tops = ws.getTopBlocks(true);
    // run mode: register every event first and run 「當開機時」 last, like MakeCode (so 「當…被建立時」 also
    // applies to sprites made at start); the JavaScript tab still shows the start code first
    tops.sort((a, b) => ((b.type === 'mc_on_start') - (a.type === 'mc_on_start')) * (display ? 1 : -1));
    for (const b of tops) {
      if (!EVENTS.has(b.type) || !b.isEnabled()) continue;
      const c = G.blockToCode(b);
      if (typeof c === 'string' && c) code += c + (display ? '\n' : '');
    }
    code = G.finish(code);
    if (display) {
      code = code.replace(/^var (.+);$/m, (m, list) => list.split(', ').map((n) => 'let ' + n + (spriteVars.has(n) ? ': Sprite' : '') + ' = null').join('\n'));
      if (!/\blocation\b/.test(code)) code = code.replace(/\blocation2\b/g, 'location');
      code = code.replace(/;$/gm, '').replace(/\bvar\b/g, 'let').replace(/\n{3,}/g, '\n\n').trim() + '\n';
    } else {
      code = 'var __LT = 400;\n' + code;
    }
    display = false;
    return code;
  }
  return { build, EVENTS };
})();
