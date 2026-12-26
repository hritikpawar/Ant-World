// Everything you hear is synthesised: wind, birds, soil rumble, feet, jaws, acid, and a slow generative score.
export class Sound {
  constructor() { this.on = false; this.vol = 0.8; this.mus = 0.5; this.under = 0; this.tension = 0; }
  start() {
    if (this.on) return; const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return; try { this.c = new AC(); } catch { return; } const c = this.c; this.on = true;
    this.master = c.createGain(); this.master.gain.value = this.vol; const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; this.master.connect(lim); lim.connect(c.destination);
    const n = c.sampleRate * 3, b = (this.noise = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0); let br = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; br = br * 0.985 + w * 0.015; d[i] = w * 0.5 + br * 4; }
    const ir = c.createBuffer(2, c.sampleRate * 2.6, c.sampleRate); for (let k = 0; k < 2; k++) { const e = ir.getChannelData(k); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / e.length, 2.8); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.5; this.rev.connect(rg); rg.connect(this.master);
    this.out = c.createGain(); this.out.connect(this.master); this.outF = c.createBiquadFilter(); this.outF.type = 'lowpass'; this.outF.frequency.value = 9000; this.outF.connect(this.out);
    const loop = (type, f, q, g, to) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const a = c.createGain(); a.gain.value = g; s.connect(fl); fl.connect(a); a.connect(to); s.start(0, Math.random() * 2); return { fl, a }; };
    this.wind = loop('bandpass', 420, 0.5, 0.055, this.outF); this.leaf = loop('highpass', 3200, 0.4, 0.010, this.outF); this.rumble = loop('lowpass', 95, 0.7, 0, this.master); this.run = loop('bandpass', 1900, 0.8, 0, this.master);
    this.musG = c.createGain(); this.musG.gain.value = this.mus; this.musG.connect(this.master); this.musG.connect(this.rev); this.nextBird = c.currentTime + 2; this.nextCh = c.currentTime + 0.5; this.bar = 0;
  }
  set(v, m) { this.vol = v; this.mus = m; if (this.on) { this.master.gain.setTargetAtTime(v, this.c.currentTime, 0.1); this.musG.gain.setTargetAtTime(m, this.c.currentTime, 0.1); } }
  pause(p) { if (this.on) p ? this.c.suspend() : this.c.resume(); }
  env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(f, d, v, { type = 'sine', a = 0.005, to, dest, slide, t = 0 } = {}) { if (!this.on) return; const c = this.c, s = c.currentTime + t, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, s); if (slide) o.frequency.exponentialRampToValueAtTime(slide, s + d); this.env(g, s, a, d, v); o.connect(g); g.connect(dest || this.master); if (to) g.connect(this.rev); o.start(s); o.stop(s + a + d + 0.05); }
  hiss(f, q, d, v, { type = 'bandpass', slide, a = 0.003, t = 0, rate = 1 } = {}) { if (!this.on) return; const c = this.c, s = c.currentTime + t, n = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise; n.playbackRate.value = rate; fl.type = type; fl.frequency.setValueAtTime(f, s); if (slide) fl.frequency.exponentialRampToValueAtTime(slide, s + d); fl.Q.value = q; this.env(g, s, a, d, v); n.connect(fl); fl.connect(g); g.connect(this.master); n.start(s, Math.random() * 2); n.stop(s + a + d + 0.05); }
  bite(hit) { this.hiss(2600, 1.2, 0.05, 0.5, { slide: 900 }); this.tone(190, 0.07, 0.22, { type: 'square', slide: 70 }); if (hit) { this.hiss(900, 2, 0.12, 0.65, { slide: 260, t: 0.02 }); this.tone(95, 0.16, 0.4, { slide: 42, t: 0.01 }); } }
  far(k) { this.hiss(1800 + Math.random() * 900, 1.6, 0.06, 0.14 * k, { slide: 700 }); }
  spray() { this.hiss(5200, 0.6, 0.55, 0.42, { slide: 2100, a: 0.02 }); }
  hurt() { this.tone(120, 0.22, 0.5, { slide: 48 }); this.hiss(500, 0.8, 0.14, 0.5); }
  pick() { this.hiss(1500, 2, 0.07, 0.35); this.tone(420, 0.10, 0.10, { slide: 640 }); }
  store() { for (const [f, t] of [[523, 0], [784, 0.09]]) this.tone(f, 0.55, 0.10, { type: 'triangle', to: 1, t }); }
  dig() { this.hiss(700 + Math.random() * 500, 1.1, 0.13, 0.42, { slide: 320, rate: 0.7 }); }
  drink() { this.tone(300, 0.16, 0.10, { slide: 700 }); this.tone(420, 0.14, 0.08, { slide: 900, t: 0.12 }); }
  greet() { for (let i = 0; i < 5; i++) this.hiss(3600 + i * 200, 5, 0.025, 0.24, { t: i * 0.055 }); }
  ui() { this.tone(660, 0.08, 0.05, { type: 'triangle' }); }
  chime() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 1.7, 0.085, { type: 'triangle', to: 1, t: i * 0.11 })); }
  rally() { this.tone(220, 0.9, 0.16, { type: 'triangle', slide: 440, a: 0.15, to: 1 }); this.tone(330, 0.9, 0.10, { slide: 660, a: 0.2, to: 1, t: 0.08 }); }
  drums() { for (let i = 0; i < 6; i++) { const t = i * 0.42 + (i % 2) * 0.05; this.tone(74, 0.5, 0.6, { slide: 38, to: 1, t }); this.hiss(180, 0.7, 0.16, 0.4, { t }); } }
  bird() { const k = (Math.random() * 3) | 0, b = 2100 + Math.random() * 1700, v = 0.012 + Math.random() * 0.02, n = 2 + ((Math.random() * 5) | 0); for (let i = 0; i < n; i++) { const t = i * (k === 1 ? 0.10 : 0.17); this.tone(b * (k === 2 ? 1 + i * 0.05 : i % 2 ? 1.18 : 1), k === 1 ? 0.06 : 0.12, v, { slide: b * (k ? 1.4 : 0.8), to: 1, dest: this.outF, t }); } }
  update(dt, s) { // s: {under, speed, tension}
    if (!this.on || this.c.state !== 'running') return; const c = this.c, t = c.currentTime; this.under += (s.under - this.under) * Math.min(1, dt * 2); const u = this.under; this.outF.frequency.setTargetAtTime(9000 * Math.pow(0.03, u), t, 0.2); this.out.gain.setTargetAtTime(1 - 0.75 * u, t, 0.2); this.wind.a.gain.setTargetAtTime(0.045 + 0.03 * Math.sin(t * 0.37) + 0.015 * Math.sin(t * 0.91), t, 0.3); this.rumble.a.gain.setTargetAtTime(0.20 * u, t, 0.3);
    const f = 14 + s.speed * 1.4; this.run.a.gain.setTargetAtTime(s.speed > 0.6 ? (0.010 + 0.0016 * s.speed) * (0.55 + 0.45 * Math.sign(Math.sin(t * f * 6.283))) : 0, t, 0.006); this.run.fl.frequency.setTargetAtTime(1500 + 700 * Math.sin(t * 7.1), t, 0.02);
    if (t > this.nextBird) { this.nextBird = t + 2.5 + Math.random() * 7; if (u < 0.6) this.bird(); }
    if (t > this.nextCh) { const P = s.tension ? [[110, 131, 165], [98, 131, 156], [87, 110, 131], [104, 124, 156]] : [[131, 196, 247, 330], [110, 165, 220, 294], [87, 131, 220, 262], [98, 147, 196, 247]]; const ch = P[this.bar++ % 4], len = s.tension ? 4 : 8.5; this.nextCh = t + len; for (const f0 of ch) for (const de of [0.997, 1.003]) { const o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f0 * de; l.type = 'lowpass'; l.frequency.setValueAtTime(240, t); l.frequency.linearRampToValueAtTime(s.tension ? 900 : 640, t + len * 0.5); l.frequency.linearRampToValueAtTime(240, t + len * 1.2); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.017, t + len * 0.4); g.gain.linearRampToValueAtTime(0, t + len * 1.25); o.connect(l); l.connect(g); g.connect(this.musG); o.start(t); o.stop(t + len * 1.3); }
      const sc = [523, 587, 659, 784, 880, 988]; if (!s.tension) for (let i = 0; i < 5; i++) if (Math.random() < 0.6) this.tone(sc[(Math.random() * 6) | 0], 2.2, 0.035, { type: 'triangle', dest: this.musG, t: 0.6 + i * 1.5 + Math.random() * 0.4 }); if (s.tension) for (let i = 0; i < 8; i++) this.tone(i % 4 ? 66 : 82, 0.3, 0.28, { slide: 40, dest: this.musG, t: i * 0.5 }); }
  }
}
