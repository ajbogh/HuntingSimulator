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
    this._environment = 'generic'; // e.g., 'Open Mountain', 'Mixed Boreal'
  }

  setEnvironment(name) {
    this._environment = name;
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

    // 1. Sharp "BANG" (Initial explosive crack)
    const crack = this._ctx.createBufferSource();
    crack.buffer = this._noiseBuffer(0.15);
    const crackFilter = this._ctx.createBiquadFilter();
    crackFilter.type = 'highpass'; crackFilter.frequency.value = 600;
    const crackGain = this._ctx.createGain();
    crackGain.gain.setValueAtTime(2.0, t);
    crackGain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
    crack.connect(crackFilter); crackFilter.connect(crackGain); crackGain.connect(this._masterGain);
    crack.start(t);

    // 2. Punchy Body
    const osc = this._ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    const bodyGain = this._ctx.createGain();
    bodyGain.gain.setValueAtTime(1.5, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(bodyGain); bodyGain.connect(this._masterGain);
    osc.start(t); osc.stop(t + 0.25);

    // 3. Brighter Rolling Reverb (The "Tail")
    const tail = this._ctx.createBufferSource();
    tail.buffer = this._noiseBuffer(2.5);
    const tailFilter = this._ctx.createBiquadFilter();
    tailFilter.type = 'lowpass'; tailFilter.frequency.value = 1800;
    const tailGain = this._ctx.createGain();
    tailGain.gain.setValueAtTime(0, t);
    tailGain.gain.linearRampToValueAtTime(0.5, t + 0.05);
    tailGain.gain.exponentialRampToValueAtTime(0.001, t + 2.0);
    tail.connect(tailFilter); tailFilter.connect(tailGain); tailGain.connect(this._masterGain);
    tail.start(t);

    // 4. Environmental Echoes
    const isMountain = this._environment === 'Open Mountain';
    const echoConfig = isMountain 
      ? [ 
          { d: 0.85, g: 0.35, f: 600, dur: 2.2 } 
        ] // Single long "rolling thunder" echo
      : [ 
          { d: 0.25, g: 0.15, f: 800, dur: 0.3 }, 
          { d: 0.55, g: 0.05, f: 400, dur: 0.3 } 
        ]; // Forest dampening

    echoConfig.forEach(cfg => {
      const et = t + cfg.d;
      const echo = this._ctx.createBufferSource();
      echo.buffer = this._noiseBuffer(cfg.dur);
      const echoFilter = this._ctx.createBiquadFilter();
      echoFilter.type = 'lowpass'; echoFilter.frequency.value = cfg.f;
      const echoGain = this._ctx.createGain();
      echoGain.gain.setValueAtTime(cfg.g, et);
      echoGain.gain.exponentialRampToValueAtTime(0.001, et + cfg.dur - 0.05);
      echo.connect(echoFilter); echoFilter.connect(echoGain); echoGain.connect(this._masterGain);
      echo.start(et);
    });
  }

  playShotgunBlast() {
    if (!this._initialized) return;
    const t = this._ctx.currentTime;

    // 1. Initial Blast
    const blast = this._ctx.createBufferSource();
    blast.buffer = this._noiseBuffer(0.3);
    const blastFilter = this._ctx.createBiquadFilter();
    blastFilter.type = 'lowpass'; blastFilter.frequency.value = 2500;
    const blastGain = this._ctx.createGain();
    blastGain.gain.setValueAtTime(1.5, t);
    blastGain.gain.exponentialRampToValueAtTime(0.01, t + 0.25);
    blast.connect(blastFilter); blastFilter.connect(blastGain); blastGain.connect(this._masterGain);
    blast.start(t);

    // 2. Heavy Body
    const sub = this._ctx.createOscillator();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(100, t);
    sub.frequency.exponentialRampToValueAtTime(30, t + 0.2);
    const subGain = this._ctx.createGain();
    subGain.gain.setValueAtTime(1.0, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    sub.connect(subGain); subGain.connect(this._masterGain);
    sub.start(t); sub.stop(t + 0.35);

    // 3. Environmental Echoes
    const isMountain = this._environment === 'Open Mountain';
    const echoConfig = isMountain
      ? [ 
          { d: 0.65, g: 0.15, f: 500, dur: 0.6 } 
        ] // Quieter, single shotgun echo
      : [ 
          { d: 0.3, g: 0.12, f: 400, dur: 0.4 } 
        ]; // Forest thud

    echoConfig.forEach(cfg => {
      const et = t + cfg.d;
      const echo = this._ctx.createBufferSource();
      echo.buffer = this._noiseBuffer(cfg.dur);
      const echoFilter = this._ctx.createBiquadFilter();
      echoFilter.type = 'lowpass'; echoFilter.frequency.value = cfg.f;
      const echoGain = this._ctx.createGain();
      echoGain.gain.setValueAtTime(cfg.g, et);
      echoGain.gain.exponentialRampToValueAtTime(0.001, et + cfg.dur - 0.05);
      echo.connect(echoFilter); echoFilter.connect(echoGain); echoGain.connect(this._masterGain);
      echo.start(et);
    });
  }

  playBowRelease() {
    if (!this._initialized) return;
    const t = this._ctx.currentTime;

    // 1. String "Thrum"
    const osc = this._ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(50, t + 0.15);
    const oscGain = this._ctx.createGain();
    oscGain.gain.setValueAtTime(0.4, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(oscGain); oscGain.connect(this._masterGain);
    osc.start(t); osc.stop(t + 0.2);

    // 2. High "Snap" (string hitting limb/rest)
    const snap = this._ctx.createBufferSource();
    snap.buffer = this._noiseBuffer(0.05);
    const snapFilter = this._ctx.createBiquadFilter();
    snapFilter.type = 'bandpass'; snapFilter.frequency.value = 1200;
    const snapGain = this._ctx.createGain();
    snapGain.gain.setValueAtTime(0.2, t);
    snapGain.gain.exponentialRampToValueAtTime(0.01, t + 0.04);
    snap.connect(snapFilter); snapFilter.connect(snapGain); snapGain.connect(this._masterGain);
    snap.start(t);

    // 3. Arrow whiz (short burst of filtered noise)
    const whiz = this._ctx.createBufferSource();
    whiz.buffer = this._noiseBuffer(0.2);
    const whizFilter = this._ctx.createBiquadFilter();
    whizFilter.type = 'bandpass'; whizFilter.frequency.value = 3000;
    const whizGain = this._ctx.createGain();
    whizGain.gain.setValueAtTime(0, t);
    whizGain.gain.linearRampToValueAtTime(0.1, t + 0.05);
    whizGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    whiz.connect(whizFilter); whizFilter.connect(whizGain); whizGain.connect(this._masterGain);
    whiz.start(t);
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

  playMooseCall() {
    if (!this._initialized) return;
    const t = this._ctx.currentTime;
    // Low frequency "Urr-uh" grunt
    [0, 0.4].forEach(d => {
      const dt = t + d;
      const osc = this._ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(80, dt);
      osc.frequency.exponentialRampToValueAtTime(60, dt + 0.3);
      const lp = this._ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 250;
      const eg = this._ctx.createGain();
      eg.gain.setValueAtTime(0, dt);
      eg.gain.linearRampToValueAtTime(0.4, dt + 0.05);
      eg.gain.exponentialRampToValueAtTime(0.001, dt + 0.35);
      osc.connect(lp); lp.connect(eg); eg.connect(this._masterGain);
      osc.start(dt); osc.stop(dt + 0.4);
    });
  }

  playQuack() {
    if (!this._initialized) return;
    const t = this._ctx.currentTime;
    const osc = this._ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(450, t);
    osc.frequency.exponentialRampToValueAtTime(300, t + 0.15);
    const lp = this._ctx.createBiquadFilter();
    lp.type = 'bandpass'; lp.frequency.value = 600;
    const eg = this._ctx.createGain();
    eg.gain.setValueAtTime(0, t);
    eg.gain.linearRampToValueAtTime(0.3, t + 0.02);
    eg.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(lp); lp.connect(eg); eg.connect(this._masterGain);
    osc.start(t); osc.stop(t + 0.16);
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
