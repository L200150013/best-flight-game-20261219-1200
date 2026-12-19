// audio.js — every sound is synthesised: the Emberwing's engine and slipstream
// while you fly, a chime for each ring, thumps and fanfares for the endings.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
  }

  // Browsers only let audio start from a gesture; call this on first click/key.
  wake() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.startEngine();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }

  startEngine() {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 58;
    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = 29;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 2.2;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter); sub.connect(filter);
    filter.connect(gain); gain.connect(this.master);
    osc.start(); sub.start();

    // Slipstream: looped filtered noise that grows with airspeed.
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer(2);
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 640;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain);
    windGain.connect(this.master);
    noise.start();

    this.engine = { osc, sub, filter, gain, windFilter, windGain };
  }

  noiseBuffer(seconds) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Called every frame while flying; silent on menus.
  setFlight(throttle, speed, flying) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const rpm = 46 + throttle * 88 + speed * 0.22;
    this.engine.osc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engine.sub.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(320 + throttle * 900, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.15);
    this.engine.windGain.gain.setTargetAtTime(
      flying ? Math.min(0.16, speed / 620) : 0, t, 0.2);
    this.engine.windFilter.frequency.setTargetAtTime(420 + speed * 7, t, 0.2);
  }

  tone(freq, at, dur, type = 'sine', vol = 0.16) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    const start = ctx.currentTime + at;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(start); osc.stop(start + dur + 0.05);
  }

  ringChime() {
    this.tone(880, 0, 0.5, 'sine', 0.18);
    this.tone(1318, 0.09, 0.65, 'sine', 0.16);
    this.tone(1760, 0.18, 0.8, 'triangle', 0.10);
  }

  parcelDrop() {
    this.tone(392, 0, 0.3, 'triangle', 0.16);
    this.tone(587, 0.12, 0.45, 'triangle', 0.16);
    this.tone(784, 0.24, 0.7, 'sine', 0.15);
  }

  warning() { this.tone(220, 0, 0.22, 'square', 0.05); }

  thump(strength = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.5);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5 * strength, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start();
  }

  crash() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(1.4);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 1.2);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.65, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.35);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start();
    this.tone(55, 0, 1.1, 'sine', 0.4);
  }

  fanfare() {
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((f, i) => this.tone(f, i * 0.16, 0.55, 'triangle', 0.17));
    this.tone(1319, 1.0, 1.1, 'sine', 0.14);
  }

  click() { this.tone(660, 0, 0.12, 'triangle', 0.10); }
}
