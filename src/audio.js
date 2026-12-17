// WebAudio 即時合成音效與背景音樂，不需要任何音檔。
export class Sfx {
  constructor() {
    this.ctx = null; this.master = null; this.muted = localStorage.getItem('moh-muted') === '1';
    this.musicOn = localStorage.getItem('moh-music') !== '0';
    this.last = {};
  }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.55;
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = this.musicOn ? 0.22 : 0; this.musicGain.connect(this.master);
    this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.startMusic();
  }
  setMuted(m) { this.muted = m; localStorage.setItem('moh-muted', m ? '1' : '0'); if (this.master) this.master.gain.value = m ? 0 : 0.55; }
  setMusic(on) { this.musicOn = on; localStorage.setItem('moh-music', on ? '1' : '0'); if (this.musicGain) this.musicGain.gain.value = on ? 0.22 : 0; }

  env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  tone(type, f0, f1, dur, vol, when = 0, dest) {
    const c = this.ctx, t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, 0.005, vol, dur); o.connect(g); g.connect(dest || this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, vol, fType, f0, f1, when = 0, q = 1) {
    const c = this.ctx, t = c.currentTime + when, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = fType; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, 0.004, vol, dur); s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
  }
  pluck(freq, when, vol = 0.18, dest) {
    // 古箏風格的撥弦聲
    const c = this.ctx, t = c.currentTime + when;
    for (const [mul, v] of [[1, 1], [2, 0.35], [3, 0.12]]) {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = freq * mul; f.type = 'lowpass'; f.frequency.setValueAtTime(freq * 6, t); f.frequency.exponentialRampToValueAtTime(freq * 1.5, t + 1.2);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      o.connect(f); f.connect(g); g.connect(dest || this.master); o.start(t); o.stop(t + 1.7);
    }
  }

  // vol 依和玩家的距離衰減（far 0~1）
  play(name, near = 1, el) {
    if (!this.ctx || this.muted || near <= 0.02) return;
    const now = this.ctx.currentTime;
    const gap = { hit: 0.05, swing: 0.06, arrow: 0.06, tower: 0.12 }[name] || 0.02;
    if (this.last[name] && now - this.last[name] < gap) return;
    this.last[name] = now;
    const v = Math.min(1, near);
    switch (name) {
      case 'swing': this.noise(0.12, 0.25 * v, 'bandpass', 2500, 700, 0, 2); break;
      case 'hit': this.noise(0.08, 0.3 * v, 'lowpass', 1800, 300); this.tone('square', 140, 60, 0.07, 0.08 * v); break;
      case 'arrow': this.noise(0.1, 0.18 * v, 'highpass', 3000, 6000, 0, 1); this.tone('triangle', 900, 300, 0.06, 0.05 * v); break;
      case 'tower': this.tone('sawtooth', 300, 90, 0.18, 0.08 * v); this.noise(0.15, 0.15 * v, 'bandpass', 1200, 400); break;
      case 'cast': this.castSound(el, v); break;
      case 'death': this.tone('sine', 220, 70, 0.5, 0.25 * v); this.noise(0.3, 0.15 * v, 'lowpass', 900, 100); break;
      case 'creepDeath': this.tone('sine', 300, 120, 0.15, 0.06 * v); break;
      case 'level': [523, 659, 784, 1046].forEach((f, i) => this.pluck(f, i * 0.07, 0.16)); break;
      case 'gold': this.tone('square', 1400, 1900, 0.07, 0.05); this.tone('square', 2000, 2400, 0.08, 0.04, 0.06); break;
      case 'buy': [784, 988, 1175].forEach((f, i) => this.pluck(f, i * 0.05, 0.12)); break;
      case 'towerDown': this.tone('sine', 90, 35, 1.2, 0.4); this.noise(1.0, 0.35, 'lowpass', 600, 60); break;
      case 'kill': this.pluck(392, 0, 0.2); this.pluck(587, 0.08, 0.2); this.tone('sawtooth', 196, 98, 0.4, 0.06); break;
      case 'deny': this.tone('square', 220, 180, 0.1, 0.06); break;
      case 'win': [392, 523, 659, 784, 1046].forEach((f, i) => this.pluck(f, i * 0.16, 0.25)); break;
      case 'lose': [440, 392, 330, 262].forEach((f, i) => this.pluck(f, i * 0.25, 0.22)); break;
      case 'click': this.tone('triangle', 900, 700, 0.04, 0.05); break;
    }
  }

  castSound(el, v) {
    switch (el) {
      case 'fire': this.noise(0.45, 0.35 * v, 'lowpass', 400, 2500, 0, 0.8); this.tone('sawtooth', 110, 60, 0.4, 0.06 * v); break;
      case 'thunder': this.noise(0.35, 0.45 * v, 'highpass', 600, 4000, 0, 0.7); this.tone('square', 80, 40, 0.3, 0.12 * v); break;
      case 'water': this.noise(0.4, 0.25 * v, 'bandpass', 600, 1600, 0, 3); this.tone('sine', 600, 300, 0.3, 0.08 * v); break;
      case 'wind': this.noise(0.5, 0.3 * v, 'bandpass', 800, 3000, 0, 2.5); break;
      case 'shadow': this.tone('sawtooth', 160, 55, 0.5, 0.1 * v); this.noise(0.4, 0.15 * v, 'lowpass', 500, 120); break;
      case 'jade': this.pluck(880, 0, 0.12 * v); this.pluck(1318, 0.05, 0.1 * v); break;
      case 'gold': this.tone('triangle', 660, 990, 0.25, 0.1 * v); this.pluck(1320, 0.03, 0.1 * v); break;
      case 'blood': this.noise(0.25, 0.35 * v, 'lowpass', 1500, 200); this.tone('square', 120, 50, 0.25, 0.1 * v); break;
      case 'earth': default: this.tone('sine', 120, 40, 0.4, 0.3 * v); this.noise(0.3, 0.25 * v, 'lowpass', 700, 80); break;
    }
  }

  // 五聲音階的背景音樂：慢速撥弦＋低音持續
  startMusic() {
    const c = this.ctx;
    const drone = c.createOscillator(), dg = c.createGain(), lf = c.createBiquadFilter();
    drone.type = 'sawtooth'; drone.frequency.value = 73.4; lf.type = 'lowpass'; lf.frequency.value = 220; dg.gain.value = 0.18;
    drone.connect(lf); lf.connect(dg); dg.connect(this.musicGain); drone.start();
    const scale = [293.7, 329.6, 370, 440, 493.9, 587.3, 659.3, 740];
    let step = 0;
    const tick = () => {
      if (!this.ctx) return;
      const phrase = [0, 2, 3, 5, 4, 3, 2, 1, 0, 3, 4, 6, 5, 3, 2, 0];
      const n = phrase[step % phrase.length] + (Math.random() < 0.2 ? 1 : 0);
      if (Math.random() < 0.8) this.pluck(scale[Math.min(n, scale.length - 1)], 0, 0.14, this.musicGain);
      if (step % 8 === 0) this.pluck(scale[0] / 2, 0, 0.2, this.musicGain);
      if (step % 16 === 12 && this.musicOn && !this.muted) { this.noise(0.25, 0.08, 'lowpass', 200, 60); }
      step++;
      this.musicTimer = setTimeout(tick, 520);
    };
    tick();
  }
}
