/**
 * AudioManager — all sounds synthesized via Web Audio API.
 * No audio files needed.
 */
export class AudioManager {
  constructor() {
    this._ctx = null;
    this._masterGain = null;
    this._ambientNode = null;
    this._initialized = false;
  }

  /** Must be called from a user gesture (click / pointer lock). */
  init() {
    if (this._initialized) return;
    this._ctx = new (window.AudioContext || window.webkitAudioContext)();
    this._masterGain = this._ctx.createGain();
    this._masterGain.gain.value = 0.6;
    this._masterGain.connect(this._ctx.destination);
    this._initialized = true;
    this._startAmbient();
  }

  get ctx() { return this._ctx; }

  _out(gain = 1.0) {
    if (!this._initialized) return null;
    const g = this._ctx.createGain();
    g.gain.value = gain;
    g.connect(this._masterGain);
    return g;
  }

  // ── Noise buffer helpers ───────────────────────────────────────────
  _noiseBuffer(duration) {
    const rate = this._ctx.sampleRate;
    const buf = this._ctx.createBuffer(1, Math.floor(rate * duration), rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _playNoise(duration, gainVal, filterFreq, filterType = 'lowpass') {
    if (!this._initialized) return;
    const out = this._out(gainVal);
    const src = this._ctx.createBufferSource();
    src.buffer = this._noiseBuffer(duration + 0.05);
    const flt = this._ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.value = filterFreq;
    src.connect(flt); flt.connect(out);
    const env = this._ctx.createGain();
    flt.connect(env); env.connect(this._masterGain);
    const t = this._ctx.currentTime;
    env.gain.setValueAtTime(gainVal, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.start(t);
    src.stop(t + duration + 0.05);
  }

  // ── Weapon sounds ──────────────────────────────────────────────────
  playRifleShot() {
    if (!this._initialized) return;
    const t = this._ctx.currentTime;
    // White noise burst
    const out = this._out(0.9);
    const src = this._ctx.createBufferSource();
    src.buffer = this._noiseBuffer(0.4);
    const hp = this._ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 800;
    src.connect(hp); hp.connect(out);
    const env = this._ctx.createGain();
    hp.connect(env); env.connect(this._masterGain);
    env.gain.setValueAtTime(0.9, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    src.start(t); src.stop(t + 0.4);

    // Low boom
    const osc = this._ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.3);
    const og = this._ctx.createGain();
    og.gain.setValueAtTime(0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(og); og.connect(this._masterGain);
    osc.start(t); osc.stop(t + 0.35);
  }

  playShotgunBlast() {
    if (!this._initialized) return;
    const t = this._ctx.currentTime;
    const out = this._out(1.0);
    const src = this._ctx.createBufferSource();
    src.buffer = this._noiseBuffer(0.6);
    const lp = this._ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 3000;
    src.connect(lp);
    const env = this._ctx.createGain();
    lp.connect(env); env.connect(this._masterGain);
    env.gain.setValueAtTime(1.0, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    src.start(t); src.stop(t + 0.6);

    // Low rumble
    const osc = this._ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(80, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 0.5);
    const og = this._ctx.createGain();
    og.gain.setValueAtTime(0.6, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(og); og.connect(this._masterGain);
    osc.start(t); osc.stop(t + 0.6);
  }

  playBowRelease() {
    if (!this._initialized) return;
    const t = this._ctx.currentTime;
    const osc = this._ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(400, t);
    osc.frequency.exponentialRampToValueAtTime(200, t + 0.1);
    const env = this._ctx.createGain();
    env.gain.setValueAtTime(0.35, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(env); env.connect(this._masterGain);
    osc.start(t); osc.stop(t + 0.15);
  }

  playBowDraw() {
    if (!this._initialized) return;
    this._playNoise(0.25, 0.08, 600, 'bandpass');
  }

  playReload() {
    if (!this._initialized) return;
    // Two metallic clicks
    [0, 0.15].forEach(delay => {
      const t = this._ctx.currentTime + delay;
      const src = this._ctx.createBufferSource();
      src.buffer = this._noiseBuffer(0.05);
      const bp = this._ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 4000; bp.Q.value = 8;
      const eg = this._ctx.createGain();
      eg.gain.setValueAtTime(0.3, t);
      eg.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      src.connect(bp); bp.connect(eg); eg.connect(this._masterGain);
      src.start(t); src.stop(t + 0.06);
    });
  }

  // ── Footstep ───────────────────────────────────────────────────────
  playFootstep(volume = 0.6) {
    if (!this._initialized) return;
    this._playNoise(0.04, volume * 0.25, 300 + Math.random()*200, 'bandpass');
  }

  // ── Animal sounds ──────────────────────────────────────────────────
  playDeerSnort() {
    if (!this._initialized) return;
    [0, 0.08].forEach(d => {
      const t = this._ctx.currentTime + d;
      const src = this._ctx.createBufferSource();
      src.buffer = this._noiseBuffer(0.06);
      const eg = this._ctx.createGain();
      eg.gain.setValueAtTime(0.4, t);
      eg.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      src.connect(eg); eg.connect(this._masterGain);
      src.start(t); src.stop(t + 0.08);
    });
  }

  playElkBugle() {
    if (!this._initialized) return;
    const t = this._ctx.currentTime;
    const osc = this._ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(400, t);
    osc.frequency.linearRampToValueAtTime(1200, t + 0.8);
    osc.frequency.linearRampToValueAtTime(800, t + 2.0);
    const eg = this._ctx.createGain();
    eg.gain.setValueAtTime(0, t);
    eg.gain.linearRampToValueAtTime(0.55, t + 0.1);
    eg.gain.linearRampToValueAtTime(0.45, t + 1.5);
    eg.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    osc.connect(eg); eg.connect(this._masterGain);
    osc.start(t); osc.stop(t + 2.3);
  }

  playBearGrowl() {
    if (!this._initialized) return;
    const t = this._ctx.currentTime;
    const src = this._ctx.createBufferSource();
    src.buffer = this._noiseBuffer(1.6);
    const lp = this._ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 150;
    const eg = this._ctx.createGain();
    eg.gain.setValueAtTime(0.6, t);
    eg.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    src.connect(lp); lp.connect(eg); eg.connect(this._masterGain);
    src.start(t); src.stop(t + 1.65);
  }

  // ── Ambient ─────────────────────────────────────────────────────────
  _startAmbient() {
    const ctx = this._ctx;
    // Wind — low-pass filtered noise loop
    const rate = ctx.sampleRate;
    const dur = 4.0;
    const buf = ctx.createBuffer(1, Math.floor(rate * dur), rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 400;
    const eg = ctx.createGain();
    eg.gain.value = 0.06;
    src.connect(lp); lp.connect(eg); eg.connect(this._masterGain);
    src.start();
    this._ambientNode = src;

    // Occasional bird chirp
    this._scheduleBird();
  }

  _scheduleBird() {
    if (!this._initialized) return;
    const delay = 8 + Math.random() * 20;
    setTimeout(() => {
      if (!this._initialized) return;
      this._playBirdChirp();
      this._scheduleBird();
    }, delay * 1000);
  }

  _playBirdChirp() {
    const t = this._ctx.currentTime;
    const freqs = [1800, 2200, 1600, 2000];
    freqs.forEach((f, i) => {
      const dt = i * 0.07;
      const osc = this._ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + dt);
      osc.frequency.linearRampToValueAtTime(f * 1.2, t + dt + 0.05);
      const eg = this._ctx.createGain();
      eg.gain.setValueAtTime(0.0, t + dt);
      eg.gain.linearRampToValueAtTime(0.12, t + dt + 0.02);
      eg.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.08);
      osc.connect(eg); eg.connect(this._masterGain);
      osc.start(t + dt); osc.stop(t + dt + 0.1);
    });
  }

  setMasterVolume(v) {
    if (this._masterGain) this._masterGain.gain.value = v;
  }

  dispose() {
    if (this._ambientNode) { try { this._ambientNode.stop(); } catch(e) {} }
    if (this._ctx) this._ctx.close();
    this._initialized = false;
  }
}
