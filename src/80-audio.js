// Synthesized sound (no audio files), chiptune-style like Arcade.
const AU = (() => {
  let ctx = null, master = null;
  const api = { muted: false, unlock, sfx, setMuted, context: () => { if (!ctx) unlock(); return ctx ? { ctx, master } : null; } };
  try { api.muted = STORE.get('arcade-academy.mute') === '1'; } catch (e) { /* */ }
  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = api.muted ? 0 : 0.35; master.connect(ctx.destination);
  }
  function setMuted(m) { api.muted = m; STORE.set('arcade-academy.mute', m ? '1' : '0'); if (master) master.gain.value = m ? 0 : 0.35; }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function tone(type, f0, f1, t, dur, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, dur, vol, hp) {
    const len = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp || 800; s.buffer = b; g.gain.value = vol || 0.2;
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  const seq = (notes, type, step, t, vol) => notes.forEach((n, i) => { if (n) tone(type, mtof(n), 0, t + i * step, step * 1.1, vol); });
  const last = {};
  function sfx(name) {
    if (!ctx) unlock();
    if (!ctx || api.muted) return;
    const now = ctx.currentTime;
    if (last[name] && now - last[name] < 0.04) return; last[name] = now;
    switch (name) {
      case 'click': tone('square', 900, 600, now, 0.05, 0.12); break;
      case 'tick': seq([84, 91], 'square', 0.06, now, 0.15); break;
      case 'coin': tone('square', mtof(88), 0, now, 0.05, 0.12); tone('square', mtof(95), 0, now + 0.05, 0.12, 0.12); break;
      case 'buy': seq([72, 76, 79, 84], 'square', 0.06, now, 0.2); break;
      case 'deny': tone('sawtooth', 180, 120, now, 0.2, 0.18); break;
      case 'pop': noise(now, 0.25, 0.12, 1500); tone('triangle', 500, 80, now, 0.2, 0.15); break;
      case 'fanfare': seq([67, 72, 76, 79, 0, 76, 79, 84], 'square', 0.1, now, 0.22); seq([55, 0, 60, 0, 64, 0, 67, 72], 'triangle', 0.1, now, 0.3); break;
      case 'win': seq([72, 76, 79, 84, 88], 'square', 0.09, now, 0.22); break;
      case 'lose': seq([67, 63, 60, 55], 'square', 0.16, now, 0.22); break;
      case 'hurt': tone('square', 300, 90, now, 0.18, 0.25); noise(now, 0.1, 0.1, 400); break;
      case 'powerUp': seq([60, 64, 67, 72, 76, 79, 84], 'square', 0.045, now, 0.2); break;
      case 'baDing': tone('square', mtof(83), 0, now, 0.09, 0.2); tone('square', mtof(88), 0, now + 0.09, 0.35, 0.2); break;
      case 'jumpUp': tone('square', 220, 880, now, 0.18, 0.22); break;
      case 'pewPew': tone('square', 1400, 220, now, 0.12, 0.18); break;
      case 'magicWand': for (let i = 0; i < 10; i++) tone('sine', mtof(84 + (i % 5) * 3), 0, now + i * 0.035, 0.12, 0.12); break;
      case 'wawawawaa': seq([62, 61, 60, 59], 'sawtooth', 0.22, now, 0.16); break;
      default: break;
    }
  }
  ['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, unlock, { once: true }));
  return api;
})();
