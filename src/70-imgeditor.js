// Sprite image editor (Editor / Gallery like MakeCode's), opened from any image field.
const IE = (() => {
  let im, cb, color = 15, tool = 'pen', hist = [], drawing = false, view = 'editor', cvs, cell = 20;
  function open(value, done) {
    im = IMG.parse(value); cb = done; hist = []; view = IMG.isBlank(value) ? 'gallery' : 'editor';
    UI.modal('<div class="ie">' +
      '<div class="ieTop"><div class="seg"><button data-v="editor">編輯器</button><button data-v="gallery">圖庫</button></div><span style="flex:1"></span><span style="opacity:.7;font-size:13px">點方格畫畫，右鍵擦除</span></div>' +
      '<div class="ieMain" id="ieMain"></div>' +
      '<div class="ieBot"><label>大小 <select id="ieSize"><option value="8">8×8</option><option value="16">16×16</option><option value="32">32×32</option></select></label>' +
      '<button class="ieGhost" id="ieUndo">↶ 復原</button><button class="ieGhost" id="ieClear">清空</button><span class="sp"></span><button class="ieGhost" id="ieCancel">取消</button><button class="ieDone" id="ieOk">完成</button></div></div>', { wide: true, onClose: null });
    document.querySelectorAll('.ieTop .seg button').forEach((b) => b.addEventListener('click', () => { view = b.dataset.v; paint(); }));
    const sz = $('ieSize'); sz.value = String(im.w === im.h && [8, 16, 32].includes(im.w) ? im.w : 16);
    sz.addEventListener('change', () => { push(); resize(+sz.value); draw(); });
    $('ieUndo').onclick = () => { if (hist.length) { im = hist.pop(); draw(); } };
    $('ieClear').onclick = () => { push(); im.px.fill(0); draw(); };
    $('ieCancel').onclick = () => UI.closeModal();
    $('ieOk').onclick = () => { const v = IMG.stringify(im); UI.closeModal(); cb && cb(v); AU.sfx('click'); };
    paint();
  }
  function push() { hist.push({ w: im.w, h: im.h, px: im.px.slice() }); if (hist.length > 60) hist.shift(); }
  function resize(n) {
    const px = new Uint8Array(n * n);
    for (let y = 0; y < Math.min(n, im.h); y++) for (let x = 0; x < Math.min(n, im.w); x++) px[y * n + x] = im.px[y * im.w + x];
    im = { w: n, h: n, px };
  }
  function paint() {
    document.querySelectorAll('.ieTop .seg button').forEach((b) => b.classList.toggle('on', b.dataset.v === view));
    const m = $('ieMain'); m.innerHTML = '';
    if (view === 'gallery') return gallery(m);
    const pal = el('div', { class: 'iePal' });
    PAL.forEach((c, i) => {
      const s = el('i', { title: PAL_NAMES[i], class: i === 0 ? 't0' : '' });
      if (i) s.style.background = c;
      if (i === color) s.classList.add('sel');
      s.onclick = () => { color = i; if (tool === 'erase') tool = 'pen'; paint(); };
      pal.appendChild(s);
    });
    const tools = el('div', { class: 'ieTools' });
    [['pen', '✏️', '畫筆'], ['erase', '🧽', '橡皮擦'], ['fill', '🪣', '填滿']].forEach(([k, ic, tt]) => {
      const b = el('button', { title: tt }, ic); if (k === tool) b.classList.add('on');
      b.onclick = () => { tool = k; paint(); }; tools.appendChild(b);
    });
    const wrap = el('div', { class: 'ieCanvasWrap' });
    cvs = el('canvas', { id: 'ieCanvas' });
    wrap.appendChild(cvs);
    m.append(pal, tools, wrap);
    requestAnimationFrame(() => {
      const r = wrap.getBoundingClientRect();
      cell = Math.max(6, Math.floor(Math.min(r.width - 28, r.height - 28) / Math.max(im.w, im.h)));
      cvs.width = im.w * cell; cvs.height = im.h * cell;
      draw();
    });
    cvs.addEventListener('contextmenu', (e) => e.preventDefault());
    cvs.addEventListener('pointerdown', (e) => { drawing = true; cvs.setPointerCapture(e.pointerId); push(); act(e); });
    cvs.addEventListener('pointermove', (e) => { if (drawing) act(e); });
    cvs.addEventListener('pointerup', () => { drawing = false; });
  }
  function act(e) {
    const r = cvs.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left) / r.width * im.w), y = Math.floor((e.clientY - r.top) / r.height * im.h);
    if (x < 0 || y < 0 || x >= im.w || y >= im.h) return;
    const c = e.button === 2 || e.buttons === 2 || tool === 'erase' ? 0 : color;
    if (tool === 'fill') { flood(x, y, c); drawing = false; }
    else im.px[y * im.w + x] = c;
    draw();
  }
  function flood(x, y, c) {
    const from = im.px[y * im.w + x]; if (from === c) return;
    const st = [[x, y]];
    while (st.length) {
      const [a, b] = st.pop();
      if (a < 0 || b < 0 || a >= im.w || b >= im.h || im.px[b * im.w + a] !== from) continue;
      im.px[b * im.w + a] = c; st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
    }
  }
  function draw() {
    if (!cvs || view !== 'editor') return paint();
    if (cvs.width !== im.w * cell) { cvs.width = im.w * cell; cvs.height = im.h * cell; }
    const g = cvs.getContext('2d');
    g.clearRect(0, 0, cvs.width, cvs.height);
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { const p = im.px[y * im.w + x]; if (p) { g.fillStyle = PAL[p]; g.fillRect(x * cell, y * cell, cell, cell); } }
    g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1; g.beginPath();
    for (let i = 0; i <= im.w; i++) { g.moveTo(i * cell + .5, 0); g.lineTo(i * cell + .5, cvs.height); }
    for (let i = 0; i <= im.h; i++) { g.moveTo(0, i * cell + .5); g.lineTo(cvs.width, i * cell + .5); }
    g.stroke();
  }
  function gallery(m) {
    const gl = el('div', { class: 'ieGallery' });
    PACKS.forEach((p) => {
      const own = true;
      gl.appendChild(el('h6', null, esc(p.name) + (own ? '' : '　🔒 到商店購買')));
      p.items.forEach((k) => {
        const it = GALLERY[k], b = el('button', { class: own ? '' : 'lock', title: it.name });
        const c = el('canvas', { width: 56, height: 56 });
        const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
        const src = IMG.canvas(it.img), s = Math.min(56 / src.width, 56 / src.height);
        g.drawImage(src, (56 - src.width * s) / 2, (56 - src.height * s) / 2, src.width * s, src.height * s);
        b.append(c, document.createTextNode(own ? it.name : '🔒 ' + it.name));
        b.onclick = () => {
          if (!own) { toast('「' + p.name + '」要先到商店購買喔！'); return; }
          push(); im = IMG.parse(it.img); view = 'editor'; paint(); AU.sfx('click');
        };
        gl.appendChild(b);
      });
    });
    m.appendChild(gl);
  }
  return { open };
})();
