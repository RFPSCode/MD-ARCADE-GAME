// MakeCode Arcade look for Blockly: colours, renderer, toolbox rows, and the image / colour fields.
const CAT = {
  sprites: { name: '角色', c: '#4B7BEC', icon: 'M2 9l12-6-4 11-3-4zM7 10l-1 4 2-3', zh: 'Sprites' },
  controller: { name: '控制器', c: '#D54322', icon: 'M4 5h8a3 3 0 0 1 3 3v2a2 2 0 0 1-3.5 1.3L10 10H6l-1.5 1.3A2 2 0 0 1 1 10V8a3 3 0 0 1 3-3zm0 2v1H3v1h1v1h1V9h1V8H5V7zm7 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z' },
  game: { name: '遊戲', c: '#8854D0', icon: 'M3 3h10v10H3zm2 2v2h2V5zm4 0v2h2V5zM5 9v2h6V9z' },
  music: { name: '音樂', c: '#E30FC0', icon: 'M6 2l8-1v9.5a2.5 2.5 0 1 1-2-2.45V4L8 4.6V12a2.5 2.5 0 1 1-2-2.45z' },
  scene: { name: '場景', c: '#4B6584', icon: 'M1 13l4-6 3 4 2-3 5 5zM11 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z' },
  info: { name: '資訊', c: '#CF6A87', icon: 'M8 14S2 10 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 8-6 8z' },
  loops: { name: '迴圈', c: '#20BF6B', icon: 'M8 2a6 6 0 1 0 6 6h-2a4 4 0 1 1-4-4V6l4-3-4-3z' },
  logic: { name: '邏輯', c: '#45AAF2', icon: 'M2 4h5l2 4-2 4H2l2-4zM9 4h5l-2 4 2 4H9l2-4z' },
  variables: { name: '變數', c: '#EC3B59', icon: 'M3 3h3v2H5v6h1v2H3zm10 0v10h-3v-2h1V5h-1V3z M7 6h2l-1 2 1 2H7l1-2z' },
  math: { name: '數學', c: '#A55EEA', icon: 'M2 7h5V2h2v5h5v2H9v5H7V9H2z' },
  text: { name: '文字', c: '#F5D547', icon: 'M2 3h12v3h-2V5H9v7h2v2H5v-2h2V5H4v1H2z' },
  arrays: { name: '陣列', c: '#FF8F08', icon: 'M2 3h3v2H4v6h1v2H2zm12 0v10h-3v-2h1V5h-1V3zM6 7h1.5v2H6zm2.5 0H10v2H8.5z' },
  animation: { name: '動畫', c: '#03AA74', icon: 'M2 3h8v10H2zm9 2h1v6h-1zm2 1h1v4h-1zM4 5v6l5-3z' },
  functions: { name: '函式', c: '#1446A0', icon: 'M10 2c-2 0-3 1-3.3 3L6.4 6H5v2h1.1l-.8 4c-.1.6-.4 1-1 1H4v2h.5c2 0 3-1 3.3-3l.8-4H10V6H8.9l.2-.8c.1-.6.4-1.2 1-1.2h.9V2z' },
};
const KINDS = [['Player', 'Player'], ['Food', 'Food'], ['Enemy', 'Enemy'], ['Projectile', 'Projectile']];

const LOOK = (() => {
  const P = CAT;
  // Every category gets an explicit style: primary = block, secondary = shadow pills (darker, like MakeCode's
  // "Player" kind pill), tertiary = outline.
  const dark = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = (v) => Math.round(v * (1 - k)); return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join(''); };
  const blockStyles = {};
  Object.keys(P).forEach((k) => { blockStyles[k + '_blocks'] = { colourPrimary: P[k].c, colourSecondary: dark(P[k].c, 0.2), colourTertiary: dark(P[k].c, 0.25) }; });
  Object.assign(blockStyles, {
    loop_blocks: blockStyles.loops_blocks, logic_blocks: blockStyles.logic_blocks, math_blocks: blockStyles.math_blocks, text_blocks: blockStyles.text_blocks,
    variable_blocks: blockStyles.variables_blocks, procedure_blocks: blockStyles.functions_blocks,
    images_blocks: { colourPrimary: '#A5B1C2', colourSecondary: '#A5B1C2', colourTertiary: '#8a96a6' },
  });
  const FONT = 'Monaco, Menlo, "Ubuntu Mono", Consolas, "source-code-pro", "Noto Sans Mono CJK TC", "Microsoft JhengHei", "PingFang TC", monospace';
  const theme = Blockly.Theme.defineTheme('makecode', {
    base: Blockly.Themes.Classic,
    blockStyles,
    componentStyles: {
      workspaceBackgroundColour: '#ecf0f1', toolboxBackgroundColour: '#ffffff', toolboxForegroundColour: '#333333',
      flyoutBackgroundColour: '#5d6566', flyoutForegroundColour: '#fff', flyoutOpacity: 0.96, scrollbarColour: '#c3c3cc', scrollbarOpacity: 0.8,
      insertionMarkerColour: '#000', insertionMarkerOpacity: 0.25, cursorColour: '#d0d0d0',
    },
    fontStyle: { family: FONT, weight: 'bold', size: 12 },
    startHats: false,
  });

  // Zelos (Scratch-like) gives round number slots and hexagon booleans, like MakeCode.
  // MakeCode keeps the classic puzzle notch and tighter, rectangular statement blocks, so we swap those in.
  class MCConstants extends Blockly.zelos.ConstantProvider {
    constructor() {
      super(4);
      this.CORNER_RADIUS = 4;
      this.NOTCH_WIDTH = 16;
      this.NOTCH_HEIGHT = 5;
      this.NOTCH_OFFSET_LEFT = 14;
      this.MIN_BLOCK_HEIGHT = 36;
      this.STATEMENT_INPUT_NOTCH_OFFSET = 16;
      this.STATEMENT_BOTTOM_SPACER = 4;
      this.EMPTY_STATEMENT_INPUT_HEIGHT = 24;
      this.FIELD_TEXT_FONTSIZE = 12;
      this.FIELD_TEXT_FONTWEIGHT = 'bold';
      this.FIELD_TEXT_FONTFAMILY = FONT;
      this.FIELD_BORDER_RECT_RADIUS = 4;
      this.FIELD_BORDER_RECT_HEIGHT = 26;
      this.FIELD_DROPDOWN_BORDER_RECT_HEIGHT = 26;
      this.SELECTED_GLOW_COLOUR = '#ffef5a';
    }
    // Blockly recomputes field heights from the font after the constructor, which made dropdowns 37px,
    // variable pills 40px and number slots 32px. MakeCode lines every inline input up at one height (32px)
    // inside 40px statement rows, so pin the metrics here.
    setFontConstants_(theme) {
      super.setFontConstants_(theme);
      this.FIELD_TEXT_HEIGHT = 24;
      this.FIELD_TEXT_BASELINE = 17;
      this.FIELD_BORDER_RECT_Y_PADDING = 4;
      this.FIELD_BORDER_RECT_HEIGHT = 32;
      this.FIELD_DROPDOWN_BORDER_RECT_HEIGHT = 32;
      this.DUMMY_INPUT_MIN_HEIGHT = 24;
      this.DUMMY_INPUT_SHADOW_MIN_HEIGHT = 24;
      this.EMPTY_INLINE_INPUT_HEIGHT = 32;
      this.MIN_BLOCK_HEIGHT = 40;
    }
    makeNotch() {
      const w = this.NOTCH_WIDTH, h = this.NOTCH_HEIGHT, inner = 4, outer = (w - inner) / 2;
      const P = Blockly.utils.svgPaths;
      const path = (dir) => P.lineTo(dir * outer, h) + P.lineTo(dir * inner, 0) + P.lineTo(dir * outer, -h);
      return { type: this.SHAPES.NOTCH, width: w, height: h, pathLeft: path(1), pathRight: path(-1) };
    }
  }
  class MCRenderer extends Blockly.zelos.Renderer {
    makeConstants_() { return new MCConstants(); }
  }
  Blockly.blockRendering.register('makecode', MCRenderer);

  // Toolbox row: coloured icon tile + name, filled with the category colour when selected (MakeCode style).
  class MCCategory extends Blockly.ToolboxCategory {
    addColourBorder_(colour) { this.rowDiv_.style.setProperty('--c', colour); }
    createIconDom_() {
      const def = this.toolboxItemDef_ || {};
      const meta = CAT[def.toolboxitemid] || {};
      const s = document.createElement('span');
      s.className = 'mcIco';
      s.innerHTML = '<svg viewBox="0 0 16 16"><path d="' + (meta.icon || 'M3 3h10v10H3z') + '"/></svg>';
      return s;
    }
    setSelected(sel) {
      super.setSelected(sel);
      this.rowDiv_.style.backgroundColor = sel ? this.colour_ : '';
    }
  }
  Blockly.registry.register(Blockly.registry.Type.TOOLBOX_ITEM, Blockly.ToolboxCategory.registrationName, MCCategory, true);

  // ---- image field (thumbnail; click opens the sprite editor) ----
  class FieldSprite extends Blockly.Field {
    constructor(value, validator) { super(value || IMG.blank(16, 16), validator); this.SERIALIZABLE = true; this.CURSOR = 'pointer'; }
    static fromJson(o) { return new FieldSprite(o.value); }
    initView() {
      const d = Blockly.utils.dom;
      this.bg_ = d.createSvgElement('rect', { rx: 6, ry: 6, x: 0, y: 0, width: 40, height: 40, style: 'fill:#fff;fill-opacity:1;stroke:rgba(0,0,0,.25)' }, this.fieldGroup_);
      this.im_ = d.createSvgElement('image', { x: 4, y: 4, width: 32, height: 32, style: 'image-rendering:pixelated' }, this.fieldGroup_);
    }
    updateSize_() { this.size_ = new Blockly.utils.Size(40, 40); }
    render_() {
      if (this.im_) this.im_.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', IMG.dataURL(this.getValue(), 64));
      this.updateSize_();
    }
    doClassValidation_(v) { return typeof v === 'string' && v.length ? v : null; }
    showEditor_() { IE.open(this.getValue(), (v) => this.setValue(v)); }
    getText() { return '🖼'; }
  }
  Blockly.fieldRegistry.register('field_sprite', FieldSprite);

  // ---- arcade colour field (swatch grid in a dropdown) ----
  class FieldArcadeColor extends Blockly.Field {
    constructor(value, validator) { super(value === undefined ? 9 : value, validator); this.SERIALIZABLE = true; this.CURSOR = 'pointer'; }
    static fromJson(o) { return new FieldArcadeColor(o.value); }
    initView() {
      this.sw_ = Blockly.utils.dom.createSvgElement('rect', { rx: 12, ry: 12, width: 40, height: 24, style: 'stroke:rgba(0,0,0,.35);stroke-width:2px;fill-opacity:1' }, this.fieldGroup_);
    }
    updateSize_() { this.size_ = new Blockly.utils.Size(40, 24); }
    render_() {
      const v = +this.getValue();
      if (this.sw_) this.sw_.style.fill = v === 0 ? '#ffffff' : PAL[v];
      this.updateSize_();
    }
    doClassValidation_(v) { v = parseInt(v, 10); return v >= 0 && v < 16 ? v : null; }
    showEditor_() {
      const div = Blockly.DropDownDiv.getContentDiv();
      div.innerHTML = '';
      const g = el('div', { class: 'mcSwatches' });
      for (let i = 1; i < 16; i++) {
        const sw = el('i', { title: PAL_NAMES[i] });
        sw.style.background = PAL[i];
        if (i === +this.getValue()) sw.classList.add('sel');
        sw.addEventListener('click', () => { this.setValue(i); Blockly.DropDownDiv.hideIfOwner(this); });
        g.appendChild(sw);
      }
      div.appendChild(g);
      Blockly.DropDownDiv.setColour('#ffffff', '#cccccc');
      Blockly.DropDownDiv.showPositionedByField(this);
    }
    getText() { return PAL_NAMES[+this.getValue()] || ''; }
  }
  Blockly.fieldRegistry.register('field_arcade_color', FieldArcadeColor);

  // A variable dropdown drawn as a red variable pill (MakeCode shows event parameters this way).
  class FieldVarPill extends Blockly.FieldVariable {
    static fromJson(o) { return new FieldVarPill(o.variable, undefined, undefined, undefined, o); }
    applyColour() {
      super.applyColour && super.applyColour();
      if (this.borderRect_) { this.borderRect_.style.fill = P.variables.c; this.borderRect_.style.stroke = dark(P.variables.c, 0.25); this.borderRect_.style.fillOpacity = 1; }
      if (this.textElement_) this.textElement_.style.fill = '#fff';
      if (this.arrow && this.arrow.style) this.arrow.style.fill = '#fff';
    }
    render_() { super.render_(); if (this.borderRect_) { const h = this.size_.height; this.borderRect_.setAttribute('rx', h / 2); this.borderRect_.setAttribute('ry', h / 2); } this.applyColour(); }
  }
  Blockly.fieldRegistry.register('field_var_pill', FieldVarPill);
  const ICON_PLUS = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M12 7v10M7 12h10" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>');
  const ICON_MINUS = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M7 12h10" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>');

  // MakeCode-flavoured wording for the built-in Blockly blocks.
  Object.assign(Blockly.Msg, {
    CONTROLS_REPEAT_TITLE: '重複 %1 次', VARIABLES_SET_TITLE: '變數', VARIABLES_SET_TAIL: '設為', CONTROLS_REPEAT_INPUT_DO: '', CONTROLS_WHILEUNTIL_INPUT_DO: '', CONTROLS_FOR_INPUT_DO: '',
    CONTROLS_WHILEUNTIL_OPERATOR_WHILE: '當條件成立時重複', CONTROLS_WHILEUNTIL_OPERATOR_UNTIL: '重複直到',
    CONTROLS_FOR_TITLE: '讓 %1 從 %2 數到 %3 每次加 %4',
    MATH_RANDOM_INT_TITLE: '隨機選取 %1 到 %2', MATH_CHANGE_TITLE: '變數 %1 改變 %2', VARIABLES_SET: '變數 %1 設為 %2',
    NEW_VARIABLE: '建立變數…', NEW_VARIABLE_TITLE: '新變數名稱：', LOGIC_BOOLEAN_TRUE: '真', LOGIC_BOOLEAN_FALSE: '假', CONTROLS_IF_MSG_IF: '如果', CONTROLS_IF_MSG_THEN: '則',
    LOGIC_OPERATION_AND: '且', LOGIC_OPERATION_OR: '或', LOGIC_NEGATE_TITLE: '非 %1',
  });
  // dropdowns that show pictures (MakeCode's tile / tilemap / background pickers)
  const pic = (img, w, h, alt) => ({ src: IMG.dataURL(img, Math.max(w, h) * 2), width: w, height: h, alt });
  const checker = () => { const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#d9d9d9' : '#ffffff'; g.fillRect(x * 12, y * 12, 12, 12); } return { src: c.toDataURL(), width: 22, height: 22, alt: TILES.sky.name }; };
  const tileOptions = (keys) => (keys || Object.keys(TILES)).map((k) => [k === 'sky' ? checker() : pic(TILES[k].img, 22, 22, TILES[k].name), k]);
  const mapThumb = (k) => {
    const rows = TILEMAPS[k].rows, H = rows.length, W = rows[0].length, c = document.createElement('canvas');
    c.width = W * 4; c.height = H * 4; const g = c.getContext('2d');
    g.fillStyle = '#9fd3ff'; g.fillRect(0, 0, c.width, c.height);
    rows.forEach((r, y) => [...r].forEach((ch, x) => { const t = TILES[TILEMAP_KEY[ch] || 'sky']; if (t.img.replace(/[./]/g, '')) g.drawImage(IMG.canvas(t.img), x * 4, y * 4, 4, 4); }));
    return { src: c.toDataURL(), width: Math.round(W * 4 * 22 / (H * 4)), height: 22, alt: TILEMAPS[k].name };
  };
  const mapOptions = () => Object.keys(TILEMAPS).map((k) => [mapThumb(k), k]);
  const bgOptions = () => Object.keys(BACKGROUNDS).map((k) => [pic(BACKGROUNDS[k].img, 30, 22, BACKGROUNDS[k].name), k]);
  return { theme, tileOptions, mapOptions, bgOptions, ICON_PLUS, ICON_MINUS, dark, FONT };
})();
