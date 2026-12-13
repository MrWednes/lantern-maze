// audio.js — procedural WebAudio sound effects. No audio files: every sound
// is built from oscillators and filtered noise at play time, so the game
// loads nothing over the network and works fully offline.

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambientNodes = null;
  }

  // AudioContext may only start after a user gesture; call from the first
  // click or keypress, then it is safe to play sounds any time.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.startAmbient();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ambientNodes) {
      this.ambientNodes.gain.gain.value = muted ? 0 : 0.035;
    }
  }

  // A very quiet low drone with a slow swell, so the dark feels alive.
  startAmbient() {
    if (!this.ctx || this.ambientNodes) return;
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.035;
    gain.connect(ctx.destination);
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 55;
    osc.connect(gain);
    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.value = 82.5;
    const gain2 = ctx.createGain();
    gain2.gain.value = 0.4;
    osc2.connect(gain2);
    gain2.connect(gain);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.015;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc.start();
    osc2.start();
    lfo.start();
    this.ambientNodes = { gain };
  }

  // Short pitched blip.
  blip(freq, dur, type, vol, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  // Short burst of filtered noise (footstep / thud).
  noise(dur, cutoff, vol, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
  }

  step() {
    this.noise(0.05, 900, 0.10);
  }

  bump() {
    this.noise(0.12, 220, 0.22);
    this.blip(70, 0.12, "sine", 0.18);
  }

  shard() {
    this.blip(880, 0.22, "sine", 0.16);
    this.blip(1318, 0.30, "sine", 0.14, 0.07);
    this.blip(1760, 0.34, "sine", 0.10, 0.14);
  }

  gateOpen() {
    [523, 659, 784, 1046].forEach((f, i) => this.blip(f, 0.4, "triangle", 0.15, i * 0.09));
  }

  win() {
    [523, 659, 784, 1046, 1318, 1568].forEach((f, i) =>
      this.blip(f, 0.5, "triangle", 0.16, i * 0.11)
    );
    this.blip(262, 0.9, "sine", 0.10, 0);
  }

  levelClear() {
    [659, 784, 988].forEach((f, i) => this.blip(f, 0.35, "triangle", 0.15, i * 0.08));
  }
}
