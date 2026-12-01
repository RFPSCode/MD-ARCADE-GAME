// Arcade palette, image format, and the procedural picture gallery (no asset files, like Cinderwatch).
const PAL = ['rgba(0,0,0,0)', '#ffffff', '#ff2121', '#ff93c4', '#ff8135', '#fff609', '#249ca3', '#78dc52', '#003fad', '#87f2ff', '#8e2ec4', '#a4839f', '#5c406c', '#e5cdc4', '#91463d', '#000000'];
const PAL_NAMES = ['透明', '白', '紅', '粉紅', '橘', '黃', '藍綠', '綠', '深藍', '淺藍', '紫', '灰紫', '深紫', '膚色', '棕', '黑'];

// An image value is rows joined by "/", one char per pixel: "." = transparent, 1-9 a-f = palette index.
const IMG = (() => {
  const cache = new Map();
  function parse(v) {
    const rows = String(v || '').split('/').filter((r) => r.length);
    const h = rows.length || 1, w = rows.reduce((m, r) => Math.max(m, r.length), 1);
    const px = new Uint8Array(w * h);
    rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const c = r[x]; px[y * w + x] = c === '.' ? 0 : parseInt(c, 16) || 0; } });
    return { w, h, px };
  }
  function stringify(im) {
    const rows = [];
    for (let y = 0; y < im.h; y++) { let r = ''; for (let x = 0; x < im.w; x++) { const c = im.px[y * im.w + x]; r += c ? c.toString(16) : '.'; } rows.push(r); }
    return rows.join('/');
  }
  function blank(w, h) { return Array.from({ length: h }, () => '.'.repeat(w)).join('/'); }
  function isBlank(v) { return !/[1-9a-f]/.test(String(v || '')); }
  // Canvas at 1:1 for fast scaled blits; cached by value.
  function canvas(v) {
    let c = cache.get(v);
    if (c) return c;
    const im = parse(v);
    c = document.createElement('canvas'); c.width = im.w; c.height = im.h;
    const g = c.getContext('2d'), d = g.createImageData(im.w, im.h);
    for (let i = 0; i < im.px.length; i++) {
      const p = im.px[i]; if (!p) continue;
      const hex = PAL[p]; d.data[i * 4] = parseInt(hex.slice(1, 3), 16); d.data[i * 4 + 1] = parseInt(hex.slice(3, 5), 16); d.data[i * 4 + 2] = parseInt(hex.slice(5, 7), 16); d.data[i * 4 + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    // opaque bounds for fair overlap tests
    let x0 = im.w, y0 = im.h, x1 = -1, y1 = -1;
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.px[y * im.w + x]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    c.box = x1 < 0 ? { x0: 0, y0: 0, x1: im.w - 1, y1: im.h - 1, empty: true } : { x0, y0, x1, y1 };
    if (cache.size > 400) cache.clear();
    cache.set(v, c);
    return c;
  }
  function dataURL(v, size) {
    const src = canvas(v), s = size || 64, c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const k = Math.min(s / src.width, s / src.height), w = src.width * k, h = src.height * k;
    g.drawImage(src, (s - w) / 2, (s - h) / 2, w, h);
    return c.toDataURL();
  }
  // MakeCode-style literal: img`\n . . 5 5\n`
  function literal(v) { return 'img`\n' + String(v).split('/').map((r) => '        ' + r.split('').join(' ')).join('\n') + '\n    `'; }
  function fromLiteral(str) { return String(str).split('\n').map((r) => r.replace(/\s+/g, '')).filter((r) => r.length).join('/'); }
  return { parse, stringify, blank, isBlank, canvas, dataURL, literal, fromLiteral };
})();

// ---- gallery: hand-drawn left halves get mirrored, so every sprite is symmetric and rows are always even ----
function sym(half) { return half.map((r) => r + r.split('').reverse().join('')).join('/'); }
function monster(seed, col) {
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const W = 6, H = 12, g = [];
  for (let y = 0; y < H; y++) { g.push([]); for (let x = 0; x < W; x++) g[y].push(y > 1 && y < 11 && rnd() < (0.35 + x * 0.08) ? 1 : 0); }
  g[5][4] = g[5][5] = 1; g[6][5] = g[7][5] = 1;
  const rows = [];
  for (let y = 0; y < 16; y++) {
    let r = '';
    for (let x = 0; x < 8; x++) {
      const gy = y - 2, gx = x - 2;
      const on = gy >= 0 && gy < H && gx >= 0 && gx < W && g[gy][gx];
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const yy = gy + dy, xx = gx + dx; return yy >= 0 && yy < H && xx >= 0 && xx < W && g[yy][xx]; }) || (gx === W && gy >= 0 && gy < H && g[gy][W - 1]);
      r += on ? (gy === 4 && gx === 3 ? 'f' : gy === 3 && gx === 3 ? '1' : col) : nb ? 'f' : '.';
    }
    rows.push(r);
  }
  return sym(rows);
}
const GALLERY = {
  hero: { name: '小雞', img: sym(['........', '.....fff', '...ff555', '..f55555', '.f555f55', '.f555f55', '.f355555', '.f555444', '.f555544', '..f55555', '..f55555', '...ff555', '.....fff', '....44..', '...444..', '........']) },
  slime: { name: '史萊姆', img: sym(['........', '........', '........', '......ff', '....ff77', '...f7777', '..f77177', '..f77777', '.f777f77', '.f777f77', '.f777777', '.f777777', '.f677777', '..ff6677', '....ffff', '........']) },
  apple: { name: '蘋果', img: sym(['........', '.......e', '.....77e', '...2222.', '..221222', '.2221222', '.2222222', '.2222222', '.2222222', '.2222222', '..222222', '..222222', '...22222', '....222.', '........', '........']) },
  star: { name: '星星', img: sym(['........', '.......5', '......55', '......55', '.....555', '55555555', '.5555555', '..555555', '...55f55', '....5555', '...55555', '...55555', '..555...', '..55....', '........', '........']) },
  bolt: { name: '能量彈', img: sym(['.44', '455', '451', '451', '455', '.44']) },
  rocket: { name: '火箭', img: sym(['.......2', '......22', '......11', '.....111', '.....189', '.....189', '.....111', '.....111', '....2111', '...22111', '...22111', '...2.111', '.....545', '......45', '.......4', '........']) },
  ufo: { name: '幽浮', img: sym(['........', '........', '........', '......99', '.....999', '....9999', '...ccccc', '.ccccccc', 'cc5ccc5c', '.ccccccc', '...ccccc', '....5...', '...5....', '........', '........', '........']) },
  gem: { name: '寶石', img: sym(['........', '........', '....ffff', '...f9999', '..f99199', '.f999999', 'f8888888', '.f899999', '..f89999', '...f8999', '....f899', '.....f89', '......f8', '.......f', '........', '........']) },
  cat: { name: '貓咪', img: sym(['........', '..f.....', '..f4f...', '..f44fff', '..f44444', '.f444444', '.f44f444', '.f44f444', '.f444443', '.f444444', '..f44444', '...fffff', '...f4f..', '...ff...', '........', '........']) },
  ghost: { name: '幽靈', img: sym(['........', '.....fff', '...ff111', '..f11111', '.f111111', '.f11ff11', '.f11ff11', '.f111111', '.f111111', '.f111111', '.f111111', '.f111111', '.f111111', '.f1f11f1', '.ff.ff.f', '........']) },
  donut: { name: '甜甜圈', img: sym(['........', '........', '.....fff', '...ff333', '..f33533', '.f337333', '.f35333f', '.f3333f.', '.f3733f.', '.f33333f', '.fe33333', '..feeeee', '...ffeee', '.....fff', '........', '........']) },
  m1: { name: '怪獸 1', img: monster(3, 'a') }, m2: { name: '怪獸 2', img: monster(11, '2') }, m3: { name: '怪獸 3', img: monster(27, '7') },
  m4: { name: '怪獸 4', img: monster(42, '4') }, m5: { name: '怪獸 5', img: monster(58, '6') }, m6: { name: '怪獸 6', img: monster(77, '3') },
};
// variants used by the later levels (animation frames, shield looks, bosses)
const recolor = (img, map) => img.split('').map((ch) => (ch in map ? map[ch] : ch)).join('');
const scale2 = (img) => img.split('/').flatMap((r) => { const w = r.split('').map((c) => c + c).join(''); return [w, w]; }).join('/');
const shiftDown = (img) => { const r = img.split('/'); return [r[r.length - 1]].concat(r.slice(0, -1)).join('/'); };
Object.assign(GALLERY, {
  hero2: { name: '小雞（走路）', img: sym(['........', '.....fff', '...ff555', '..f55555', '.f555f55', '.f555f55', '.f355555', '.f555444', '.f555544', '..f55555', '..f55555', '...ff555', '.....fff', '...4..4.', '..44..44', '........']) },
  heroShield: { name: '小雞（護盾）', img: recolor(GALLERY.hero.img, { f: '8', '.': '.' }) },
  heroRun: { name: '小雞（衝刺）', img: recolor(GALLERY.hero.img, { 5: '4', 3: '2' }) },
  slime2: { name: '史萊姆（跳）', img: shiftDown(GALLERY.slime.img) },
  ufo2: { name: '幽浮（閃燈）', img: recolor(GALLERY.ufo.img, { 5: '2', 9: '8' }) },
  rocketShield: { name: '火箭（護盾）', img: recolor(GALLERY.rocket.img, { 2: '8', 1: '9' }) },
  rocket2: { name: '火箭（噴火）', img: recolor(GALLERY.rocket.img, { 4: '2', 5: '4' }) },
  m2b: { name: '怪獸 2（張嘴）', img: shiftDown(GALLERY.m2.img) },
  sword: { name: '劍氣', img: sym(['..1', '.11', '119', '199', '.19', '..1']) },
  fireball: { name: '火球', img: sym(['..44', '.455', '4551', '4551', '.455', '..44']) },
  meteor: { name: '隕石', img: sym(['..ee', '.eeb', 'eebe', 'ebee', '.eee', '..ee']) },
  bossSlime: { name: '史萊姆大王', img: scale2(recolor(GALLERY.slime.img, { 7: 'a', 6: 'c' })) },
  bossUfo: { name: '幽浮母艦', img: scale2(recolor(GALLERY.ufo.img, { c: 'b', 9: '2' })) },
  bossM: { name: '怪獸魔王', img: scale2(GALLERY.m2.img) },
});
// Which pictures each pack holds ("basic" is free; the rest are sold in the shop).
const PACKS = [
  { id: 'basic', name: '基本圖庫', items: ['hero', 'slime', 'apple', 'star', 'bolt'] },
  { id: 'pack_space', name: '太空圖庫', items: ['rocket', 'ufo', 'gem'] },
  { id: 'pack_buddy', name: '夥伴圖庫', items: ['cat', 'ghost', 'donut'] },
  { id: 'pack_monster', name: '怪獸圖庫', items: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'] },
  { id: 'pack_anim', name: '動畫與魔王', items: ['hero2', 'heroShield', 'heroRun', 'slime2', 'ufo2', 'rocketShield', 'rocket2', 'm2b', 'sword', 'fireball', 'meteor', 'bossSlime', 'bossUfo', 'bossM'] },
];

// ---- tiles, tilemaps and backgrounds (procedural pixel art) ----
const mk = (w, h, f) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => f(x, y) || '.').join('')).join('/');
const hash2 = (x, y, s) => { let n = (x * 374761393 + y * 668265263 + (s || 0) * 982451653) >>> 0; n = (n ^ (n >>> 13)) * 1274126177 >>> 0; return (n >>> 0) / 4294967296; };
const TILES = {
  sky: { name: '空白', img: mk(16, 16, () => '.'), wall: false },
  floor: { name: '草地', img: mk(16, 16, (x, y) => (hash2(x, y, 1) < 0.08 ? '6' : hash2(x, y, 2) < 0.05 ? '5' : '7')), wall: false },
  sand: { name: '沙地', img: mk(16, 16, (x, y) => (hash2(x, y, 3) < 0.1 ? '4' : 'd')), wall: false },
  wall: { name: '磚牆', img: mk(16, 16, (x, y) => { const r = y % 8, off = Math.floor(y / 8) % 2 ? 4 : 0; return r === 7 || (x + off) % 8 === 7 ? 'f' : r === 0 ? '4' : 'e'; }), wall: true },
  ground: { name: '地面', img: mk(16, 16, (x, y) => (y < 3 ? (y === 0 && x % 3 === 0 ? '6' : '7') : y === 3 ? '6' : hash2(x, y, 4) < 0.12 ? 'b' : 'e')), wall: true },
  coin: { name: '金幣', img: mk(16, 16, (x, y) => { const dx = x - 7.5, dy = y - 7.5, d = dx * dx / 16 + dy * dy / 30; return d < 1 ? (Math.abs(dx) < 1.2 && Math.abs(dy) < 4 ? '1' : d > 0.6 ? '4' : '5') : '.'; }), wall: false },
  flag: { name: '旗子', img: mk(16, 16, (x, y) => (x === 4 && y > 1 ? 'f' : x > 4 && x < 13 && y > 1 && y < 8 - Math.abs(x - 8) * 0 && y < 7 ? (y + x) % 4 < 2 ? '2' : '1' : y === 15 && x > 1 && x < 8 ? 'b' : '.')), wall: false },
  lava: { name: '岩漿', img: mk(16, 16, (x, y) => (y < 3 ? (Math.sin(x * 0.9) * 1.5 + 1.5 > y ? '.' : '4') : hash2(x, y, 5) < 0.15 ? '5' : hash2(x, y, 6) < 0.3 ? '4' : '2')), wall: false },
  start: { name: '起點', img: mk(16, 16, (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? '8' : (x + y) % 6 === 0 ? '9' : '.')), wall: false },
};
// Tilemaps: one character per tile.
const TILEMAP_KEY = { '#': 'wall', '=': 'ground', '.': 'floor', ' ': 'sky', s: 'sand', c: 'coin', f: 'flag', l: 'lava', p: 'start' };
const TILEMAPS = {
  meadow: { name: '草原迷宮', rows: ['########################', '#p.....#.......s.......#', '#.####.#.#####.#####.#.#', '#.#..s.#.....#.....#.#.#', '#.#.####.###.#####.#.#.#', '#.#......#s#.......#...#', '#.######.#.#######.###.#', '#......#.......s.#.....#', '####.#.#.#####.#.#####.#', '#s...#.#.....#.#.....#.#', '#.####.#####....####.#.#', '#.#.........#.#.....#.##', '#.#.#######.#.###.#.#.##', '#...#s......#...#.#...f#', '########################'] },
  arena: { name: '石頭競技場', rows: [
    '####################', '#........s.........#', '#.##...........##..#', '#.#.....s.........s#', '#....###....###....#', '#s.................#',
    '#....#....p.....#..#', '#....#..........#..#', '#..s......###......#', '#.##.....s.....##..#', '#..................#', '####################'] },
  hills: { name: '跳跳山丘', rows: [
    '                                        ', '                                        ', '                  c c c                 ', '          ccc    =====          c c   f ',
    '         =====             ccc  ===   = ', '   c                      =====       = ', ' p      c   c       c             c   = ', '====  ===  ===   ======  lll  =====  == ', '====llll===lll===      ==========lll=== ', '========================================'] },
  castle: { name: '岩漿城堡', rows: [
    '#############################################', '#                                           #', '#                    c c c                  #', '#        ccc        #######        c c    f #',
    '#       #####                    #####   ### #', '#  c                  c c                   #', '# p   ##   c c   ###########   c c  ###     #', '#=====  ===========         =========   =====#', '#=====ll===========lllllllll=========lll=====#', '#############################################'] },
};
const BACKGROUNDS = {
  stars: { name: '星空', img: mk(160, 120, (x, y) => (hash2(x, y, 7) < 0.012 ? '1' : hash2(x, y, 8) < 0.006 ? '9' : 'f')) },
  clouds: { name: '藍天白雲', img: mk(160, 120, (x, y) => { const c = Math.sin(x / 9 + Math.floor(y / 30)) + Math.sin(x / 4.3 + y / 7); return y % 40 < 12 && c > 1.3 ? '1' : '9'; }) },
  ocean: { name: '海洋', img: mk(160, 120, (x, y) => (y < 50 ? '9' : (Math.sin(x / 6 + y / 3) > 0.85 ? '1' : y < 80 ? '6' : '8'))) },
};
