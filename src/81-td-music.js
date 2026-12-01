// Tower-defence soundtrack and sound effects, synthesized live with WebAudio (no audio files).
// Music: a small multi-track arranger — lead, counter-melody/arpeggio, pad, bass and a drum kit (kick, snare,
// hi-hat, clap) through a compressor, a stereo delay and a generated-impulse reverb. Each map has its own key,
// tempo, chord progression and instruments; each phase has its own arrangement:
//   build  — calm, light drums;  battle — full band, driving;  boss — minor key, heavier, faster.
// Notes are scheduled ahead on the audio clock (look-ahead scheduler), so timing stays tight at low frame rates.
// SFX: one voice per tower attack type and enemy event, rate-limited so big waves do not turn into noise.
const TDM = (() => {
  let ctx = null, out = null, musicBus = null, sfxBus = null, rev = null, dly = null;
  let musicOn = true, sfxOn = true;
  try { musicOn = STORE.get('arcade-academy.tdmusic') !== '0'; sfxOn = STORE.get('arcade-academy.tdsfx') !== '0'; } catch (e) { /* */ }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return !!ctx; }
    const a = AU.context && AU.context(); if (!a) return false;
    ctx = a.ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    out = ctx.createGain(); out.gain.value = 1; out.connect(comp); comp.connect(a.master);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.55 : 0; musicBus.connect(out);
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? 0.9 : 0; sfxBus.connect(out);
    // reverb: exponentially decaying stereo noise impulse
    rev = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = 0.22; rev.connect(rg); rg.connect(out);
    // ping-pong-ish delay
    dly = ctx.createDelay(1); const fb = ctx.createGain(), dg = ctx.createGain(), lp = ctx.createBiquadFilter();
    fb.gain.value = 0.32; dg.gain.value = 0.18; lp.type = 'lowpass'; lp.frequency.value = 2400;
    dly.connect(lp); lp.connect(fb); fb.connect(dly); lp.connect(dg); dg.connect(out);
    return true;
  }
  // ---------- instruments ----------
  function env(g, t, a, d, s, r, peak, len) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * s), t + a + d);
    g.gain.setValueAtTime(Math.max(0.0001, peak * s), t + Math.max(a + d, len)); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + d, len) + r);
  }
  function voice(bus, type, f, t, len, o) {
    o = o || {};
    const g = ctx.createGain(), osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(f, t);
    if (o.detune) osc.detune.value = o.detune;
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t + (o.slideT || len));
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = f * 0.012; l.connect(lg); lg.connect(osc.frequency); l.start(t + 0.12); l.stop(t + len + 0.6); }
    let node = osc;
    if (o.lp) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.setValueAtTime(o.lp, t); if (o.lpEnv) f2.frequency.exponentialRampToValueAtTime(o.lpEnv, t + len); f2.Q.value = o.q || 1; osc.connect(f2); node = f2; }
    node.connect(g); env(g, t, o.a || 0.005, o.d || 0.08, o.s === undefined ? 0.6 : o.s, o.r || 0.08, o.vol || 0.2, len);
    let dest = g;
    if (o.pan !== undefined && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); dest = p; }
    dest.connect(bus); if (o.rev) dest.connect(rev); if (o.dly) dest.connect(dly);
    osc.start(t); osc.stop(t + len + (o.r || 0.08) + 0.05);
  }
  let noiseBuf = null;
  function noise(bus, t, len, o) {
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    o = o || {};
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    s.buffer = noiseBuf; f.type = o.type || 'highpass'; f.frequency.setValueAtTime(o.f || 6000, t); if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + len); f.Q.value = o.q || 0.8;
    s.connect(f); f.connect(g); env(g, t, o.a || 0.002, len * 0.3, o.s || 0.3, len * 0.7, o.vol || 0.15, len * 0.3);
    let dest = g;
    if (o.pan !== undefined && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); dest = p; }
    dest.connect(bus); if (o.rev) dest.connect(rev);
    s.start(t, Math.random() * 0.5); s.stop(t + len + 0.05);
  }
  const DR = {
    kick(t, v) { voice(musicBus, 'sine', 150, t, 0.16, { slide: 42, slideT: 0.12, vol: 0.9 * (v || 1), d: 0.1, s: 0.2, r: 0.08 }); voice(musicBus, 'triangle', 600, t, 0.02, { slide: 100, vol: 0.25 * (v || 1) }); },
    snare(t, v) { noise(musicBus, t, 0.18, { f: 1800, vol: 0.32 * (v || 1), rev: true }); voice(musicBus, 'triangle', 220, t, 0.08, { slide: 160, vol: 0.25 * (v || 1) }); },
    clap(t, v) { [0, 0.012, 0.024].forEach((d) => noise(musicBus, t + d, 0.1, { type: 'bandpass', f: 1600, q: 1.2, vol: 0.28 * (v || 1), rev: true })); },
    hat(t, v, open) { noise(musicBus, t, open ? 0.22 : 0.05, { f: 8000, vol: 0.12 * (v || 1), pan: 0.25 }); },
    tom(t, v, f) { voice(musicBus, 'sine', f || 180, t, 0.2, { slide: (f || 180) * 0.55, vol: 0.5 * (v || 1), s: 0.2 }); },
  };
  // ---------- songs (one per map), arranged per phase ----------
  // chords: [root midi, quality]; quality: M major, m minor, 7 dominant, s sus
  const Q = { M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], s: [0, 5, 7], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11] };
  const SONGS = {
    forest: { bpm: 112, key: 60, scale: [0, 2, 4, 5, 7, 9, 11], prog: [[60, 'M'], [65, 'M'], [57, 'm'], [67, 'M'], [60, 'M'], [65, 'M'], [62, 'm'], [67, '7']], lead: 'square', arp: 'triangle', pad: 'sawtooth', bass: 'triangle', motif: [0, 2, 4, 4, 5, 4, 2, 0] },
    space: { bpm: 104, key: 62, scale: [0, 2, 3, 5, 7, 9, 10], prog: [[62, 'm7'], [60, 'M'], [58, 'M7'], [60, 's'], [62, 'm7'], [65, 'M'], [67, 'M'], [69, 'm']], lead: 'sawtooth', arp: 'square', pad: 'sawtooth', bass: 'sawtooth', motif: [0, 4, 2, 6, 4, 2, 1, 0] },
    ocean: { bpm: 120, key: 65, scale: [0, 2, 4, 5, 7, 9, 11], prog: [[65, 'M'], [70, 'M'], [72, '7'], [65, 'M'], [62, 'm'], [70, 'M'], [72, 's'], [72, '7']], lead: 'triangle', arp: 'sine', pad: 'triangle', bass: 'square', motif: [4, 2, 0, 2, 4, 4, 4, 5] },
    volcano: { bpm: 128, key: 67, scale: [0, 2, 4, 5, 7, 9, 10], prog: [[67, 'M'], [65, 'M'], [60, 'M'], [67, 'M'], [67, 'M'], [65, 'M'], [62, '7'], [62, '7']], lead: 'square', arp: 'square', pad: 'triangle', bass: 'triangle', motif: [0, 0, 4, 5, 4, 2, 0, 2] },
  };
  const BOSS = { bpm: 140, key: 57, scale: [0, 2, 3, 5, 7, 8, 11], prog: [[57, 'm'], [53, 'M'], [55, 'M'], [52, '7'], [57, 'm'], [50, 'm'], [52, '7'], [52, '7']], lead: 'sawtooth', arp: 'square', pad: 'sawtooth', bass: 'sawtooth', motif: [0, 2, 3, 4, 3, 2, 1, 0] };
  let cur = null, timer = null, nextT = 0, step = 0;
  // a deterministic little "composer": melody notes follow the motif, lifted onto the current chord
  function melody(song, bar, i) {
    const m = song.motif, deg = m[(i + bar * 3) % m.length] + (bar % 4 === 3 && i >= 6 ? 2 : 0);
    const sc = song.scale, oct = Math.floor(deg / sc.length);
    return song.key + 12 + sc[deg % sc.length] + oct * 12;
  }
  function schedStep(t) {
    const s = cur.song, mood = cur.mood, spb = 60 / s.bpm, st = spb / 4; // 16th notes
    const bar = Math.floor(step / 16), i = step % 16, [root, q] = s.prog[bar % s.prog.length], chord = Q[q].map((x) => root + x);
    const full = mood !== 'build', boss = mood === 'boss', sec = Math.floor(bar / 4) % 2; // sections alternate every 4 bars
    // drums
    if (mood === 'build') { if (i === 0 || i === 10) DR.kick(t, 0.6); if (i === 8) DR.snare(t, 0.45); if (i % 4 === 2) DR.hat(t, 0.6); }
    else {
      if (i % 4 === 0 || (boss && i === 14) || (i === 10 && sec)) DR.kick(t, 1);
      if (i === 4 || i === 12) (boss ? DR.snare : (sec ? DR.clap : DR.snare))(t, 1);
      if (i % 2 === 0) DR.hat(t, i % 4 === 2 ? 1 : 0.6, i === 14 && !boss);
      if (boss && i % 2 === 1) DR.hat(t, 0.4);
      if (bar % 8 === 7 && i >= 12) DR.tom(t, 0.8, 220 - (i - 12) * 30);
    }
    // bass
    const bassPat = boss ? [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1] : full ? [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0] : [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0];
    if (bassPat[i]) { const n = root - 24 + (i % 8 === 6 ? 7 : 0); voice(musicBus, s.bass, mtof(n), t, st * (full ? 0.9 : 1.8), { vol: boss ? 0.3 : 0.32, lp: boss ? 900 : 700, lpEnv: 200, q: 3, d: 0.06, s: 0.5 }); }
    // pad (whole bar, soft)
    if (i === 0) chord.forEach((n, k) => voice(musicBus, s.pad, mtof(n), t, spb * 4 * 0.95, { vol: full ? 0.035 : 0.05, a: 0.25, d: 0.4, s: 0.7, r: 0.4, lp: 1400, detune: k % 2 ? 8 : -8, rev: true, pan: k % 2 ? 0.35 : -0.35 }));
    // arpeggio
    if (full || i % 2 === 0) { const n = chord[(i >> (full ? 0 : 1)) % chord.length] + (i % 8 >= 4 ? 12 : 0); voice(musicBus, s.arp, mtof(n), t, st * 0.8, { vol: 0.055, d: 0.05, s: 0.3, r: 0.05, pan: i % 2 ? 0.45 : -0.45, dly: true, lp: 3000 }); }
    // lead melody (battle/boss: 8th notes on the second half of each 8-bar phrase; build: a gentle call every other bar)
    const leadOn = full ? (sec === 1 || boss) && i % 2 === 0 : bar % 2 === 0 && i % 4 === 0;
    if (leadOn) { const n = melody(s, bar, i >> 1); voice(musicBus, s.lead, mtof(n), t, st * (full ? 1.7 : 3.5), { vol: boss ? 0.075 : 0.07, vib: true, a: 0.01, d: 0.1, s: 0.7, r: 0.12, dly: true, rev: true, lp: 3600 }); }
    // counter melody in battle sections without lead
    if (full && sec === 0 && !boss && (i === 0 || i === 6 || i === 12)) voice(musicBus, 'triangle', mtof(chord[1] + 12), t, st * 2.5, { vol: 0.06, rev: true, vib: true });
  }
  function scheduler() {
    if (!cur || !ctx) return;
    const st = 60 / cur.song.bpm / 4;
    while (nextT < ctx.currentTime + 0.18) { schedStep(nextT); nextT += st; step++; }
  }
  function play(mood, theme) {
    if (!init()) return;
    const song = mood === 'boss' ? BOSS : SONGS[theme] || SONGS.forest;
    if (cur && cur.mood === mood && cur.song === song) return;
    const keep = cur && cur.song === song; // build → battle on the same map: continue in time
    cur = { mood, song, theme };
    if (!keep) { step = 0; nextT = ctx.currentTime + 0.08; } else { step = Math.ceil(step / 16) * 16; }
    if (!timer) timer = setInterval(scheduler, 40);
  }
  function stop() { cur = null; if (timer) { clearInterval(timer); timer = null; } }
  function stinger(kind) {
    if (!init()) return;
    const t = ctx.currentTime + 0.02, L = (notes, type, stp, vol) => notes.forEach((n, i) => n && voice(sfxBus, type, mtof(n), t + i * stp, stp * 1.4, { vol, rev: true, vib: true }));
    if (kind === 'wave') { L([67, 72, 76, 79], 'square', 0.09, 0.12); L([55, 60, 64, 67], 'triangle', 0.09, 0.2); DR.kick(t); noise(sfxBus, t + 0.36, 0.5, { f: 3000, fTo: 9000, vol: 0.1 }); }
    if (kind === 'boss') { L([45, 45, 48, 45, 51, 50], 'sawtooth', 0.14, 0.14); voice(sfxBus, 'sawtooth', 55, t, 1.4, { slide: 40, vol: 0.2, lp: 500 }); }
    if (kind === 'win') { L([72, 76, 79, 84, 0, 79, 84, 88], 'square', 0.1, 0.12); L([60, 64, 67, 72, 0, 67, 72, 76], 'triangle', 0.1, 0.2); }
    if (kind === 'lose') { L([67, 66, 65, 64, 0, 60], 'triangle', 0.18, 0.2); L([55, 54, 53, 52], 'sawtooth', 0.18, 0.06); }
  }
  // ---------- sound effects ----------
  const last = {}, GAP = { arrow: 0.06, boom: 0.09, ice: 0.25, beam: 0.08, ray: 0.18, zap: 0.1, shell: 0.25, die: 0.035, spore: 0.12, snipe: 0.1 };
  let budget = 0, budgetT = 0;
  function sfx(name, pan) {
    if (!sfxOn || !init()) return;
    const t = ctx.currentTime;
    if (last[name] && t - last[name] < (GAP[name] || 0.05)) return;
    if (t - budgetT > 0.1) { budget = 0; budgetT = t; } if (++budget > 6) return; // at most 6 sounds per 100 ms
    last[name] = t;
    const P = { pan: pan === undefined ? 0 : Math.max(-0.8, Math.min(0.8, pan)) };
    const V = (o) => Object.assign({}, P, o);
    switch (name) {
      case 'arrow': noise(sfxBus, t, 0.06, V({ type: 'bandpass', f: 3000, q: 2, vol: 0.16 })); voice(sfxBus, 'triangle', 900, t, 0.05, V({ slide: 500, vol: 0.08 })); break;
      case 'snipe': voice(sfxBus, 'square', 1800, t, 0.08, V({ slide: 300, vol: 0.08 })); noise(sfxBus, t, 0.12, V({ f: 2500, vol: 0.18, rev: true })); break;
      case 'boom': voice(sfxBus, 'sine', 120, t, 0.35, V({ slide: 35, vol: 0.55, s: 0.3 })); noise(sfxBus, t, 0.35, V({ type: 'lowpass', f: 2200, fTo: 200, vol: 0.4, rev: true })); break;
      case 'spore': for (let i = 0; i < 3; i++) voice(sfxBus, 'sine', 300 + i * 120, t + i * 0.04, 0.07, V({ slide: 700 + i * 150, vol: 0.09 })); noise(sfxBus, t, 0.15, V({ type: 'bandpass', f: 900, vol: 0.08 })); break;
      case 'ice': [88, 93, 96].forEach((n, i) => voice(sfxBus, 'sine', mtof(n), t + i * 0.035, 0.25, V({ vol: 0.07, rev: true }))); noise(sfxBus, t, 0.2, V({ f: 7000, vol: 0.06 })); break;
      case 'freeze': noise(sfxBus, t, 0.25, V({ type: 'bandpass', f: 4500, q: 3, vol: 0.18 })); voice(sfxBus, 'sine', 2400, t, 0.3, V({ slide: 1600, vol: 0.06, rev: true })); break;
      case 'beam': voice(sfxBus, 'sawtooth', 1400, t, 0.18, V({ slide: 250, vol: 0.09, lp: 4000, lpEnv: 600 })); voice(sfxBus, 'sine', 2800, t, 0.12, V({ slide: 900, vol: 0.05 })); break;
      case 'ray': voice(sfxBus, 'sawtooth', 600 + Math.random() * 60, t, 0.16, V({ vol: 0.035, lp: 1800 })); break;
      case 'zap': for (let i = 0; i < 4; i++) noise(sfxBus, t + i * 0.025, 0.04, V({ f: 3500, vol: 0.14 })); voice(sfxBus, 'square', 1200, t, 0.12, V({ slide: 200, vol: 0.05 })); break;
      case 'shell': voice(sfxBus, 'sine', 90, t, 0.2, V({ slide: 50, vol: 0.4 })); voice(sfxBus, 'sine', 1800, t + 0.15, 0.6, V({ slide: 500, vol: 0.035 })); break;
      case 'die': voice(sfxBus, 'square', mtof(76 + Math.floor(Math.random() * 5)), t, 0.06, V({ slide: mtof(88), vol: 0.06 })); noise(sfxBus, t, 0.08, V({ f: 2000, vol: 0.06 })); break;
      case 'bigdie': voice(sfxBus, 'sine', 90, t, 0.9, V({ slide: 30, vol: 0.6 })); noise(sfxBus, t, 1.0, { type: 'lowpass', f: 3000, fTo: 120, vol: 0.5, rev: true }); [72, 76, 79, 84].forEach((n, i) => voice(sfxBus, 'square', mtof(n), t + 0.3 + i * 0.07, 0.12, { vol: 0.06 })); break;
      case 'leak': voice(sfxBus, 'square', 220, t, 0.25, { slide: 110, vol: 0.14 }); voice(sfxBus, 'square', 330, t + 0.12, 0.25, { slide: 165, vol: 0.1 }); DR.kick(t, 0.8); break;
      case 'heal': [84, 88, 91].forEach((n, i) => voice(sfxBus, 'sine', mtof(n), t + i * 0.05, 0.2, V({ vol: 0.05, rev: true }))); break;
      case 'shield': voice(sfxBus, 'triangle', 700, t, 0.12, V({ slide: 1200, vol: 0.08 })); break;
      case 'enrage': voice(sfxBus, 'sawtooth', 70, t, 0.8, { slide: 50, vol: 0.25, lp: 600 }); noise(sfxBus, t, 0.6, { type: 'lowpass', f: 800, vol: 0.2 }); break;
      case 'summon': [60, 63, 67, 70].forEach((n, i) => voice(sfxBus, 'sawtooth', mtof(n), t + i * 0.05, 0.15, { vol: 0.05, lp: 2000, rev: true })); break;
      case 'place': DR.tom(t, 0.5, 160); voice(sfxBus, 'triangle', mtof(79), t + 0.06, 0.15, { vol: 0.12, rev: true }); voice(sfxBus, 'triangle', mtof(84), t + 0.12, 0.25, { vol: 0.12, rev: true }); break;
      case 'upgrade': [72, 76, 79, 84, 88].forEach((n, i) => voice(sfxBus, 'square', mtof(n), t + i * 0.05, 0.12, { vol: 0.07, rev: true })); noise(sfxBus, t + 0.25, 0.4, { f: 6000, fTo: 12000, vol: 0.06 }); break;
      case 'sell': [88, 84, 88, 91].forEach((n, i) => voice(sfxBus, 'square', mtof(n), t + i * 0.06, 0.08, { vol: 0.06 })); break;
      default: break;
    }
  }
  // map simulation events to sounds (pan follows the event's x on the board)
  function events(S, byId) {
    for (const ev of S.events) {
      const pan = ev.x !== undefined ? (ev.x - 10) / 10 : 0, tw = ev.id !== undefined ? byId[ev.id] : null;
      if (ev.t === 'die') sfx(ev.boss ? 'bigdie' : 'die', pan);
      else if (ev.t === 'boom') sfx(ev.spore ? 'spore' : ev.big ? 'boom' : 'boom', pan);
      else if (ev.t === 'arrow' || ev.t === 'snipe' || ev.t === 'beam' || ev.t === 'ray' || ev.t === 'zap' || ev.t === 'shell' || ev.t === 'ice') sfx(ev.t, tw ? (tw.x - 10) / 10 : pan);
      else if (ev.t === 'freeze' || ev.t === 'heal' || ev.t === 'shield' || ev.t === 'enrage' || ev.t === 'summon' || ev.t === 'leak') sfx(ev.t, pan);
    }
  }
  function setMusic(on) { musicOn = on; STORE.set('arcade-academy.tdmusic', on ? '1' : '0'); if (musicBus) musicBus.gain.value = on ? 0.55 : 0; }
  function setSfx(on) { sfxOn = on; STORE.set('arcade-academy.tdsfx', on ? '1' : '0'); if (sfxBus) sfxBus.gain.value = on ? 0.9 : 0; }
  return { play, stop, stinger, sfx, events, setMusic, setSfx, get musicOn() { return musicOn; }, get sfxOn() { return sfxOn; }, get playing() { return !!cur; } };
})();
