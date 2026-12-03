// Tiny WebAudio synth: engine hum, sound effects and a procedural music loop.
export class Audio {
  constructor() {
    this.ctx = null;
    this.sfxVol = 0.7;
    this.musicVol = 0.4;
    this.musicOn = false;
    this.engines = new Map();
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxVol;
    this.sfxBus.connect(this.master);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicVol;
    this.musicBus.connect(this.master);
    // noise buffer
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setVolumes(sfx, music) {
    this.sfxVol = sfx; this.musicVol = music;
    if (this.sfxBus) this.sfxBus.gain.value = sfx;
    if (this.musicBus) this.musicBus.gain.value = music;
  }

  tone(freq, dur, { type = 'square', vol = 0.3, slide = 0, delay = 0, attack = 0.005 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  noiseBurst(dur, { vol = 0.3, freq = 1200, q = 1, type = 'bandpass', delay = 0, sweep = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  play(name) {
    switch (name) {
      case 'click': this.tone(880, 0.06, { vol: 0.15, type: 'triangle' }); break;
      case 'hover': this.tone(660, 0.04, { vol: 0.06, type: 'triangle' }); break;
      case 'back': this.tone(440, 0.08, { vol: 0.15, type: 'triangle', slide: 0.7 }); break;
      case 'count': this.tone(440, 0.35, { vol: 0.25, type: 'square' }); break;
      case 'go': this.tone(880, 0.7, { vol: 0.25, type: 'square' }); break;
      case 'boost': this.noiseBurst(0.6, { vol: 0.35, freq: 400, sweep: 6, q: 2 }); this.tone(200, 0.5, { vol: 0.15, type: 'sawtooth', slide: 3 }); break;
      case 'mini': this.tone(500, 0.12, { vol: 0.12, type: 'square', slide: 2 }); break;
      case 'item': this.tone(1200, 0.08, { vol: 0.12 }); this.tone(1600, 0.1, { vol: 0.12, delay: 0.07 }); break;
      case 'roulette': this.tone(1400 + Math.random() * 600, 0.03, { vol: 0.06, type: 'triangle' }); break;
      case 'got': this.tone(784, 0.1, { vol: 0.15, type: 'triangle' }); this.tone(1175, 0.18, { vol: 0.15, type: 'triangle', delay: 0.08 }); break;
      case 'hit': this.noiseBurst(0.5, { vol: 0.5, freq: 800, sweep: 0.2, q: 0.7 }); this.tone(300, 0.4, { vol: 0.2, type: 'sawtooth', slide: 0.3 }); break;
      case 'bump': this.noiseBurst(0.15, { vol: 0.25, freq: 300, q: 1 }); break;
      case 'wall': this.noiseBurst(0.2, { vol: 0.25, freq: 200, q: 0.8, type: 'lowpass' }); break;
      case 'fire': this.noiseBurst(0.4, { vol: 0.3, freq: 2000, sweep: 0.3 }); break;
      case 'drop': this.tone(300, 0.15, { vol: 0.15, type: 'triangle', slide: 0.5 }); break;
      case 'explode': this.noiseBurst(0.9, { vol: 0.6, freq: 600, sweep: 0.1, q: 0.5, type: 'lowpass' }); break;
      case 'shield': this.tone(400, 0.4, { vol: 0.15, type: 'sine', slide: 2.5 }); break;
      case 'lap': [523, 659, 784].forEach((f, i) => this.tone(f, 0.15, { vol: 0.18, delay: i * 0.09 })); break;
      case 'final': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.2, { vol: 0.2, delay: i * 0.1, type: 'sawtooth' })); break;
      case 'finish': [784, 784, 784, 1047, 988, 1047].forEach((f, i) => this.tone(f, 0.22, { vol: 0.2, delay: [0, 0.15, 0.3, 0.45, 0.75, 0.9][i], type: 'square' })); break;
      case 'thunder': this.noiseBurst(2.2, { vol: 0.5, freq: 200, sweep: 0.3, q: 0.3, type: 'lowpass' }); break;
    }
  }

  // ---- engine: one hum per racer that's near the camera ----
  engine(id, speedRatio, volume, boost) {
    if (!this.ctx) return;
    let e = this.engines.get(id);
    if (!e) {
      const o1 = this.ctx.createOscillator(); o1.type = 'sawtooth';
      const o2 = this.ctx.createOscillator(); o2.type = 'square';
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
      const g = this.ctx.createGain(); g.gain.value = 0;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.sfxBus);
      o1.start(); o2.start();
      e = { o1, o2, f, g };
      this.engines.set(id, e);
    }
    const t = this.ctx.currentTime;
    const base = 55 + speedRatio * 110 + (boost ? 25 : 0);
    e.o1.frequency.setTargetAtTime(base, t, 0.05);
    e.o2.frequency.setTargetAtTime(base * 0.5 + 3, t, 0.05);
    e.f.frequency.setTargetAtTime(400 + speedRatio * 1400, t, 0.05);
    e.g.gain.setTargetAtTime(volume * 0.12, t, 0.08);
  }

  stopEngines() {
    for (const e of this.engines.values()) {
      try { e.g.gain.value = 0; e.o1.stop(); e.o2.stop(); } catch { /* already stopped */ }
    }
    this.engines.clear();
  }

  // ---- music: simple 4-bar loop sequencer ----
  startMusic(style = 'menu') {
    if (!this.ctx) return;
    this.stopMusic();
    this.musicOn = true;
    const tempo = style === 'race' ? 150 : 112;
    const step = 60 / tempo / 4;
    const progs = {
      menu: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]],
      race: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]],
    };
    const prog = progs[style] || progs.menu;
    const root = style === 'race' ? 220 : 196;
    const hz = (semi) => root * Math.pow(2, semi / 12);
    let n = 0;
    let next = this.ctx.currentTime + 0.1;
    const schedule = () => {
      if (!this.musicOn) return;
      while (next < this.ctx.currentTime + 0.25) {
        const bar = Math.floor(n / 16) % 4, s = n % 16;
        const chord = prog[bar];
        // bass
        if (s % 4 === 0 || (style === 'race' && s % 4 === 2)) this.mtone(hz(chord[0] - 12), step * 1.8, 'triangle', 0.22, next);
        // arp
        const arp = [0, 1, 2, 1, 2, 0, 1, 2];
        if (s % 2 === 0) this.mtone(hz(chord[arp[(s / 2) % 8]] + 12), step * 1.5, 'square', 0.05, next);
        // hats
        if (style === 'race' && s % 2 === 1) this.mnoise(0.04, 0.05, next);
        if (s === 4 || s === 12) this.mnoise(0.12, style === 'race' ? 0.12 : 0.06, next, 1800);
        if (s === 0 || s === 8) this.mkick(next);
        n++; next += step;
      }
      this.musicTimer = setTimeout(schedule, 60);
    };
    schedule();
  }

  mtone(f, dur, type, vol, t) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + dur + 0.02);
  }
  mnoise(dur, vol, t, freq = 8000) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.musicBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  mkick(t) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 0.25);
  }

  stopMusic() {
    this.musicOn = false;
    clearTimeout(this.musicTimer);
  }
}
