// Small helpers shared by every module (like Cinderwatch's 00-util.js).
const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const rint = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('en-US');
function el(tag, attrs, html) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) { if (k === 'class') e.className = attrs[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); }
  if (html !== undefined) e.innerHTML = html;
  return e;
}

// URL flags, e.g. index.html#level=5&coins=999&debug=1
const FLAGS = (() => {
  const o = {};
  (location.hash || '').replace(/^#/, '').split('&').forEach((kv) => { if (!kv) return; const [k, v] = kv.split('='); o[k] = v === undefined ? '1' : decodeURIComponent(v); });
  return o;
})();

// Browser storage can be missing or throw (private mode, sandboxed frames): fall back to memory.
const STORE = (() => {
  const mem = {};
  return {
    get(k) { try { const v = localStorage.getItem(k); return v == null ? mem[k] : v; } catch (e) { return mem[k]; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem(k, v); } catch (e) { /* memory only */ } },
    del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { /* */ } },
  };
})();

// Tiny event bus between modules.
const BUS = (() => {
  const m = {};
  return {
    on(n, f) { (m[n] = m[n] || []).push(f); },
    emit(n, a, b) { (m[n] || []).forEach((f) => f(a, b)); },
  };
})();

function toast(msg, ms) {
  const t = $('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms || 2200);
}

// Colours for print and UI: each class gets its own colour (stable, from the class code), and account cards
// mark every ten seats with a colour so a stack of cut cards is easy to hand out.
// class colours are deep tones and seat-group colours are bright ones, so the two never look alike on a card
const CLASS_COLORS = ['#3b2a8c', '#0b6e6e', '#8a1c5a', '#6b4423', '#2c3e50', '#566300', '#00539c', '#7a2e0e', '#4a148c', '#1b5e20', '#455a64', '#880e4f'];
function classColor(cid) { let h = 0; String(cid || '').split('').forEach((c) => { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return CLASS_COLORS[h % CLASS_COLORS.length]; }
const SEAT_GROUPS = [['#e03131', '1–10'], ['#f08c00', '11–20'], ['#2f9e44', '21–30'], ['#1971c2', '31–40'], ['#9c36b5', '41–50']];
function seatGroup(seat) { const n = Math.max(1, +seat || 1); const i = Math.min(SEAT_GROUPS.length - 1, Math.floor((n - 1) / 10)); return { color: SEAT_GROUPS[i][0], label: SEAT_GROUPS[i][1] + ' 號', i }; }
function shadeHex(hex, k) { const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join(''); }
