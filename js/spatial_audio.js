// Speed-Tac Clean-Sheet Obsidian Hall - Pure Positional Industrial WebAudio Foley
// Preserves DynamicsCompressorNode peak limiting, ConvolverNode industrial hall IR,
// and HRTF PannerNode spatialization synced to the unified 38.0s 6-Act timeline.

const HALL_SPINE_POS = {
  west: { x: 0.0, y: 2.4, z: 6.2 },
  e1: { x: 7.5, y: 1.4, z: 7.8 },
  e2: { x: 7.5, y: 1.4, z: 2.6 },
  e3: { x: 7.5, y: 1.4, z: -2.6 },
  e4: { x: 7.5, y: 1.4, z: -7.8 },
};

export class SpatialAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.masterCompressor = null;
    this.reverbConvolver = null;
    this.reverbSendGain = null;
    this.foleyMasterGain = null;

    this.enabled = false;
    this.muted = false;
    this.startedAt = 0;

    // Mixer controls
    this.masterVolume = 0.72;
    this.ambientEnabled = true;
    this.ambientVolume = 1.0;
    this.foleyEnabled = true;
    this.foleyVolume = 1.0;
    this.reverbEnabled = true;
    this.reverbWet = 0.24;

    // Positional industrial ambient buses
    this._ambientBuses = [];
    this._noiseBuf = null;
    this._foleyRaw = new Map();
    this._foleyDecoding = new Set();
    this._foleyBuffers = new Map();
    this._foleyPrefetched = false;
    this._audioUnlocked = false;
    this._recoveryBound = false;
    this._touchUnlockBound = false;
    this._rubGain = null;
    this._shotFlip = 0;
    this._lastListenerPos = null;
    this._vuFoleyBoost = 0;
    this._onMixerChange = null;

    // Pre-fetch all CC0 AR-15 handling & shot recordings up front and bind first-touch iOS unlock
    this._prefetchFoleyRaw();
    this._bindRecoveryHandlers();

    // Acoustic telemetry for Precision HUD
    this.acousticState = {
      cutoffHz: 18000,
      reverbWet: 0.24,
      zoneKey: 'obsidian_hall',
      zoneLabel: 'OBSIDIAN HALL (HRTF • 24% HALL IR)',
      activeAct: 1,
    };

    // Visual meter levels updated cleanly even before AudioContext unlock
    this.vuLevels = [0.28, 0.36, 0.32, 0.40, 0.26, 0.22];

    // 6-Act cue edge-trigger state
    this._lastShowcaseTime = -1;
    this._firedCues = new Set();
    this._lastStateSnapshot = {
      arMode: 'cycle',
      cycleIdx: -1,
      magCompatStatus: null,
      fcgPinsSeated: null,
    };
    this._freeRoamPulseTimer = 0;
    this._cncLoopTimer = 0;
  }

  _configureAudioSession() {
    // iOS 16.4+ / 17+ Safari mutes WebAudio when the hardware silent switch is on unless audioSession is 'playback'.
    try {
      if (typeof navigator !== 'undefined' && navigator.audioSession && navigator.audioSession.type !== 'playback') {
        navigator.audioSession.type = 'playback';
      }
    } catch (_) {}
  }

  _ensureSilentMediaPlayback() {
    // Fallback for older iOS / WKWebView where audioSession API is missing:
    // playing a tiny muted loop <audio playsinline> switches the hardware audio route to playback.
    if (this.muted || typeof document === 'undefined') return;
    try {
      if (!this._silentTag) {
        const n = 2205;
        const b = new Uint8Array(44 + n * 2);
        const dv = new DataView(b.buffer);
        const s = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
        s(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt ');
        dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
        dv.setUint32(24, 22050, true); dv.setUint32(28, 44100, true);
        dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
        s(36, 'data'); dv.setUint32(40, n * 2, true);
        let str = '';
        for (let i = 0; i < b.length; i++) str += String.fromCharCode(b[i]);
        const tag = document.createElement('audio');
        tag.setAttribute('playsinline', '');
        tag.src = 'data:audio/wav;base64,' + btoa(str);
        tag.loop = true;
        tag.volume = 0.01;
        this._silentTag = tag;
      }
      const p = this._silentTag.play?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }

  _playSilentUnlockPulse() {
    this._ensureSilentMediaPlayback();
    if (!this.ctx) return;
    try {
      const b = this.ctx.createBuffer(1, 1, Math.min(48000, Math.max(8000, this.ctx.sampleRate || 22050)));
      const src = this.ctx.createBufferSource();
      src.buffer = b;
      src.connect(this.ctx.destination);
      src.start(0);
      this._audioUnlocked = true;
    } catch (_) {}
  }

  _bindRecoveryHandlers() {
    if (this._recoveryBound || typeof document === 'undefined') return;
    this._recoveryBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
        this._configureAudioSession();
        try { this.ctx.resume().then(() => this._decodePendingFoley()).catch(() => {}); } catch (_) {}
      }
    });
    if (!this._touchUnlockBound) {
      this._touchUnlockBound = true;
      const onFirstGesture = () => {
        if (this.muted) return;
        this._configureAudioSession();
        this._ensureSilentMediaPlayback();
        if (!this.ctx) {
          this.init();
        } else if (this.ctx.state !== 'running' || !this._audioUnlocked) {
          try { this.ctx.resume().then(() => this._decodePendingFoley()).catch(() => {}); } catch (_) {}
          this._playSilentUnlockPulse();
        }
        this._decodePendingFoley();
      };
      for (const ev of ['touchstart', 'pointerdown', 'touchend', 'pointerup', 'click', 'keydown']) {
        document.addEventListener(ev, onFirstGesture, { passive: true, capture: true });
      }
    }
  }

  init() {
    this._configureAudioSession();
    this._bindRecoveryHandlers();
    if (this.ctx) {
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        try {
          this.ctx.resume().catch(() => {});
        } catch (_) {
          // Ignore headless autoplay restrictions
        }
        this._playSilentUnlockPulse();
      } else if (!this._audioUnlocked) {
        this._playSilentUnlockPulse();
      }
      this.enabled = !this.muted;
      return true;
    }

    const AudioCtx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx) return false;

    try {
      this.ctx = new AudioCtx();
    } catch (_) {
      return false;
    }

    try {
      this.ctx.addEventListener?.('statechange', () => {
        if (this.ctx && (this.ctx.state === 'interrupted' || this.ctx.state === 'suspended') && !this.muted) {
          this._audioUnlocked = false;
        }
      });
    } catch (_) {}

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this._effectiveMasterGain();

    // Peak Limiter / DynamicsCompressorNode (-12 dB threshold, 4:1 ratio)
    this.masterCompressor = this.ctx.createDynamicsCompressor();
    this.masterCompressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
    this.masterCompressor.knee.setValueAtTime(10, this.ctx.currentTime);
    this.masterCompressor.ratio.setValueAtTime(4, this.ctx.currentTime);
    this.masterCompressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
    this.masterCompressor.release.setValueAtTime(0.18, this.ctx.currentTime);

    this.masterGain.connect(this.masterCompressor);
    this.masterCompressor.connect(this.ctx.destination);

    this._noiseBuf = this._createNoiseBuffer(1.5);
    this._setupPositionalIndustrialBuses();
    this._setupTriggerTakeupBus();
    this._preloadFoleyStems();
    try {
      if (this.ctx.state !== 'running') this.ctx.resume().then(() => this._decodePendingFoley()).catch(() => {});
    } catch (_) {}
    this._playSilentUnlockPulse();
    this._decodePendingFoley();

    this.startedAt = this.ctx.currentTime;
    this.enabled = !this.muted;
    return true;
  }

  // Compatibility alias for existing callers
  unlock() {
    return this.init();
  }

  ensureRunning() {
    this._configureAudioSession();
    if (!this.ctx) return this.init();
    if (this.ctx.state !== 'running') {
      try { this.ctx.resume().catch(() => {}); } catch (_) {}
      this._playSilentUnlockPulse();
    }
    return Boolean(this.ctx && !this.muted);
  }

  _effectiveMasterGain() {
    return this.muted ? 0.0 : Math.max(0.0, Math.min(1.0, this.masterVolume));
  }

  _clamp01(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0.0, Math.min(1.0, n)) : 0.0;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (!this.ctx && !this.muted) {
      this.init();
    }
    this.enabled = !this.muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this._effectiveMasterGain(), now, 0.04);
      if (!this.muted && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
        try {
          this.ctx.resume().catch(() => {});
        } catch (_) {
          // Ignore headless suspend
        }
        this._playSilentUnlockPulse();
      }
    }
    this._onMixerChange?.(this.getMixerState());
    return !this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  setMasterVolume(v) {
    this.masterVolume = this._clamp01(v);
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this._effectiveMasterGain(), now, 0.03);
    }
    this._onMixerChange?.(this.getMixerState());
    return this.masterVolume;
  }

  _syncAmbientBuses() {
    const scale = this.ambientEnabled ? this.ambientVolume : 0.0;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const item of this._ambientBuses) {
      if (!item?.node) continue;
      item.node.gain.cancelScheduledValues(now);
      item.node.gain.setTargetAtTime(item.baseGain * scale, now, 0.04);
    }
  }

  setAmbientEnabled(enabled) {
    this.ambientEnabled = Boolean(enabled);
    this._syncAmbientBuses();
    this._onMixerChange?.(this.getMixerState());
    return this.ambientEnabled;
  }

  setAmbientVolume(v) {
    this.ambientVolume = this._clamp01(v);
    this._syncAmbientBuses();
    this._onMixerChange?.(this.getMixerState());
    return this.ambientVolume;
  }

  _syncFoleyBus() {
    if (!this.ctx || !this.foleyMasterGain) return;
    const now = this.ctx.currentTime;
    const target = this.foleyEnabled ? this.foleyVolume : 0.0;
    this.foleyMasterGain.gain.cancelScheduledValues(now);
    this.foleyMasterGain.gain.setTargetAtTime(target, now, 0.03);
  }

  setFoleyEnabled(enabled) {
    this.foleyEnabled = Boolean(enabled);
    this._syncFoleyBus();
    this._onMixerChange?.(this.getMixerState());
    return this.foleyEnabled;
  }

  setFoleyVolume(v) {
    this.foleyVolume = this._clamp01(v);
    this._syncFoleyBus();
    this._onMixerChange?.(this.getMixerState());
    return this.foleyVolume;
  }

  _syncReverbBus() {
    const wet = this.reverbEnabled ? this.reverbWet : 0.0;
    this.acousticState.reverbWet = wet;
    if (!this.ctx || !this.reverbSendGain) return;
    const now = this.ctx.currentTime;
    this.reverbSendGain.gain.cancelScheduledValues(now);
    this.reverbSendGain.gain.setTargetAtTime(wet, now, 0.04);
  }

  setReverbEnabled(enabled) {
    this.reverbEnabled = Boolean(enabled);
    this._syncReverbBus();
    this._onMixerChange?.(this.getMixerState());
    return this.reverbEnabled;
  }

  setReverbWet(v) {
    this.reverbWet = this._clamp01(v);
    this._syncReverbBus();
    this._onMixerChange?.(this.getMixerState());
    return this.reverbWet;
  }

  getMixerState() {
    return {
      initialized: Boolean(this.ctx),
      ctxState: this.ctx ? this.ctx.state : 'uninitialized',
      muted: this.muted,
      masterVolume: this.masterVolume,
      ambientEnabled: this.ambientEnabled,
      ambientVolume: this.ambientVolume,
      foleyEnabled: this.foleyEnabled,
      foleyVolume: this.foleyVolume,
      reverbEnabled: this.reverbEnabled,
      reverbWet: this.reverbWet,
      acousticState: { ...this.acousticState },
      vuLevels: this.vuLevels.slice(),
    };
  }

  async auditionFoley(cueId) {
    this.init();
    if (this.muted) {
      this.setMuted(false);
    }
    if (this.masterVolume < 0.15) {
      this.setMasterVolume(0.72);
    }
    if (!this.foleyEnabled) {
      this.setFoleyEnabled(true);
    }
    if (this.foleyVolume < 0.15) {
      this.setFoleyVolume(0.85);
    }
    if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') && typeof this.ctx.resume === 'function') {
      try {
        await this.ctx.resume();
      } catch (_) {
        // Ignore headless autoplay block
      }
      this._playSilentUnlockPulse();
    }
    this._onMixerChange?.(this.getMixerState());
    if (!this._isAudioReady()) return false;

    switch (cueId) {
      case 'mag_seat':
        this.playMagSeat(true, null);
        break;
      case 'stack_bind':
        this.playMagSeat(false, null);
        break;
      case 'bolt_lockup':
        this.playBoltLockup(null);
        break;
      case 'cnc_cut':
        this.playCncCutPulse(null);
        break;
      case 'hydraulic_stake':
        this.playHydraulicStake(null);
        break;
      case 'laser_scan':
        this.playLaserScanChime(null);
        break;
      case 'afterburner':
        this.playAfterburnerBoost(null);
        break;
      case 'barrel_roll':
        this.playBarrelRollWhir(null);
        break;
      case 'shot_556':
        this.playShot556({ hit: false, pos: null });
        break;
      case 'shot_far':
        this.playFarShot(0.35, 2);
        break;
      case 'mag_insert':
        this.playMagInsert(true, null);
        break;
      case 'mag_detach':
        this.playMagDetach(null);
        break;
      case 'bolt_drop':
        this.playBoltDrop(null);
        break;
      case 'bolt_pull_back':
        this.playBoltPullBack(null);
        break;
      case 'full_rack':
        this.playFullRack(null);
        break;
      case 'dry_fire':
        this.playDryFire(null);
        break;
      case 'safety':
        this.playSafetyClick(null);
        break;
      case 'trigger_reset':
        this.playTriggerReset(null);
        break;
      default:
        return false;
    }
    return true;
  }

  auditionCue(cueId) {
    return this.auditionFoley(cueId);
  }

  _isAudioReady() {
    return Boolean(this.ctx && this.masterGain && this.enabled && !this.muted && this.ctx.state === 'running');
  }

  _createNoiseBuffer(seconds) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.992 * b0 + w * 0.045;
      b1 = 0.945 * b1 + w * 0.065;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + w * 0.25) * 1.2));
    }
    return buf;
  }

  _makePanner(x, y, z, refDist = 2.4, maxDist = 32, rolloff = 1.25) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDist;
    p.maxDistance = maxDist;
    p.rolloffFactor = rolloff;
    p.coneInnerAngle = 360;
    if (p.positionX) {
      p.positionX.value = x;
      p.positionY.value = y;
      p.positionZ.value = z;
    } else {
      p.setPosition(x, y, z);
    }
    return p;
  }

  _createIndustrialHallImpulse(seconds = 1.95) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(2, len, sr);
    const earlyTapsMs = [14, 27, 46, 71, 102];
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (const tapMs of earlyTapsMs) {
        const idx = Math.min(len - 1, Math.floor(((tapMs + ch * 3.5) / 1000) * sr));
        data[idx] += (ch === 0 ? 0.36 : -0.34) * Math.exp(-tapMs / 120);
      }
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const env = Math.pow(1 - u, 3.1) * 0.20;
        const white = Math.random() * 2 - 1;
        lp = lp * 0.74 + white * 0.26;
        data[i] += lp * env;
      }
    }
    return buf;
  }

  _setupPositionalIndustrialBuses() {
    // Acoustic ConvolverNode Industrial Hall Reverb Bus
    this.reverbConvolver = this.ctx.createConvolver();
    this.reverbConvolver.buffer = this._createIndustrialHallImpulse(1.95);
    this.reverbSendGain = this.ctx.createGain();
    this.reverbSendGain.gain.value = this.reverbEnabled ? this.reverbWet : 0.0;
    this.reverbSendGain.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.masterGain);

    // Dedicated Mechanical Foley Bus -> masterGain + reverbSendGain
    this.foleyMasterGain = this.ctx.createGain();
    this.foleyMasterGain.gain.value = this.foleyEnabled ? this.foleyVolume : 0.0;
    this.foleyMasterGain.connect(this.masterGain);
    this.foleyMasterGain.connect(this.reverbSendGain);

    const ambScale = this.ambientEnabled ? this.ambientVolume : 0.0;

    // 1. Subtle Hall Machine-Bed Ambient Hum (low-level precision HVAC / magnetic rail floor)
    const bedPanner = this._makePanner(3.75, 1.0, 0.0, 6.0, 40, 0.8);
    const bedGain = this.ctx.createGain();
    bedGain.gain.value = 0.022 * ambScale;
    const bedOsc = this.ctx.createOscillator();
    bedOsc.type = 'sine';
    bedOsc.frequency.value = 58.0;
    bedOsc.connect(bedGain);
    bedGain.connect(bedPanner);
    bedPanner.connect(this.masterGain);
    bedOsc.start();
    this._ambientBuses.push({ node: bedGain, baseGain: 0.022 });

    // 2. Cell E1 5-Axis CNC Spindle Idle Whine at (7.5, 1.4, 7.8)
    const e1Panner = this._makePanner(HALL_SPINE_POS.e1.x, HALL_SPINE_POS.e1.y, HALL_SPINE_POS.e1.z, 2.0, 18, 1.6);
    const e1Gain = this.ctx.createGain();
    e1Gain.gain.value = 0.024 * ambScale;
    const e1Osc = this.ctx.createOscillator();
    e1Osc.type = 'triangle';
    e1Osc.frequency.value = 212.0;
    const e1Filter = this.ctx.createBiquadFilter();
    e1Filter.type = 'bandpass';
    e1Filter.frequency.value = 420;
    e1Filter.Q.value = 1.8;
    e1Osc.connect(e1Filter);
    e1Filter.connect(e1Gain);
    e1Gain.connect(e1Panner);
    e1Panner.connect(this.masterGain);
    e1Panner.connect(this.reverbSendGain);
    e1Osc.start();
    this._ambientBuses.push({ node: e1Gain, baseGain: 0.024 });

    // 3. Cell E4 Laser Metrology Optical Scanner Hum at (7.5, 1.4, -7.8)
    const e4Panner = this._makePanner(HALL_SPINE_POS.e4.x, HALL_SPINE_POS.e4.y, HALL_SPINE_POS.e4.z, 2.0, 16, 1.6);
    const e4Gain = this.ctx.createGain();
    e4Gain.gain.value = 0.014 * ambScale;
    const e4Osc = this.ctx.createOscillator();
    e4Osc.type = 'sine';
    e4Osc.frequency.value = 136.0;
    e4Osc.connect(e4Gain);
    e4Gain.connect(e4Panner);
    e4Panner.connect(this.masterGain);
    e4Osc.start();
    this._ambientBuses.push({ node: e4Gain, baseGain: 0.014 });
  }

  _oneShotPanner(pos) {
    if (!this._isAudioReady() || !this.foleyEnabled || this.foleyVolume <= 0.001) return null;
    this._vuFoleyBoost = Math.min(1.0, this._vuFoleyBoost + 0.48);
    if (!pos) return this.foleyMasterGain || this.masterGain;
    const p = this._makePanner(pos.x ?? 0, pos.y ?? 1.5, pos.z ?? 0, 2.5, 32, 1.15);
    p.connect(this.foleyMasterGain || this.masterGain);
    return p;
  }

  _burstNoise(dest, t, dur, freq, q, peakGain) {
    if (!this._noiseBuf || !dest) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = freq;
    flt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peakGain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.4, dur + 0.02);
  }

  _modalBurst(out, t, partials, wave = 'sine') {
    if (!out) return;
    for (const [f0, f1, amp, decay] of partials) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = wave;
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) {
        o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + decay);
      }
      g.gain.setValueAtTime(Math.max(0.001, amp), t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + decay + 0.015);
    }
  }

  _setupTriggerTakeupBus() {
    if (!this.ctx || this._rubGain) return;
    try {
      const sr = this.ctx.sampleRate;
      const nb = this.ctx.createBuffer(1, sr, sr);
      const dd = nb.getChannelData(0);
      for (let i = 0; i < sr; i++) dd[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      const flt = this.ctx.createBiquadFilter();
      this._rubGain = this.ctx.createGain();
      src.buffer = nb;
      src.loop = true;
      flt.type = 'bandpass';
      flt.frequency.value = 2400;
      flt.Q.value = 1.2;
      this._rubGain.gain.value = 0;
      src.connect(flt);
      flt.connect(this._rubGain);
      this._rubGain.connect(this.foleyMasterGain || this.masterGain);
      src.start();
    } catch (_) {}
  }

  _foleyManifest() {
    return [
      ['ar15_556_shot_1', 'ar15_556_shot_1.wav'],
      ['ar15_556_shot_2', 'ar15_556_shot_2.wav'],
      ['ar15_556_shot_far', 'ar15_556_shot_far.mp3'],
      ['ar15_mag_insert', 'ar15_mag_insert.mp3'],
      ['ar15_mag_detach', 'ar15_mag_detach.mp3'],
      ['ar15_bolt_drop', 'ar15_bolt_drop.mp3'],
      ['ar15_bolt_pull_back', 'ar15_bolt_pull_back.mp3'],
      ['ar15_full_rack', 'ar15_full_rack.mp3'],
      ['ar15_dry_fire', 'ar15_dry_fire.mp3'],
      ['ar15_safety', 'ar15_safety.mp3'],
      ['ar15_trigger_reset', 'ar15_trigger_reset.mp3'],
      ['flat_stack_thud', 'flat_stack_thud.mp3'],
      ['mag_seat_click', 'mag_seat_click.mp3'],
      ['bolt_lug_lockup', 'bolt_lug_lockup.mp3'],
      ['brass_eject_clink', 'brass_eject_clink.mp3'],
      ['sear_hammer_snap', 'sear_hammer_snap.mp3'],
      ['cnc_carbide_cut', 'cnc_carbide_cut.mp3'],
    ];
  }

  _prefetchFoleyRaw() {
    if (this._foleyPrefetched || typeof fetch !== 'function') return;
    this._foleyPrefetched = true;
    for (const [key, filename] of this._foleyManifest()) {
      let url = `./assets/audio/foley/${filename}`;
      try {
        url = new URL(`../assets/audio/foley/${filename}`, import.meta.url).href;
      } catch (_) {}
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => {
          if (ab) {
            this._foleyRaw.set(key, ab);
            this._decodePendingFoley();
          }
        })
        .catch(() => { /* fallback to procedural modal synth if offline */ });
    }
  }

  _decodePendingFoley() {
    if (!this.ctx) return;
    for (const [key, ab] of this._foleyRaw.entries()) {
      if (!ab || this._foleyBuffers.has(key) || this._foleyDecoding.has(key)) continue;
      this._foleyDecoding.add(key);
      this.ctx.decodeAudioData(ab.slice(0))
        .then((audioBuf) => {
          if (audioBuf) this._foleyBuffers.set(key, audioBuf);
          this._foleyRaw.delete(key);
          this._foleyDecoding.delete(key);
        })
        .catch(() => {
          this._foleyDecoding.delete(key);
        });
    }
  }

  _preloadFoleyStems() {
    this._prefetchFoleyRaw();
    this._decodePendingFoley();
  }

  getLoadedStems() {
    return Array.from(this._foleyBuffers.keys());
  }

  getBuffer(name) {
    return this._foleyBuffers.get(name) || null;
  }

  _playSample(name, dest, gainVal = 0.85, pitchSpread = 0.035, startOffsetSec = 0) {
    const buf = this._foleyBuffers.get(name);
    if (!buf || !dest || !this.ctx) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1.0 + (Math.random() * 2.0 - 1.0) * pitchSpread;
    const g = this.ctx.createGain();
    g.gain.value = gainVal;
    src.connect(g);
    g.connect(dest);
    src.start(this.ctx.currentTime + Math.max(0, startOffsetSec));
    return true;
  }

  // --- Real CC0 AR-15 Handling & Range Audio Methods (with Procedural Synth Fallbacks) ---

  playMagSeatClick(pos = HALL_SPINE_POS.west) {
    this.playMagSeat(true, pos);
  }

  playFlatStackBind(pos = HALL_SPINE_POS.west) {
    this.playMagSeat(false, pos);
  }

  playMagInsert(seated = true, pos = null) {
    this.ensureRunning();
    const out = this._oneShotPanner(pos);
    if (!out) return;
    const t = this.ctx.currentTime;
    const playedInsert = this._playSample('ar15_mag_insert', out, seated ? 0.92 : 0.62, seated ? 0.025 : 0.04, 0);
    if (seated) {
      if (!this._playSample('mag_seat_click', out, 0.86, 0.025, playedInsert ? 0.085 : 0.05)) {
        if (!playedInsert) this.playMagSeat(true, pos);
      }
    } else {
      if (!this._playSample('flat_stack_thud', out, 0.94, 0.03, playedInsert ? 0.075 : 0.02)) {
        this.playMagSeat(false, pos);
      }
    }
  }

  playMagDetach(pos = null) {
    this.ensureRunning();
    const out = this._oneShotPanner(pos);
    if (!out) return;
    const t = this.ctx.currentTime;
    if (this._playSample('ar15_mag_detach', out, 0.90, 0.03, 0)) {
      // Subtle floor/caliche drop thud after magazine clears magwell
      this._modalBurst(out, t + 0.56, [[118, 46, 0.18, 0.13]], 'sine');
      this._burstNoise(out, t + 0.57, 0.11, 860, 0.8, 0.10);
      return;
    }
    this._burstNoise(out, t, 0.024, 2400, 2.2, 0.12);
    this._burstNoise(out, t + 0.03, 0.11, 2500, 3.2, 0.18);
    this._modalBurst(out, t + 0.42, [[120, 48, 0.24, 0.14]], 'sine');
    this._burstNoise(out, t + 0.43, 0.12, 900, 0.7, 0.12);
  }

  playPalmTap(latchedAfter = true, pos = null) {
    this.ensureRunning();
    const out = this._oneShotPanner(pos);
    if (!out) return;
    const t = this.ctx.currentTime;
    this._modalBurst(out, t, [[128, 48, 0.34, 0.12]], 'sine');
    this._burstNoise(out, t, 0.06, 460, 0.9, 0.22);
    if (latchedAfter) {
      if (!this._playSample('mag_seat_click', out, 0.88, 0.02, 0.035)) {
        this._modalBurst(out, t + 0.04, [[2180, 1780, 0.16, 0.055], [4120, 3680, 0.11, 0.065]], 'sine');
      }
    }
  }

  playBoltDrop(pos = null) {
    this.ensureRunning();
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample('ar15_bolt_drop', out, 0.96, 0.025, 0)) return;
    this.playBoltLockup(pos);
  }

  playBoltPullBack(pos = null) {
    this.ensureRunning();
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample('ar15_bolt_pull_back', out, 0.92, 0.025, 0)) return;
    if (this._playSample('ar15_full_rack', out, 0.85, 0.025, 0)) return;
    const t = this.ctx.currentTime;
    this._burstNoise(out, t, 0.15, 1750, 3.0, 0.22);
    this._modalBurst(out, t + 0.02, [[920, 1480, 0.05, 0.13]], 'sawtooth');
  }

  playFullRack(pos = null) {
    this.ensureRunning();
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample('ar15_full_rack', out, 0.96, 0.025, 0)) return;
    const pulled = this._playSample('ar15_bolt_pull_back', out, 0.88, 0.02, 0);
    if (!this._playSample('ar15_bolt_drop', out, 0.94, 0.02, 0.22)) {
      if (!pulled) {
        const t = this.ctx.currentTime;
        this._burstNoise(out, t, 0.16, 1700, 3.2, 0.24);
      }
      this.playBoltLockup(pos);
    }
  }

  playDryFire(pos = null) {
    this.ensureRunning();
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample('ar15_dry_fire', out, 0.90, 0.02, 0)) return;
    this.playSearHammerSnap(pos);
  }

  playSafetyClick(pos = null) {
    this.ensureRunning();
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample('ar15_safety', out, 0.78, 0.02, 0)) return;
    const t = this.ctx.currentTime;
    this._modalBurst(out, t, [[1850, 1180, 0.14, 0.028]], 'square');
    this._burstNoise(out, t, 0.018, 3200, 2.6, 0.14);
  }

  playTriggerReset(pos = null) {
    this.ensureRunning();
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample('ar15_trigger_reset', out, 0.56, 0.02, 0)) return;
    const t = this.ctx.currentTime;
    this._modalBurst(out, t, [[2480, 1720, 0.15, 0.026], [4150, 3900, 0.08, 0.024]], 'triangle');
  }

  playCreepGrit(amount = 0.5) {
    this.ensureRunning();
    if (!this._isAudioReady() || !this.foleyEnabled || this.foleyVolume <= 0.01) return;
    const t = this.ctx.currentTime;
    const out = this.foleyMasterGain || this.masterGain;
    const freq = 3400 + Math.random() * 1400;
    const peak = Math.min(0.18, 0.045 + 0.085 * Math.max(0.05, Math.min(1.0, amount)));
    this._burstNoise(out, t, 0.013, freq, 4.0, peak);
  }

  playTriggerWallTick(freq = 900, dur = 0.045, gain = 0.09) {
    this.ensureRunning();
    if (!this._isAudioReady() || !this.foleyEnabled || this.foleyVolume <= 0.01) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.foleyMasterGain || this.masterGain);
    o.start(t);
    o.stop(t + dur + 0.006);
  }

  setTriggerTakeupSpeed(speed = 0) {
    if (!this.ctx) return;
    if (!this._rubGain) this._setupTriggerTakeupBus();
    if (!this._rubGain) return;
    try {
      const target = (this._isAudioReady() && this.foleyEnabled) ? Math.min(0.05, Math.max(0, speed) * 0.035) : 0;
      this._rubGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    } catch (_) {}
  }

  playFarShot(pan = 0, lane = 2) {
    this.ensureRunning();
    if (!this._isAudioReady() || !this.foleyEnabled) return;
    const t = this.ctx.currentTime + 0.01;
    let dest = this.foleyMasterGain || this.masterGain;
    if (pan && this.ctx.createStereoPanner) {
      const sp = this.ctx.createStereoPanner();
      sp.pan.value = Math.max(-1, Math.min(1, pan));
      sp.connect(dest);
      dest = sp;
    }
    if (Math.abs(lane) > 1 && this._playSample('ar15_556_shot_far', dest, 0.52, 0.03, 0)) return;
    const shotKey = (this._shotFlip++ & 1) ? 'ar15_556_shot_2' : 'ar15_556_shot_1';
    const b = this._foleyBuffers.get(shotKey) || this._foleyBuffers.get('ar15_556_shot_1');
    if (b) {
      const src = this.ctx.createBufferSource();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      src.buffer = b;
      src.playbackRate.value = 0.96 + Math.random() * 0.06;
      lp.type = 'lowpass';
      lp.frequency.value = Math.abs(lane) === 1 ? 4200 : 2600;
      g.gain.value = Math.abs(lane) === 1 ? 0.40 : 0.24;
      src.connect(lp).connect(g).connect(dest);
      src.start(t);
    } else {
      this._burstNoise(dest, t, 0.34, 820, 0.55, 0.24);
    }
  }

  playShot556({ hit = false, delaySec = 0.45, distM = 100, recoilIdx = 1.0, pos = null, steel = false } = {}) {
    this.ensureRunning();
    this.setTriggerTakeupSpeed(0);
    const out = this._oneShotPanner(pos);
    if (!out) return;
    const t = this.ctx.currentTime;
    const shotKey = (this._shotFlip++ & 1) ? 'ar15_556_shot_2' : 'ar15_556_shot_1';
    const shotBuf = this._foleyBuffers.get(shotKey) || this._foleyBuffers.get('ar15_556_shot_1') || this._foleyBuffers.get('ar15_556_shot_2');

    if (shotBuf) {
      const src = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      src.buffer = shotBuf;
      src.playbackRate.value = 0.985 + Math.random() * 0.03;
      g.gain.value = Math.min(1.05, 0.92 * Math.max(0.82, Math.min(1.18, recoilIdx)));
      src.connect(g).connect(out);
      src.start(t);

      // Outdoor desert berm/canyon return echo
      const echoSrc = this.ctx.createBufferSource();
      const lp = this.ctx.createBiquadFilter();
      const eg = this.ctx.createGain();
      echoSrc.buffer = shotBuf;
      lp.type = 'lowpass';
      lp.frequency.value = 920;
      eg.gain.value = 0.14;
      echoSrc.connect(lp).connect(eg).connect(this.masterGain);
      echoSrc.start(t + 1.65);
    } else {
      // Procedural 5.56 muzzle crack + low chest thump fallback
      this._burstNoise(out, t, 0.36, 1150, 0.65, 0.42 * Math.min(1.3, recoilIdx));
      this._modalBurst(out, t, [[138, 40, 0.38, 0.22]], 'triangle');
    }

    // Ejected brass clink
    const clinkDelay = 0.32 + Math.random() * 0.05;
    if (!this._playSample('brass_eject_clink', out, 0.24, 0.05, clinkDelay)) {
      this._modalBurst(out, t + clinkDelay, [[3520, 3520, 0.045, 0.09], [5240, 5240, 0.025, 0.09]], 'sine');
    }

    // Delayed target impact (AR500 steel ring or E/F silhouette thwack)
    if (hit) {
      const at = t + Math.max(0.03, delaySec);
      const near = Math.max(0.28, 1 - (distM - 50) / 360);
      if (steel) {
        for (const f of [1560, 2345, 3910]) {
          const osc = this.ctx.createOscillator();
          const pg = this.ctx.createGain();
          osc.type = f > 3000 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(f, at);
          osc.frequency.exponentialRampToValueAtTime(f * 0.985, at + 0.72);
          pg.gain.setValueAtTime(0.0001, at);
          pg.gain.linearRampToValueAtTime(0.11 * near, at + 0.006);
          pg.gain.exponentialRampToValueAtTime(0.0008, at + 0.76);
          osc.connect(pg).connect(this.masterGain);
          osc.start(at);
          osc.stop(at + 0.78);
        }
      } else {
        this._burstNoise(out, at, 0.09, 950 + near * 700, 0.9, 0.42 * near);
        this._modalBurst(out, at, [[distM > 180 ? 1180 : 1680, 920, 0.20 * near, 0.48]], 'sine');
      }
    }
  }

  // --- Pure Industrial Foley Methods (SCOPE.md Contract 5) ---

  playMagSeat(worksBool, pos = HALL_SPINE_POS.west) {
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample(worksBool ? 'mag_seat_click' : 'flat_stack_thud', out, worksBool ? 0.92 : 0.96, 0.03)) {
      return;
    }
    const t = this.ctx.currentTime;

    if (worksBool) {
      // Crisp positive metallic mag-catch CLICK (dual-detent transient + 3-mode hardened steel ring)
      this._burstNoise(out, t, 0.022, 4200, 2.8, 0.24);
      this._burstNoise(out, t + 0.038, 0.030, 2900, 2.5, 0.22);
      this._modalBurst(out, t, [
        [1480, 1180, 0.14, 0.045],
        [2860, 2420, 0.11, 0.052],
        [4620, 4180, 0.075, 0.060],
      ], 'sine');
      this._modalBurst(out, t + 0.038, [
        [2180, 1820, 0.16, 0.055],
        [4120, 3680, 0.12, 0.065],
        [6480, 5900, 0.08, 0.075],
      ], 'sine');
    } else {
      // Heavy dead-blow impact + dull stack bind modal knock + spring-bind shear noise
      this._burstNoise(out, t, 0.095, 740, 1.4, 0.24);
      this._modalBurst(out, t, [[118, 42, 0.30, 0.13]], 'triangle');
      this._modalBurst(out, t, [
        [340, 210, 0.12, 0.08],
        [610, 440, 0.08, 0.08],
      ], 'sine');
    }
  }

  // Thin compatibility delegates for CutawayPhysicsLab & ARLiveCycle3D
  playCutawayClick(worksBool, pos = HALL_SPINE_POS.west) {
    this.playMagSeat(Boolean(worksBool), pos);
  }

  // Igloo / Oryzo Swiss-watch crystalline micro-detent tick for scroll & peel scrubbing
  playScrollDetent(pitchScale = 1.0) {
    if (!this._isAudioReady() || !this.foleyEnabled || this.foleyVolume <= 0.01) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(3400 * pitchScale, t);
    o.frequency.exponentialRampToValueAtTime(1450 * pitchScale, t + 0.014);
    g.gain.setValueAtTime(0.045 * this.foleyVolume, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.016);
    o.connect(g);
    g.connect(this.masterGain);
    o.start(t);
    o.stop(t + 0.018);
  }

  playUiMicroTick() {
    this.playScrollDetent(1.22);
  }

  playGiantMagSeatClick(pos = HALL_SPINE_POS.west) {
    this.playMagSeat(true, pos);
  }

  playFcgPinClick(pos = HALL_SPINE_POS.west) {
    const out = this._oneShotPanner(pos);
    if (!out) return;
    const t = this.ctx.currentTime;
    this._burstNoise(out, t, 0.020, 3600, 3.0, 0.18);
    this._modalBurst(out, t, [
      [1920, 1480, 0.14, 0.045],
      [3890, 3420, 0.10, 0.045],
      [6150, 5680, 0.065, 0.045],
    ], 'sine');
  }

  playSearHammerSnap(pos = HALL_SPINE_POS.west) {
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample('sear_hammer_snap', out, 0.86, 0.03)) return;
    const t = this.ctx.currentTime;
    this._burstNoise(out, t, 0.032, 4400, 2.4, 0.26);
    this._modalBurst(out, t, [[780, 165, 0.24, 0.055]], 'triangle');
    this._modalBurst(out, t, [
      [2450, 1980, 0.14, 0.048],
      [4920, 4200, 0.09, 0.048],
    ], 'sine');
  }

  playBoltLockup(pos = HALL_SPINE_POS.west) {
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample('bolt_lug_lockup', out, 0.90, 0.03)) return;
    const t = this.ctx.currentTime;
    // Cam-pin track clack + 7-lug barrel-extension heavy steel lockup
    this._burstNoise(out, t, 0.024, 2400, 2.2, 0.20);
    this._modalBurst(out, t, [
      [1120, 680, 0.14, 0.045],
      [2680, 2140, 0.10, 0.050],
      [4450, 3920, 0.065, 0.055],
    ], 'sine');
    this._burstNoise(out, t + 0.032, 0.045, 1650, 1.9, 0.24);
    this._modalBurst(out, t + 0.032, [[480, 170, 0.22, 0.065]], 'triangle');
    this._modalBurst(out, t + 0.032, [
      [1640, 1280, 0.15, 0.060],
      [3420, 2950, 0.11, 0.065],
      [5610, 5020, 0.075, 0.070],
    ], 'sine');
  }

  playBrassEjectClink(pos = HALL_SPINE_POS.west) {
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample('brass_eject_clink', out, 0.84, 0.045)) return;
    const t = this.ctx.currentTime;
    // 2-bounce spun brass thin-shell modal ring
    this._modalBurst(out, t, [
      [3480, 3480, 0.14, 0.11],
      [5190, 5190, 0.11, 0.11],
      [7420, 7420, 0.075, 0.11],
      [9180, 9180, 0.050, 0.11],
    ], 'sine');
    this._modalBurst(out, t + 0.092, [
      [3480 * 1.018, 3480 * 1.018, 0.075, 0.085],
      [5190 * 1.018, 5190 * 1.018, 0.060, 0.085],
      [7420 * 1.018, 7420 * 1.018, 0.042, 0.085],
      [9180 * 1.018, 9180 * 1.018, 0.028, 0.085],
    ], 'sine');
  }

  playCncCutPulse(pos = HALL_SPINE_POS.e1) {
    const out = this._oneShotPanner(pos);
    if (!out) return;
    if (this._playSample('cnc_carbide_cut', out, 0.55, 0.04)) return;
    const t = this.ctx.currentTime;
    // 4-flute carbide end-mill tooth-pass chatter + 24 Hz flute-load LFO + swarf chip-shear
    this._burstNoise(out, t, 0.16, 3800, 2.1, 0.15);

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1450;
    flt.Q.value = 2.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.022);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 24.0;
    lfoGain.gain.value = 0.045;
    lfo.connect(lfoGain);
    lfoGain.connect(g.gain);

    const harmonics = [
      ['sawtooth', 680, 720, 650, 0.60],
      ['triangle', 1360, 1410, 1310, 0.40],
      ['triangle', 2040, 2100, 1980, 0.25],
    ];
    for (const [wType, f0, fMid, fEnd, hGain] of harmonics) {
      const o = this.ctx.createOscillator();
      const hg = this.ctx.createGain();
      o.type = wType;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.linearRampToValueAtTime(fMid, t + 0.08);
      o.frequency.linearRampToValueAtTime(fEnd, t + 0.17);
      hg.gain.value = hGain;
      o.connect(hg);
      hg.connect(flt);
      o.start(t);
      o.stop(t + 0.19);
    }

    flt.connect(g);
    g.connect(out);
    lfo.start(t);
    lfo.stop(t + 0.19);
  }

  playLaserScanChime(pos = HALL_SPINE_POS.e4) {
    const out = this._oneShotPanner(pos);
    if (!out) return;
    const t = this.ctx.currentTime;
    for (const [dtOff, f0, f1] of [[0.0, 1320, 1760], [0.075, 1760, 2240]]) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t + dtOff);
      o.frequency.exponentialRampToValueAtTime(f1, t + dtOff + 0.09);
      g.gain.setValueAtTime(0.001, t + dtOff);
      g.gain.linearRampToValueAtTime(0.11, t + dtOff + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + dtOff + 0.12);
      o.connect(g);
      g.connect(out);
      o.start(t + dtOff);
      o.stop(t + dtOff + 0.13);
    }
  }

  playHydraulicStake(pos = HALL_SPINE_POS.e3) {
    const out = this._oneShotPanner(pos);
    if (!out) return;
    const t = this.ctx.currentTime;
    // Hydraulic press impulse + crisp steel crimp + pneumatic bleed
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(108, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.13);
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + 0.16);

    this._burstNoise(out, t + 0.02, 0.04, 1750, 2.2, 0.20);
    this._burstNoise(out, t + 0.10, 0.14, 3400, 1.2, 0.12);
  }

  playAfterburnerBoost(pos = null) {
    const out = this._oneShotPanner(pos);
    if (!out) return;
    const t = this.ctx.currentTime;

    // Sub-turbine plasma spool + twin-nacelle shock-diamond roar (peak-limited, crisp decay)
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(92, t);
    sub.frequency.exponentialRampToValueAtTime(248, t + 0.22);
    sub.frequency.exponentialRampToValueAtTime(135, t + 0.52);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, t);
    lp.frequency.exponentialRampToValueAtTime(1450, t + 0.20);
    subG.gain.setValueAtTime(0.001, t);
    subG.gain.linearRampToValueAtTime(0.16, t + 0.035);
    subG.gain.exponentialRampToValueAtTime(0.001, t + 0.54);
    sub.connect(lp);
    lp.connect(subG);
    subG.connect(out);
    sub.start(t);
    sub.stop(t + 0.56);

    // High-harmonic ion turbine whine
    const whine = this.ctx.createOscillator();
    const whineG = this.ctx.createGain();
    whine.type = 'sine';
    whine.frequency.setValueAtTime(520, t);
    whine.frequency.exponentialRampToValueAtTime(1380, t + 0.26);
    whineG.gain.setValueAtTime(0.001, t);
    whineG.gain.linearRampToValueAtTime(0.075, t + 0.04);
    whineG.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    whine.connect(whineG);
    whineG.connect(out);
    whine.start(t);
    whine.stop(t + 0.44);

    // Filtered plasma jet rush
    this._burstNoise(out, t, 0.44, 1280, 1.35, 0.22);
    this._burstNoise(out, t + 0.04, 0.32, 3100, 1.8, 0.12);
  }

  playBarrelRollWhir(pos = null) {
    const out = this._oneShotPanner(pos);
    if (!out) return;
    const t = this.ctx.currentTime;

    // Vectored nacelle servo pitch-chirp + aerodynamic slipstream whoosh
    const srv = this.ctx.createOscillator();
    const srvG = this.ctx.createGain();
    srv.type = 'triangle';
    srv.frequency.setValueAtTime(360, t);
    srv.frequency.exponentialRampToValueAtTime(860, t + 0.16);
    srv.frequency.exponentialRampToValueAtTime(490, t + 0.36);
    srvG.gain.setValueAtTime(0.001, t);
    srvG.gain.linearRampToValueAtTime(0.10, t + 0.025);
    srvG.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    srv.connect(srvG);
    srvG.connect(out);
    srv.start(t);
    srv.stop(t + 0.40);

    this._burstNoise(out, t + 0.02, 0.34, 1950, 1.9, 0.14);
  }

  playCommsChirp() {
    if (!this._isAudioReady() || !this.foleyEnabled || this.foleyVolume <= 0.01) return;
    const t = this.ctx.currentTime;
    for (const [dtOff, freq] of [[0.0, 1480], [0.036, 1960]]) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t + dtOff);
      g.gain.setValueAtTime(0.038 * this.foleyVolume, t + dtOff);
      g.gain.exponentialRampToValueAtTime(0.0006, t + dtOff + 0.030);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(t + dtOff);
      o.stop(t + dtOff + 0.034);
    }
  }

  _triggerShowcaseCue(key, fn) {
    if (this._firedCues.has(key)) return;
    this._firedCues.add(key);
    fn();
  }

  _sync6ActFoley(tSec) {
    if (tSec < this._lastShowcaseTime - 0.05) {
      this._firedCues.clear();
    }
    this._lastShowcaseTime = tSec;

    // Act 1 (0.0 - 5.2s): Engraved Ballistics & Macro
    if (tSec >= 1.6 && tSec < 1.8) this._triggerShowcaseCue('a1_scan1', () => this.playLaserScanChime(HALL_SPINE_POS.west));
    if (tSec >= 3.6 && tSec < 3.8) this._triggerShowcaseCue('a1_scan2', () => this.playLaserScanChime(HALL_SPINE_POS.west));

    // Act 2 (5.2 - 9.2s): FCG Pin Insertion & 8 Cycles
    if (tSec >= 5.5 && tSec < 5.7) this._triggerShowcaseCue('a2_pin1', () => this.playFcgPinClick(HALL_SPINE_POS.west));
    if (tSec >= 6.0 && tSec < 6.2) this._triggerShowcaseCue('a2_pin2', () => this.playFcgPinClick(HALL_SPINE_POS.west));
    if (tSec >= 6.5 && tSec < 6.7) this._triggerShowcaseCue('a2_pin3', () => this.playFcgPinClick(HALL_SPINE_POS.west));
    if (tSec >= 7.45 && tSec < 7.65) this._triggerShowcaseCue('a2_lock', () => this.playBoltLockup(HALL_SPINE_POS.west));
    if (tSec >= 7.72 && tSec < 7.92) this._triggerShowcaseCue('a2_sear', () => this.playSearHammerSnap(HALL_SPINE_POS.west));
    if (tSec >= 8.6 && tSec < 8.8) this._triggerShowcaseCue('a2_brass', () => this.playBrassEjectClink(HALL_SPINE_POS.west));

    // Act 3 (9.2 - 16.5s): Pre-Cut Differential Mag Compatibility (4 x 1.825s aligned to visual seat/bind)
    // Visual thresholds: usgi_28 seat @ mt=0.42 (9.9665s); bind impact @ mt=0.4056 (11.7652s, 13.5902s, 15.4152s)
    if (tSec >= 9.967 && tSec < 10.17) this._triggerShowcaseCue('a3_m0_ok', () => this.playMagSeat(true, HALL_SPINE_POS.west));
    if (tSec >= 10.35 && tSec < 10.55) this._triggerShowcaseCue('a3_m0_cyc', () => this.playBoltLockup(HALL_SPINE_POS.west));
    if (tSec >= 11.766 && tSec < 11.97) this._triggerShowcaseCue('a3_m1_fail', () => this.playMagSeat(false, HALL_SPINE_POS.west));
    if (tSec >= 13.591 && tSec < 13.79) this._triggerShowcaseCue('a3_m2_fail', () => this.playMagSeat(false, HALL_SPINE_POS.west));
    if (tSec >= 15.416 && tSec < 15.62) this._triggerShowcaseCue('a3_m3_fail', () => this.playMagSeat(false, HALL_SPINE_POS.west));

    // Act 4 (16.5 - 23.5s): 5-Axis CNC Dual-Relief Cut (16.5..19.2s) & Post-Cut Cycling (4 x 1.075s in 19.2..23.5s)
    if (tSec >= 16.8 && tSec < 17.0) this._triggerShowcaseCue('a4_cnc1', () => this.playCncCutPulse(HALL_SPINE_POS.west));
    if (tSec >= 17.5 && tSec < 17.7) this._triggerShowcaseCue('a4_cnc2', () => this.playCncCutPulse(HALL_SPINE_POS.west));
    if (tSec >= 18.2 && tSec < 18.4) this._triggerShowcaseCue('a4_cnc3', () => this.playCncCutPulse(HALL_SPINE_POS.west));
    // Visual seat @ mt=0.42 in each 1.075s segment starting strictly at 19.2s: 19.6515s, 20.7265s, 21.8015s, 22.8765s
    if (tSec >= 19.652 && tSec < 19.85) this._triggerShowcaseCue('a4_m0', () => this.playMagSeat(true, HALL_SPINE_POS.west));
    if (tSec >= 20.727 && tSec < 20.93) this._triggerShowcaseCue('a4_m1', () => this.playMagSeat(true, HALL_SPINE_POS.west));
    if (tSec >= 21.802 && tSec < 22.00) this._triggerShowcaseCue('a4_m2', () => this.playMagSeat(true, HALL_SPINE_POS.west));
    if (tSec >= 22.877 && tSec < 23.08) this._triggerShowcaseCue('a4_m3', () => this.playMagSeat(true, HALL_SPINE_POS.west));
    if (tSec >= 23.12 && tSec < 23.32) this._triggerShowcaseCue('a4_eject', () => this.playBrassEjectClink(HALL_SPINE_POS.west));

    // Act 5 (23.5 - 31.5s): East Spine Living Automation (Cells E1-E4)
    if (tSec >= 24.2 && tSec < 24.4) this._triggerShowcaseCue('a5_e1a', () => this.playCncCutPulse(HALL_SPINE_POS.e1));
    if (tSec >= 25.0 && tSec < 25.2) this._triggerShowcaseCue('a5_e1b', () => this.playCncCutPulse(HALL_SPINE_POS.e1));
    if (tSec >= 26.2 && tSec < 26.4) this._triggerShowcaseCue('a5_e2a', () => this.playFcgPinClick(HALL_SPINE_POS.e2));
    if (tSec >= 27.0 && tSec < 27.2) this._triggerShowcaseCue('a5_e2b', () => this.playFcgPinClick(HALL_SPINE_POS.e2));
    if (tSec >= 28.0 && tSec < 28.2) this._triggerShowcaseCue('a5_e3a', () => this.playHydraulicStake(HALL_SPINE_POS.e3));
    if (tSec >= 28.8 && tSec < 29.0) this._triggerShowcaseCue('a5_e3b', () => this.playLaserScanChime(HALL_SPINE_POS.e3));
    if (tSec >= 29.8 && tSec < 30.0) this._triggerShowcaseCue('a5_e4a', () => this.playLaserScanChime(HALL_SPINE_POS.e4));
    if (tSec >= 30.6 && tSec < 30.8) this._triggerShowcaseCue('a5_e4b', () => this.playBoltLockup(HALL_SPINE_POS.e4));

    // Act 6 (31.5 - 38.0s): Full Two-Spine Precision Hall Finale
    if (tSec >= 32.2 && tSec < 32.4) this._triggerShowcaseCue('a6_c1', () => this.playCncCutPulse(HALL_SPINE_POS.e1));
    if (tSec >= 33.8 && tSec < 34.0) this._triggerShowcaseCue('a6_c2', () => this.playBoltLockup(HALL_SPINE_POS.west));
    if (tSec >= 35.4 && tSec < 35.6) this._triggerShowcaseCue('a6_c3', () => this.playHydraulicStake(HALL_SPINE_POS.e3));
    if (tSec >= 36.8 && tSec < 37.0) this._triggerShowcaseCue('a6_c4', () => this.playLaserScanChime(HALL_SPINE_POS.e4));
  }

  update(dt, elapsed, listenerPos = null, state = null) {
    const safeDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const safeElapsed = Number(elapsed) || 0;
    if (listenerPos) {
      this._lastListenerPos = {
        x: listenerPos.x || 0,
        y: listenerPos.y || 1.6,
        z: listenerPos.z || 0,
      };
    }

    // Determine current Act & spatial acoustic zone for HUD telemetry
    const tRef = (state && typeof state.showcaseTime === 'number') ? state.showcaseTime : (safeElapsed % 38.0);
    const act = tRef < 5.2 ? 1 : tRef < 9.2 ? 2 : tRef < 16.5 ? 3 : tRef < 23.5 ? 4 : tRef < 31.5 ? 5 : 6;
    this.acousticState.activeAct = act;
    const wetPct = Math.round((this.reverbEnabled ? this.reverbWet : 0) * 100);
    this.acousticState.reverbWet = this.reverbEnabled ? this.reverbWet : 0.0;

    let zoneKey = 'obsidian_hall';
    let zoneName = 'OBSIDIAN HALL AISLE';
    if (this._lastListenerPos) {
      const lp = this._lastListenerPos;
      const zones = [
        ['west_spine', 'WEST PROVING SPINE', HALL_SPINE_POS.west, 4.8],
        ['east_e1', 'EAST CELL E1 · 5-AXIS CNC', HALL_SPINE_POS.e1, 4.2],
        ['east_e2', 'EAST CELL E2 · ROBOTICS/FCG', HALL_SPINE_POS.e2, 4.2],
        ['east_e3', 'EAST CELL E3 · STAKING/LASER', HALL_SPINE_POS.e3, 4.2],
        ['east_e4', 'EAST CELL E4 · LASER CMM', HALL_SPINE_POS.e4, 4.2],
      ];
      let bestDist = Infinity;
      for (const [zk, zn, zp, rad] of zones) {
        const d = Math.hypot(lp.x - zp.x, lp.y - zp.y, lp.z - zp.z);
        if (d < rad && d < bestDist) {
          bestDist = d;
          zoneKey = zk;
          zoneName = zn;
        }
      }
    }
    this.acousticState.zoneKey = zoneKey;
    this.acousticState.zoneLabel = `${zoneName} (HRTF • ${wetPct}% HALL IR)`;

    // Decay transient foley VU boost and update 6-bar VU meter scaled by active mixer state
    this._vuFoleyBoost = Math.max(0, this._vuFoleyBoost - safeDt * 3.0);
    const pulse = 0.5 + 0.5 * Math.sin(safeElapsed * 4.2);
    const masterScale = this.muted ? 0.04 : (0.18 + 0.82 * this.masterVolume);
    const ambFactor = this.ambientEnabled ? (0.35 + 0.65 * this.ambientVolume) : 0.15;
    const foleyBoost = this.foleyEnabled ? this._vuFoleyBoost * this.foleyVolume : 0.0;
    for (let i = 0; i < 6; i++) {
      const base = (0.24 + 0.38 * pulse) * (0.65 + 0.35 * Math.sin(safeElapsed * 3.1 + i * 1.1)) * ambFactor;
      const barBoost = foleyBoost * (0.7 + 0.3 * Math.cos(i * 0.9 + safeElapsed * 12));
      this.vuLevels[i] = Math.max(0.05, Math.min(0.98, base * masterScale + barBoost * masterScale));
    }

    if (!this._isAudioReady()) return;

    // Update WebAudio listener position & orientation safely
    if (listenerPos) {
      const now = this.ctx.currentTime;
      const l = this.ctx.listener;
      const px = listenerPos.x || 0;
      const py = listenerPos.y || 1.6;
      const pz = listenerPos.z || 0;
      const fwd = state?.forward || { x: 0, y: 0, z: -1 };
      const up = state?.up || { x: 0, y: 1, z: 0 };

      if (l.positionX) {
        l.positionX.setTargetAtTime(px, now, 0.03);
        l.positionY.setTargetAtTime(py, now, 0.03);
        l.positionZ.setTargetAtTime(pz, now, 0.03);
        l.forwardX.setTargetAtTime(fwd.x, now, 0.03);
        l.forwardY.setTargetAtTime(fwd.y, now, 0.03);
        l.forwardZ.setTargetAtTime(fwd.z, now, 0.03);
        l.upX.setTargetAtTime(up.x, now, 0.03);
        l.upY.setTargetAtTime(up.y, now, 0.03);
        l.upZ.setTargetAtTime(up.z, now, 0.03);
      } else if (typeof l.setPosition === 'function') {
        l.setPosition(px, py, pz);
        l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
      }
    }

    // Synchronized 6-Act Foley
    if (state && state.showcaseActive && typeof state.showcaseTime === 'number') {
      this._sync6ActFoley(state.showcaseTime);
      if (typeof state.cycleIdx === 'number') this._lastStateSnapshot.cycleIdx = state.cycleIdx;
      if (state.magCompatStatus !== undefined) this._lastStateSnapshot.magCompatStatus = state.magCompatStatus;
      if (typeof state.fcgPinsSeated === 'boolean') this._lastStateSnapshot.fcgPinsSeated = state.fcgPinsSeated;
      return;
    }

    // Free-Roam State Edge Triggers (ARLiveCycle3D owns mag_test playMagSeat, sear snap, and brass clink)
    if (state) {
      const modeNow = state.arMode || 'cycle';
      const prevMode = this._lastStateSnapshot.arMode;
      this._lastStateSnapshot.arMode = modeNow;

      if (typeof state.cycleIdx === 'number' && state.cycleIdx !== this._lastStateSnapshot.cycleIdx) {
        this._lastStateSnapshot.cycleIdx = state.cycleIdx;
        // Only fire lockup clack when actively cycling - never when entering closed-bolt mag_test/cnc_cut!
        if (state.cycleIdx === 2 && modeNow === 'cycle' && prevMode === 'cycle') {
          this.playBoltLockup(HALL_SPINE_POS.west);
        }
      }
      // Interactive CNC Dual-Relief Cut loop (0.45s cadence)
      if (modeNow === 'cnc_cut') {
        this._cncLoopTimer += safeDt;
        if (this._cncLoopTimer >= 0.45) {
          this._cncLoopTimer = 0;
          this.playCncCutPulse(HALL_SPINE_POS.west);
        }
      } else {
        this._cncLoopTimer = 0.40;
      }
      if (state.magCompatStatus !== undefined && state.magCompatStatus !== this._lastStateSnapshot.magCompatStatus) {
        this._lastStateSnapshot.magCompatStatus = state.magCompatStatus;
      }
      if (typeof state.fcgPinsSeated === 'boolean' && state.fcgPinsSeated !== this._lastStateSnapshot.fcgPinsSeated) {
        const prev = this._lastStateSnapshot.fcgPinsSeated;
        this._lastStateSnapshot.fcgPinsSeated = state.fcgPinsSeated;
        if (prev !== null && state.fcgPinsSeated) {
          this.playFcgPinClick(HALL_SPINE_POS.west);
        }
      }
    }

    // Subtle periodic East Spine industrial cadence in free roam
    this._freeRoamPulseTimer += safeDt;
    if (this._freeRoamPulseTimer >= 2.2) {
      this._freeRoamPulseTimer = 0;
      const step = Math.floor(safeElapsed / 2.2) % 4;
      if (step === 0) this.playCncCutPulse(HALL_SPINE_POS.e1);
      else if (step === 1) this.playFcgPinClick(HALL_SPINE_POS.e2);
      else if (step === 2) this.playHydraulicStake(HALL_SPINE_POS.e3);
      else this.playLaserScanChime(HALL_SPINE_POS.e4);
    }
  }

  // Compatibility wrapper matching legacy (pos, forward, up, _, elapsedSec) signature if called directly
  updateListener(pos, forward, up, _unused = false, elapsedSec = 0) {
    this.update(0.016, elapsedSec, pos, { forward, up });
  }

  getAcousticState() {
    return this.acousticState;
  }
}
