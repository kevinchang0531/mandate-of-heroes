// WebAudio 即時合成音效與背景音樂，不需要任何音檔。
// 訊號流：每個聲音 → 立體聲像 → 乾聲匯流排 ＋ 殘響（程式產生的空間脈衝）→ 壓縮 → 限幅 → 喇叭
// 配樂：古箏、笛子、琵琶輪指、戰鼓、低音持續，依戰況強弱自動加減樂器。
const PENTA = [146.83, 164.81, 185.0, 220.0, 246.94]; // D 宮五聲音階（D E F# A B）
// 個別聲音的音量補正（窄頻噪音能量低，需要放大）
const GAIN = { swing: 3, hit: 3, arrow: 2.5, tower: 2.2, creepDeath: 2.5, hurt: 3, click: 2, slashHit: 2, blink: 1.6, gold: 1.5, deny: 1.5 };
const EL_CAST = { water: 3, wind: 2.8, gold: 2, earth: 1.8, fire: 1.3 };
const EL_HIT = { water: 2.4, wind: 2.8, gold: 1.4, earth: 1.3, fire: 1.2 };
const note = (deg) => PENTA[((deg % 5) + 5) % 5] * 2 ** Math.floor(deg / 5);

export class Sfx {
  constructor() {
    this.ctx = null; this.master = null; this.muted = localStorage.getItem('moh-muted') === '1';
    this.musicOn = localStorage.getItem('moh-music') !== '0';
    this.last = {};
    this.voices = 0;
    this.intensity = 0.3; this.intensityTarget = 0.3;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.init(new AC());
  }

  // ctx 可傳 OfflineAudioContext 做離線測試（music=false 不啟動配樂）
  init(ctx, { music = true } = {}) {
    const c = this.ctx = ctx;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.7;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.08;
    this.master.connect(comp); comp.connect(limit); limit.connect(c.destination);
    // 殘響：短的戰場空間與長的配樂空間
    this.reverb = c.createConvolver(); this.reverb.buffer = this.impulse(1.8, 3.2);
    this.reverbIn = c.createGain(); this.reverbIn.gain.value = 0.9; this.reverbIn.connect(this.reverb); this.reverb.connect(this.master);
    this.hall = c.createConvolver(); this.hall.buffer = this.impulse(3.2, 2.4);
    this.hallIn = c.createGain(); this.hallIn.gain.value = 0.8; this.hallIn.connect(this.hall);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = 1; this.sfxBus.connect(this.master);
    this.musicGain = c.createGain(); this.musicGain.gain.value = this.musicOn ? 0.3 : 0; this.musicGain.connect(this.master);
    this.duck = c.createGain(); this.duck.gain.value = 1; this.duck.connect(this.musicGain);
    this.hall.connect(this.duck);
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (music) this.startMusic();
  }

  impulse(sec, decay) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** decay * (i < 200 ? i / 200 : 1); }
    return b;
  }
  setMuted(m) { this.muted = m; localStorage.setItem('moh-muted', m ? '1' : '0'); if (this.master) this.master.gain.value = m ? 0 : 0.7; }
  setMusic(on) { this.musicOn = on; localStorage.setItem('moh-music', on ? '1' : '0'); if (this.musicGain) this.musicGain.gain.value = on ? 0.3 : 0; }
  setIntensity(x) { this.intensityTarget = Math.max(0, Math.min(1, x)); }

  // ── 聲道：聲像＋乾溼比 ──────────────────────────
  out(pan = 0, wet = 0.25, vol = 1) {
    const c = this.ctx, g = c.createGain(); g.gain.value = vol;
    const p = c.createStereoPanner ? c.createStereoPanner() : null;
    if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    if (wet > 0) { const s = c.createGain(); s.gain.value = wet; (p || g).connect(s); s.connect(this.reverbIn); }
    return g;
  }
  track(src, stopAt) { this.voices++; src.onended = () => { this.voices--; }; src.stop(stopAt); }

  // ── 基本音源 ─────────────────────────────────────
  env(g, t, a, peak, dec, hold = 0) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); if (hold) g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + dec); }
  tone(type, f0, f1, dur, vol, when = 0, dest, atk = 0.005, detune = 0) {
    const c = this.ctx, t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.detune.value = detune; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, atk, vol, dur); o.connect(g); g.connect(dest || this.sfxBus); o.start(t); this.track(o, t + atk + dur + 0.05);
  }
  noise(dur, vol, fType, f0, f1, when = 0, q = 1, dest, atk = 0.004) {
    const c = this.ctx, t = c.currentTime + when, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    f.type = fType; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + atk + dur);
    this.env(g, t, atk, vol, dur); s.connect(f); f.connect(g); g.connect(dest || this.sfxBus); s.start(t, Math.random()); this.track(s, t + atk + dur + 0.05);
  }
  // 金屬／鐘／鑼：不和諧泛音
  partials(base, ratios, vol, dur, when = 0, dest, atk = 0.003) {
    ratios.forEach(([r, a], i) => this.tone('sine', base * r, null, dur * (1 - i * 0.08), vol * a, when, dest, atk, (Math.random() - 0.5) * 8));
  }
  pluck(freq, when = 0, vol = 0.18, dest, bright = 6, len = 1.6) {
    const c = this.ctx, t = c.currentTime + when;
    for (const [mul, v] of [[1, 1], [2, 0.4], [3, 0.16], [4.02, 0.06]]) {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = freq * mul; f.type = 'lowpass'; f.frequency.setValueAtTime(freq * bright, t); f.frequency.exponentialRampToValueAtTime(freq * 1.5, t + len * 0.7);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(f); f.connect(g); g.connect(dest || this.sfxBus); o.start(t); this.track(o, t + len + 0.05);
    }
  }
  // 太鼓：音高下滑的正弦＋鼓皮噪音
  drum(when, vol, dest, pitch = 1) {
    this.tone('sine', 150 * pitch, 42 * pitch, 0.55, vol, when, dest, 0.002);
    this.tone('triangle', 90 * pitch, 50 * pitch, 0.2, vol * 0.5, when, dest, 0.002);
    this.noise(0.08, vol * 0.35, 'lowpass', 1200, 300, when, 1, dest, 0.001);
  }
  gong(when, vol, dest, base = 110) {
    this.partials(base, [[1, 1], [1.48, 0.6], [2.03, 0.5], [2.74, 0.35], [3.51, 0.25], [4.62, 0.15]], vol, 3.2, when, dest, 0.01);
    this.noise(0.6, vol * 0.25, 'bandpass', 900, 400, when, 2, dest, 0.005);
  }
  crackle(dur, vol, when, dest, rate = 30) {
    for (let i = 0; i < dur * rate; i++) this.noise(0.012, vol * (0.4 + Math.random() * 0.6), 'highpass', 2000 + Math.random() * 3000, null, when + Math.random() * dur, 1, dest, 0.001);
  }

  // ── 播放入口 ─────────────────────────────────────
  // near：0~1 依距離衰減；pan：-1 左 ~ 1 右；opt.big／opt.soft／opt.mine
  play(name, near = 1, el, pan = 0, opt = {}) {
    if (!this.ctx || this.muted || near <= 0.02) return;
    const now = this.ctx.currentTime;
    const gap = { hit: 0.05, swing: 0.07, arrow: 0.07, tower: 0.12, clang: 0.06, impact: 0.04, hurt: 0.25, creepDeath: 0.05, zap: 0.06, blink: 0.05 }[name] ?? 0.02;
    if (this.last[name] && now - this.last[name] < gap) return;
    if (this.voices > 90 && !['ult', 'kill', 'towerDown', 'win', 'lose', 'level'].includes(name)) return;
    this.last[name] = now;
    const v = Math.min(1, near);
    const d = this.out(pan, opt.wet ?? 0.25, GAIN[name] || 1);
    switch (name) {
      case 'swing': this.noise(0.14, 0.22 * v, 'bandpass', 3200, 600, 0, 2.5, d, 0.02); break;
      case 'clang': { // 兵器相擊
        const b = 900 + Math.random() * 500;
        this.partials(b, [[1, 1], [2.32, 0.6], [3.87, 0.4], [5.1, 0.25]], 0.05 * v, 0.35, 0.05, d, 0.001);
        this.noise(0.05, 0.25 * v, 'highpass', 3000, null, 0.05, 1, d, 0.001);
        this.tone('square', 160, 70, 0.08, 0.06 * v, 0.05, d);
        break;
      }
      case 'hit': this.noise(0.08, 0.3 * v, 'lowpass', 1800, 300, 0, 1, d); this.tone('sine', 140, 60, 0.09, 0.12 * v, 0, d); break;
      case 'arrow': // 弓弦＋破風
        this.tone('triangle', 420, 180, 0.12, 0.08 * v, 0, d, 0.001); this.tone('sine', 1300, 500, 0.05, 0.04 * v, 0, d, 0.001);
        this.noise(0.18, 0.12 * v, 'bandpass', 5000, 1500, 0.02, 3, d, 0.03); break;
      case 'tower': this.tone('sawtooth', 320, 90, 0.2, 0.07 * v, 0, d); this.noise(0.22, 0.16 * v, 'bandpass', 1400, 300, 0, 2, d); this.tone('sine', 880, 660, 0.15, 0.04 * v, 0, d); break;
      case 'cast': this.castSound(el, v * (EL_CAST[el] || 1), d); break;
      case 'impact': this.impactSound(el, v * (EL_HIT[el] || 1), d, opt); break;
      case 'ult': this.ultSound(el, v, pan, opt.mine); break;
      case 'zap': this.noise(0.12, 0.3 * v, 'highpass', 2500, 6000, 0, 0.8, d, 0.001); this.crackle(0.15, 0.15 * v, 0, d, 60); this.tone('square', 60, 40, 0.1, 0.08 * v, 0, d); break;
      case 'blink': this.tone('sine', 300, 1800, 0.12, 0.08 * v, 0, d); this.tone('sine', 1800, 400, 0.15, 0.06 * v, 0.1, d); this.noise(0.2, 0.08 * v, 'bandpass', 2000, 6000, 0, 4, d); break;
      case 'stun': [1568, 1976, 2349].forEach((f, i) => this.tone('sine', f, f * 0.98, 0.25, 0.04 * v, i * 0.05, d)); break;
      case 'slashHit': this.noise(0.18, 0.3 * v, 'highpass', 1500, 6000, 0, 1, d, 0.002); this.noise(0.12, 0.2 * v, 'lowpass', 900, 200, 0.03, 1, d); break;
      case 'hurt': this.tone('sine', 110, 55, 0.18, 0.18 * v, 0, d, 0.002); this.noise(0.1, 0.15 * v, 'lowpass', 700, 150, 0, 1, d); break;
      case 'death': this.drum(0, 0.4 * v, d, 0.8); this.tone('sawtooth', 220, 70, 0.9, 0.06 * v, 0.05, d, 0.02); this.noise(0.6, 0.15 * v, 'lowpass', 900, 100, 0, 1, d); this.tone('sine', 660, 330, 1.2, 0.05 * v, 0.1, d, 0.05); break;
      case 'creepDeath': this.tone('sine', 300, 120, 0.15, 0.06 * v, 0, d); this.noise(0.08, 0.06 * v, 'lowpass', 1200, 200, 0, 1, d); break;
      case 'level': { const dd = this.out(0, 0.6); [0, 2, 4, 5, 7, 9].forEach((k, i) => this.pluck(note(10 + k), i * 0.06, 0.13, dd, 9, 2)); this.partials(1760, [[1, 1], [2.76, 0.5], [5.4, 0.25]], 0.05, 1.8, 0.35, dd); break; }
      case 'gold': this.tone('square', 1400, 1900, 0.07, 0.04, 0, d); this.tone('square', 2000, 2400, 0.08, 0.03, 0.06, d); this.partials(2600, [[1, 1], [2.4, 0.4]], 0.03, 0.4, 0.1, d); break;
      case 'buy': [8, 10, 12].forEach((k, i) => this.pluck(note(k), i * 0.05, 0.12, d, 8)); this.partials(2200, [[1, 1], [2.7, 0.4]], 0.04, 0.6, 0.15, d); break;
      case 'towerDown': { // 崩塌：重低音＋長隆隆聲＋碎石
        const dd = this.out(pan, 0.5);
        this.drum(0, 0.7, dd, 0.6); this.tone('sine', 70, 28, 2.2, 0.45, 0, dd, 0.01);
        this.noise(2.2, 0.4, 'lowpass', 500, 60, 0, 1, dd, 0.05);
        for (let i = 0; i < 18; i++) this.noise(0.04, 0.12 * Math.random() + 0.05, 'bandpass', 600 + Math.random() * 2000, null, 0.15 + Math.random() * 1.5, 4, dd, 0.001);
        this.gong(0.05, 0.12, dd, 82); break;
      }
      case 'kill': { const dd = this.out(0, 0.5); this.drum(0, 0.45, dd); this.gong(0.02, 0.1, dd, 147); [0, 4, 7].forEach((k) => this.pluck(note(5 + k), 0.06, 0.16, dd, 7, 2)); this.tone('sawtooth', 147, 73, 0.6, 0.05, 0.05, dd, 0.01); break; }
      case 'deny': this.tone('square', 220, 180, 0.1, 0.05, 0, d); this.tone('square', 175, 150, 0.12, 0.04, 0.08, d); break;
      case 'win': { const dd = this.out(0, 0.7); this.gong(0, 0.2, dd, 110); [0, 2, 4, 5, 7, 10].forEach((k, i) => this.pluck(note(5 + k), 0.3 + i * 0.14, 0.24, dd, 8, 2.5)); [0, 0.5, 0.75, 1.0].forEach((t) => this.drum(t, 0.5, dd)); break; }
      case 'lose': { const dd = this.out(0, 0.7); this.gong(0, 0.18, dd, 82); [7, 5, 4, 2, 0].forEach((k, i) => this.pluck(note(k), 0.4 + i * 0.3, 0.2, dd, 4, 2.5)); break; }
      case 'recallStart': { // 回城引導：玉磬一聲＋長長的上升嗡鳴（5 秒）
        const dd = this.out(pan, 0.6); this.recallGain = dd;
        this.partials(1175, [[1, 1], [2.4, 0.45], [3.9, 0.25]], 0.05 * v, 1.6, 0, dd);
        this.tone('sine', 294, 588, 4.8, 0.035 * v, 0, dd, 0.6); this.tone('sine', 440, 880, 4.8, 0.02 * v, 0, dd, 0.8, 6);
        this.noise(4.8, 0.05 * v, 'bandpass', 600, 3000, 0, 6, dd, 1.2);
        [0, 1.2, 2.4, 3.6].forEach((t, i) => this.pluck(note(10 + i * 2), t, 0.06 * v, dd, 9, 1.2));
        break;
      }
      case 'recallCancel': this.stopRecall(); this.tone('sine', 880, 330, 0.25, 0.08 * v, 0, d); this.noise(0.15, 0.08 * v, 'bandpass', 2000, 500, 0, 3, d); break;
      case 'recallDone': { this.stopRecall(); const dd = this.out(pan, 0.7); this.tone('sine', 400, 2400, 0.25, 0.08 * v, 0, dd); this.partials(1568, [[1, 1], [2, 0.5], [2.76, 0.4], [5.4, 0.2]], 0.06 * v, 1.6, 0.2, dd); this.drum(0.2, 0.3 * v, dd, 1.1); break; }
      case 'combine': { const dd = this.out(pan, 0.6); this.drum(0, 0.3 * v, dd, 1.2); this.partials(880, [[1, 1], [2.0, 0.5], [2.76, 0.4], [5.4, 0.2]], 0.06 * v, 1.5, 0.05, dd); [0, 2, 4, 7].forEach((k, i) => this.pluck(note(10 + k), 0.08 + i * 0.07, 0.1 * v, dd, 9, 1.6)); break; }
      case 'roar': { // 夔牛吼：低沉鋸齒波下滑＋雷鳴噪音＋銅鑼
        const dd = this.out(pan, 0.7);
        this.tone('sawtooth', 120, 45, 1.4, 0.12 * v, 0, dd, 0.08, -20); this.tone('sawtooth', 122, 44, 1.4, 0.1 * v, 0, dd, 0.08, 20);
        this.noise(1.6, 0.25 * v, 'lowpass', 900, 80, 0, 1, dd, 0.1); this.crackle(0.5, 0.15 * v, 0.2, dd, 50);
        this.gong(0.1, 0.12 * v, dd, 73); if (opt.big) this.drum(0, 0.5 * v, dd, 0.7);
        break;
      }
      case 'buff': { // 獲得增益：上行琶音＋屬性施放聲
        const dd = this.out(0, 0.6);
        [0, 2, 4, 7, 9].forEach((k, i) => this.pluck(note(7 + k), i * 0.05, 0.12, dd, 8, 1.8));
        this.partials(1175, [[1, 1], [2.76, 0.4], [5.4, 0.2]], 0.05, 1.4, 0.25, dd);
        this.castSound(el, 0.8 * (EL_CAST[el] || 1), d);
        break;
      }
      case 'click': this.tone('triangle', 900, 700, 0.04, 0.05, 0, d); this.pluck(note(12), 0.01, 0.05, d, 10, 0.4); break;
    }
  }

  stopRecall() {
    const g = this.recallGain; if (!g) return; this.recallGain = null;
    const t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.15);
  }

  // 施放：聚氣聲（短）
  castSound(el, v, d) {
    switch (el) {
      case 'fire': this.noise(0.35, 0.3 * v, 'lowpass', 300, 3000, 0, 0.8, d, 0.08); this.crackle(0.3, 0.12 * v, 0.05, d); break;
      case 'thunder': this.noise(0.25, 0.2 * v, 'highpass', 800, 5000, 0, 1, d, 0.1); this.crackle(0.25, 0.15 * v, 0, d, 80); this.tone('sawtooth', 55, 110, 0.25, 0.05 * v, 0, d, 0.08); break;
      case 'water': this.noise(0.35, 0.22 * v, 'bandpass', 500, 1800, 0, 4, d, 0.06); this.tone('sine', 400, 900, 0.2, 0.06 * v, 0, d); break;
      case 'wind': this.noise(0.45, 0.28 * v, 'bandpass', 600, 3500, 0, 5, d, 0.12); break;
      case 'shadow': this.noise(0.4, 0.2 * v, 'bandpass', 300, 900, 0, 6, d, 0.3); this.tone('sawtooth', 110, 55, 0.4, 0.06 * v, 0, d, 0.15, -15); this.tone('sawtooth', 110, 55, 0.4, 0.06 * v, 0, d, 0.15, 15); break;
      case 'jade': [0, 2, 4].forEach((k, i) => this.pluck(note(10 + k), i * 0.04, 0.09 * v, d, 9)); break;
      case 'gold': this.partials(1320, [[1, 1], [2.76, 0.4]], 0.05 * v, 0.6, 0, d); this.tone('triangle', 660, 990, 0.25, 0.06 * v, 0, d); break;
      case 'blood': this.tone('sine', 70, 50, 0.12, 0.25 * v, 0, d); this.tone('sine', 70, 50, 0.12, 0.2 * v, 0.18, d); this.noise(0.2, 0.15 * v, 'highpass', 2000, 5000, 0.05, 1, d); break;
      case 'earth': default: this.tone('sine', 90, 45, 0.3, 0.25 * v, 0, d); this.noise(0.25, 0.18 * v, 'lowpass', 600, 100, 0, 1, d); break;
    }
  }

  // 命中／爆發：依屬性分層
  impactSound(el, v, d, { big = false, soft = false } = {}) {
    const B = big ? 1.4 : 1;
    if (soft) { [0, 2, 4, 7, 9].forEach((k, i) => this.pluck(note(12 + k), i * 0.05, 0.08 * v, d, 9, 1.8)); this.partials(1568, [[1, 1], [2.76, 0.4]], 0.04 * v, 1.2, 0.1, d); return; }
    switch (el) {
      case 'fire': // 轟燃＋劈啪
        this.noise(0.8 * B, 0.4 * v, 'lowpass', 200, 2200, 0, 0.7, d, 0.03); this.tone('sine', 80, 40, 0.5, 0.3 * v * B, 0, d);
        this.crackle(0.9 * B, 0.18 * v, 0.05, d); break;
      case 'thunder': // 霹靂＋悶雷
        this.noise(0.08, 0.6 * v, 'highpass', 1500, null, 0, 0.7, d, 0.001); this.crackle(0.2, 0.3 * v, 0, d, 120);
        this.noise(1.6 * B, 0.35 * v, 'lowpass', 300, 60, 0.05, 1, d, 0.08); this.tone('sine', 55, 30, 1.2, 0.25 * v, 0.05, d, 0.05); break;
      case 'water': // 水花＋氣泡
        this.noise(0.5 * B, 0.35 * v, 'bandpass', 2500, 500, 0, 1.5, d, 0.01); this.tone('sine', 120, 60, 0.3, 0.2 * v, 0, d);
        for (let i = 0; i < 8; i++) { const f = 500 + Math.random() * 900; this.tone('sine', f, f * 1.8, 0.06, 0.04 * v, 0.1 + Math.random() * 0.5, d, 0.002); } break;
      case 'wind': // 呼嘯
        this.noise(0.9 * B, 0.35 * v, 'bandpass', 400, 2600, 0, 6, d, 0.15); this.noise(0.6 * B, 0.2 * v, 'bandpass', 2600, 700, 0.3, 6, d, 0.1); break;
      case 'earth': // 地裂
        this.drum(0, 0.6 * v * B, d, 0.7); this.noise(0.7 * B, 0.35 * v, 'lowpass', 800, 80, 0, 1, d, 0.01);
        for (let i = 0; i < 10; i++) this.noise(0.03, 0.15 * v, 'bandpass', 800 + Math.random() * 1500, null, 0.05 + Math.random() * 0.4, 5, d, 0.001); break;
      case 'gold': // 鐘鳴
        this.partials(880, [[1, 1], [2.0, 0.5], [2.76, 0.45], [5.4, 0.25], [8.93, 0.12]], 0.07 * v, 2.0 * B, 0, d);
        this.tone('sine', 110, 55, 0.4, 0.2 * v, 0, d); break;
      case 'shadow': // 反向吸入＋低吼
        this.noise(0.5, 0.3 * v, 'bandpass', 300, 1500, 0, 3, d, 0.45); this.tone('sawtooth', 70, 35, 0.9 * B, 0.08 * v, 0.4, d, 0.01, -20); this.tone('sawtooth', 70, 35, 0.9 * B, 0.08 * v, 0.4, d, 0.01, 20);
        this.tone('sine', 50, 30, 0.8, 0.3 * v, 0.45, d); break;
      case 'jade': // 玉磬
        this.partials(1175, [[1, 1], [2.4, 0.5], [3.9, 0.3]], 0.06 * v, 1.4, 0, d); [0, 2, 4].forEach((k, i) => this.pluck(note(12 + k), 0.04 + i * 0.05, 0.08 * v, d, 9)); break;
      case 'blood': // 斬裂＋悶擊＋心跳
        this.noise(0.2, 0.4 * v, 'highpass', 1200, 7000, 0, 1, d, 0.002); this.noise(0.25, 0.3 * v, 'lowpass', 900, 150, 0.04, 1, d);
        this.tone('sine', 65, 45, 0.14, 0.3 * v, 0.15, d); this.tone('sine', 65, 45, 0.14, 0.25 * v, 0.33, d); break;
      default: this.drum(0, 0.4 * v, d);
    }
  }

  // 大招：前導上升音＋太鼓＋銅鑼＋屬性爆發；自己放的會壓低配樂
  ultSound(el, v, pan, mine) {
    const d = this.out(pan, 0.55, mine ? 1 : 0.6);
    this.noise(0.5, 0.25 * v, 'bandpass', 300, 5000, 0, 3, d, 0.45);               // 上升
    this.tone('sawtooth', 73, 147, 0.5, 0.05 * v, 0, d, 0.4);
    this.drum(0.45, 0.8 * v, d, 0.9); this.drum(0.6, 0.6 * v, d, 1.1);
    this.gong(0.47, 0.16 * v, d, 98);
    this.tone('sawtooth', 147, 147, 1.6, 0.035 * v, 0.47, d, 0.05, -12); this.tone('sawtooth', 220, 220, 1.6, 0.03 * v, 0.47, d, 0.05, 12); // 和弦長音
    this.tone('sawtooth', 294, 294, 1.6, 0.025 * v, 0.47, d, 0.05, 7);
    setTimeout(() => this.ctx && this.impactSound(el, v, this.out(pan, 0.4), { big: true }), 450);
    if (mine && this.duck) { const t = this.ctx.currentTime; this.duck.gain.cancelScheduledValues(t); this.duck.gain.setValueAtTime(this.duck.gain.value, t); this.duck.gain.linearRampToValueAtTime(0.3, t + 0.1); this.duck.gain.linearRampToValueAtTime(1, t + 2.2); }
  }

  // ── 配樂 ─────────────────────────────────────────
  // 以音訊時鐘預排音符（不受計時器抖動影響），每拍依戰況調整編制
  startMusic() {
    const c = this.ctx, M = this.duck;
    // 低音持續（兩層微走音）＋慢速濾波呼吸
    const dg = c.createGain(); dg.gain.value = 0.12; const lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 260; lf.Q.value = 3;
    for (const det of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 73.42; o.detune.value = det; o.connect(lf); o.start(); }
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 120; lfo.connect(lg); lg.connect(lf.frequency); lfo.start();
    lf.connect(dg); dg.connect(M);
    const hallSend = c.createGain(); hallSend.gain.value = 0.5; hallSend.connect(this.hallIn);
    const mus = c.createGain(); mus.gain.value = 1; mus.connect(M); mus.connect(hallSend);
    this.musBus = mus;

    const BPM = 92, beat = 60 / BPM / 2; // 八分音符
    let step = 0, next = c.currentTime + 0.2, phrase = this.newPhrase(), flute = null;
    const tick = () => {
      if (!this.ctx) return;
      this.intensity += (this.intensityTarget - this.intensity) * 0.08;
      const I = this.intensity;
      while (next < c.currentTime + 0.25) {
        const s = step % 32, when = next - c.currentTime;
        if (s === 0) phrase = this.newPhrase();
        // 古箏主旋律：戰況越激烈越密
        const n = phrase[s];
        if (n !== null && (I > 0.55 || s % 2 === 0)) this.pluck(note(n + 5), when, 0.11 + I * 0.04, mus, 5 + I * 4, 1.8);
        if (s % 8 === 0) this.pluck(note(phrase.root), when, 0.16, mus, 3, 2.5);           // 低音弦
        if (s % 8 === 4 && I > 0.35) this.pluck(note(phrase.root + 4), when, 0.1, mus, 3, 2);
        // 笛子：平靜時吹長音
        if (s % 16 === 0 && I < 0.7 && Math.random() < 0.7) this.flute(note(phrase[(s + 3) % 32] ?? 2) * 2, when, beat * 7, 0.05, mus);
        // 琵琶輪指：激戰時
        if (I > 0.7 && s % 16 === 8) for (let k = 0; k < 8; k++) this.pluck(note(phrase.root + 9), when + k * beat / 4, 0.05, mus, 8, 0.4);
        // 戰鼓
        if (I > 0.25 && s % 8 === 0) this.drum(when, 0.18 + I * 0.15, mus, 0.85);
        if (I > 0.5 && (s % 8 === 3 || s % 8 === 6)) this.drum(when, 0.1 + I * 0.1, mus, 1.2);
        if (I > 0.75 && s % 2 === 1) this.noise(0.05, 0.03, 'highpass', 6000, null, when, 1, mus, 0.001); // 小鈸
        if (s === 0 && step % 128 === 0) this.gong(when, 0.05, mus, 98);
        next += beat; step++;
      }
      void flute;
      this.musicTimer = setTimeout(tick, 100);
    };
    tick();
  }
  newPhrase() {
    // 五聲音階的隨機旋律：多以級進為主，偶爾跳進，句尾回到主音
    const root = [0, 0, 3, 4][Math.floor(Math.random() * 4)];
    const p = []; let cur = root + 2;
    for (let i = 0; i < 32; i++) {
      if (i % 8 === 7) { p.push(null); continue; }
      const r = Math.random(); cur += r < 0.35 ? 1 : r < 0.7 ? -1 : r < 0.85 ? 2 : -2;
      cur = Math.max(-1, Math.min(9, cur));
      p.push(i >= 28 ? root + (i === 30 ? 2 : 0) : (Math.random() < 0.15 ? null : cur));
    }
    p.root = root;
    return p;
  }
  // 笛子：正弦＋氣音＋顫音
  flute(freq, when, dur, vol, dest) {
    const c = this.ctx, t = c.currentTime + when, o = c.createOscillator(), g = c.createGain(), vib = c.createOscillator(), vg = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(freq * 0.97, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.08);
    vib.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(freq * 0.012, t + dur * 0.5); vib.connect(vg); vg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.12); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); vib.start(t); this.track(o, t + dur + 0.05); vib.stop(t + dur + 0.05);
    this.noise(dur * 0.9, vol * 0.25, 'bandpass', freq * 2, null, when, 8, dest, 0.1);
  }
}
