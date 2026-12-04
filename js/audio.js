// Synthesised audio: no samples, everything generated with the Web Audio API.

const KITS = {
  chime: { type: 'sine', partials: [[1, 1], [2.01, 0.22]], decay: 0.85, attack: 0.004, lp: 9000 },
  marimba: { type: 'triangle', partials: [[1, 1], [3.9, 0.16]], decay: 0.34, attack: 0.003, lp: 7000 },
  glass: { type: 'sine', partials: [[1, 0.9], [2.72, 0.3], [5.41, 0.1]], decay: 1.55, attack: 0.006, lp: 12000 },
  retro: { type: 'square', partials: [[1, 0.75]], decay: 0.13, attack: 0.002, lp: 4200 },
  pluck: { type: 'sawtooth', partials: [[1, 0.8]], decay: 0.28, attack: 0.002, lp: 2400 },
  deep: { type: 'sine', partials: [[0.5, 0.9], [1, 0.35]], decay: 1.25, attack: 0.01, lp: 2200 },
};

const ROOT = {
  C: 261.63, 'C#': 277.18, D: 293.66, 'D#': 311.13, E: 329.63, F: 349.23,
  'F#': 369.99, G: 392.0, 'G#': 415.3, A: 440.0, 'A#': 466.16, B: 493.88,
};

export const SCALES = {
  pentatonicMinor: [0, 3, 5, 7, 10],
  pentatonicMajor: [0, 2, 4, 7, 9],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  blues: [0, 3, 5, 6, 7, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class AudioEngine {
  constructor(S) {
    this.S = S;
    this.ctx = null;
    this.ready = false;
    this.live = 0;
    this.lastBounce = 0;
    this.ambient = null;
  }

  unlock() {
    if (!this.S.sound) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 22;
    comp.ratio.value = 5;
    comp.attack.value = 0.003;
    comp.release.value = 0.25;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(2.6, 2.6);
    this.revSend = ctx.createGain();
    this.revSend.connect(this.reverb);
    this.wet = ctx.createGain();
    this.reverb.connect(this.wet);
    this.wet.connect(this.master);

    this.ambientBus = ctx.createGain();
    this.ambientBus.gain.value = 0;
    this.ambientBus.connect(this.master);

    this.ready = true;
    this.apply(true);
    if (this.S.ambient) this.startAmbient();
  }

  makeImpulse(duration, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const data = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (0.6 + 0.4 * Math.sin(i * 0.01));
      }
    }
    return buf;
  }

  apply(instant) {
    const S = this.S;
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    const set = (node, value) => {
      if (!node) return;
      if (instant) node.gain.value = value;
      else node.gain.setTargetAtTime(value, now, 0.06);
    };
    set(this.master, S.sound ? S.master : 0);
    set(this.sfx, S.sfxVolume);
    set(this.wet, S.reverb);
    set(this.ambientBus, S.sound && S.ambient ? S.ambientVolume : 0);
  }

  noteFreq(level, offset = 0) {
    const S = this.S;
    const scale = SCALES[S.scale] || SCALES.pentatonicMinor;
    const span = scale.length * 2;
    let deg = (((Math.round(level) + offset) % span) + span) % span;
    const semi = scale[deg % scale.length] + 12 * Math.floor(deg / scale.length);
    const root = ROOT[S.root] || 440;
    return root * Math.pow(2, semi / 12) * (S.kit === 'deep' ? 0.5 : 1);
  }

  tone(freq, opts = {}) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const S = this.S;
    const kit = KITS[opts.kit || S.kit] || KITS.chime;
    const now = ctx.currentTime + (opts.delay || 0);
    const attack = opts.attack || kit.attack;
    const decay = opts.decay || kit.decay;
    const vol = clamp(opts.vol ?? 0.1, 0, 0.5);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vol, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = opts.lp || kit.lp || 8000;
    filter.Q.value = 0.6;

    const nodes = [];
    for (const [mult, amp] of kit.partials) {
      const partial = freq * mult;
      // Silent partials above hearing still warn; skip them at the source.
      if (partial > 20000) continue;
      const osc = ctx.createOscillator();
      osc.type = opts.type || kit.type;
      osc.frequency.value = partial;
      osc.detune.value = (opts.detune || 0) + (Math.random() * 6 - 3);
      const g = ctx.createGain();
      g.gain.value = amp;
      osc.connect(g);
      g.connect(filter);
      nodes.push(osc);
      osc.start(now);
      osc.stop(now + decay + 0.12);
    }
    filter.connect(env);

    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = clamp(opts.pan || 0, -1, 1);
      env.connect(pan);
      pan.connect(this.sfx);
      if (opts.rev !== false) pan.connect(this.revSend);
    } else {
      env.connect(this.sfx);
      if (opts.rev !== false) env.connect(this.revSend);
    }
    this.live += 1;
    const last = nodes[nodes.length - 1];
    if (last) last.onended = () => { this.live = Math.max(0, this.live - 1); };
  }

  bounce(impact, level, angle) {
    if (!this.ready || !this.S.sound) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBounce < 0.018 || this.live > 26) return;
    this.lastBounce = now;
    const amp = clamp(impact / 900, 0.08, 1);
    const freq = this.noteFreq(level || 0);
    this.tone(freq, {
      vol: 0.05 + amp * 0.085,
      pan: Math.cos(angle || 0) * 0.5,
    });
  }

  escape(level) {
    if (!this.ready || !this.S.sound) return;
    const vol = 0.07 * clamp(this.S.escapeVolume, 0, 1);
    const f = this.noteFreq(level, 0);
    this.tone(f * 2, { vol, delay: 0.0, decay: 0.55, rev: true, pan: 0.15 });
    this.tone(f * 3, { vol: vol * 0.6, delay: 0.055, decay: 0.7, rev: true, pan: -0.2 });
    this.sweep(0.18, 0.035 * clamp(this.S.escapeVolume, 0, 1));
  }

  sweep(dur, vol) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(500, now);
    bp.frequency.exponentialRampToValueAtTime(3200, now + dur);
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfx);
    g.connect(this.revSend);
    src.start(now);
  }

  milestone(level) {
    if (!this.ready || !this.S.sound) return;
    const vol = 0.055 * clamp(this.S.escapeVolume, 0, 1);
    const f = this.noteFreq(level, 0);
    [0, 4, 7].forEach((semi, i) => {
      this.tone(f * Math.pow(2, semi / 12), { vol, delay: i * 0.07, decay: 1.1, rev: true });
    });
  }

  win() {
    if (!this.ready || !this.S.sound) return;
    const f = this.noteFreq(0);
    [0, 4, 7, 12, 16, 19].forEach((semi, i) => {
      this.tone(f * Math.pow(2, semi / 12) * 2, { vol: 0.07, delay: i * 0.09, decay: 1.8, rev: true });
    });
    this.sweep(0.6, 0.05);
  }

  click() {
    if (!this.ready || !this.S.sound || !this.S.uiSounds) return;
    this.tone(1500, { vol: 0.022, decay: 0.05, kit: 'retro' });
  }

  preview() {
    if (!this.ready) return;
    this.tone(this.noteFreq(0), { vol: 0.1, decay: 0.8 });
  }

  startAmbient() {
    if (!this.ready || this.ambient) return;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(this.ambientBus);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 2.5;
    filter.connect(bus);
    const oscs = [];
    const root = (ROOT[this.S.root] || 440) / 4;
    [1, 1.005, 1.5, 2.003].forEach((mult, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 ? 'triangle' : 'sawtooth';
      o.frequency.value = root * mult;
      o.detune.value = (i - 1.5) * 4;
      const g = ctx.createGain();
      g.gain.value = i < 2 ? 0.06 : 0.025;
      o.connect(g);
      g.connect(filter);
      o.start();
      oscs.push(o);
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    this.ambient = { bus, filter, oscs, lfo };
    bus.gain.value = 1;
  }

  stopAmbient() {
    if (!this.ambient) return;
    const { oscs, lfo, bus } = this.ambient;
    const now = this.ctx.currentTime;
    bus.gain.setTargetAtTime(0, now, 0.3);
    const old = this.ambient;
    this.ambient = null;
    setTimeout(() => {
      try {
        old.oscs.forEach((o) => o.stop());
        old.lfo.stop();
        old.bus.disconnect();
      } catch (err) {
        /* already stopped */
      }
    }, 1200);
  }
}
