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
    this.reverbEnvironment = 'indoor_bay';
    this._irCache = new Map();
    this.scheduledImpacts = [];
    this.lastShotTelemetry = null;
    this.acousticState = {
      cutoffHz: 18000,
      reverbWet: 0.24,
      reverbPreset: 'indoor_bay',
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
      case 'turret_click':
        this.playTurretClick('up', 0.5);
        break;
      case 'brass_concrete':
        this.playBrassConcreteClink({ clockHours: 3.5, delaySec: 0.02 });
        break;
      case 'steel_ping_300m':
        this.scheduleDownrangeImpact({ hit: true, steel: true, distanceM: 300, tofSec: 0.375 });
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

  _createIndoorConcreteBayImpulse(seconds = 0.78) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(2, len, sr);
    // Tight parallel concrete bay wall & overhead ballistic baffle early slap reflections
    const slapTapsMs = [7.5, 14.2, 22.8, 34.5, 49.0, 68.0];
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let tIdx = 0; tIdx < slapTapsMs.length; tIdx++) {
        const tapMs = slapTapsMs[tIdx] + ch * 2.1;
        const idx = Math.min(len - 1, Math.floor((tapMs / 1000) * sr));
        const pol = ((tIdx + ch) & 1) ? -1 : 1;
        data[idx] += pol * 0.44 * Math.exp(-tapMs / 64);
      }
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const env = Math.pow(1 - u, 4.2) * 0.24;
        const white = Math.random() * 2 - 1;
        lp = lp * 0.58 + white * 0.42;
        data[i] += lp * env;
      }
    }
    return buf;
  }

  _createSonoranCanyonImpulse(seconds = 1.15) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(2, len, sr);
    // Open desert air gap -> staggered Maricopa berm, arroyo & distant mesa cliff reflections (~1.15s tail)
    const canyonEchoesMs = [
      [58, 0.26],
      [126, 0.22],
      [218, 0.19],
      [345, 0.16],
      [515, 0.13],
      [730, 0.09],
      [955, 0.055],
    ];
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let k = 0; k < canyonEchoesMs.length; k++) {
        const [baseMs, gain] = canyonEchoesMs[k];
        const tapMs = baseMs + (ch === 0 ? -4.5 : 6.5) * ((k % 2) ? 1 : -1);
        const centerIdx = Math.min(len - 1, Math.max(0, Math.floor((tapMs / 1000) * sr)));
        // Smear discrete canyon cliff bounce over ~6ms so gunshots bloom naturally instead of metallic comb-filtering
        const spread = Math.max(8, Math.floor(0.006 * sr));
        for (let j = -spread; j <= spread; j++) {
          const idx = centerIdx + j;
          if (idx >= 0 && idx < len) {
            const w = Math.cos((j / spread) * Math.PI * 0.5);
            data[idx] += (Math.random() * 2 - 1) * gain * w * 0.42;
          }
        }
      }
      let lp = 0;
      const preDelaySamples = Math.floor(0.044 * sr);
      for (let i = preDelaySamples; i < len; i++) {
        const u = (i - preDelaySamples) / Math.max(1, len - preDelaySamples);
        const attack = Math.min(1.0, u / 0.08);
        const env = attack * Math.pow(1 - u, 2.25) * 0.22;
        const white = Math.random() * 2 - 1;
        // Warm atmospheric high-frequency air absorption over Sonoran desert valley
        lp = lp * 0.84 + white * 0.16;
        data[i] += lp * env;
      }
    }
    return buf;
  }

  _getOrCreateImpulseBuffer(envKey) {
    if (!this.ctx) return null;
    const key = envKey === 'sonoran_canyon' || envKey === 'indoor_bay' ? envKey : 'obsidian_hall';
    if (this._irCache.has(key)) return this._irCache.get(key);
    let buf = null;
    if (key === 'sonoran_canyon') buf = this._createSonoranCanyonImpulse(1.15);
    else if (key === 'indoor_bay') buf = this._createIndoorConcreteBayImpulse(0.78);
    else buf = this._createIndustrialHallImpulse(1.95);
    this._irCache.set(key, buf);
    return buf;
  }

  setReverbEnvironment(envKey = 'sonoran_canyon') {
    const key = (envKey === 'sonoran_canyon' || envKey === 'indoor_bay' || envKey === 'obsidian_hall')
      ? envKey
      : 'sonoran_canyon';
    this.reverbEnvironment = key;
    this.acousticState.reverbPreset = key;
    if (key === 'sonoran_canyon') {
      this.reverbWet = 0.32;
    } else if (key === 'indoor_bay') {
      this.reverbWet = 0.24;
    } else {
      this.reverbWet = 0.24;
    }
    if (this.ctx && this.reverbConvolver) {
      const ir = this._getOrCreateImpulseBuffer(key);
      if (ir) this.reverbConvolver.buffer = ir;
      this._syncReverbBus();
    }
    this._onMixerChange?.(this.getMixerState());
    return this.reverbEnvironment;
  }

  getReverbEnvironment() {
    return this.reverbEnvironment;
  }

  _setupPositionalIndustrialBuses() {
    // Acoustic ConvolverNode Reverb Bus (supports obsidian_hall, indoor_bay concrete slap & sonoran_canyon 1.15s tail)
    this.reverbConvolver = this.ctx.createConvolver();
    this.convolver = this.reverbConvolver;
    this.reverbConvolver.buffer = this._getOrCreateImpulseBuffer(this.reverbEnvironment || 'obsidian_hall');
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

  playShot556({
    hit = false,
    delaySec = 0.45,
    distM = 100,
    recoilIdx = 1.0,
    pos = null,
    steel = false,
    suppressed = false,
    overpressureMult = 1.0,
    acousticImpulseDb = null,
  } = {}) {
    const isSuppressed = Boolean(suppressed);
    const opMult = Number.isFinite(Number(overpressureMult)) ? Number(overpressureMult) : (isSuppressed ? 0.35 : 1.0);
    const db = Number.isFinite(Number(acousticImpulseDb)) ? Number(acousticImpulseDb) : (isSuppressed ? 136 : (opMult > 1.25 ? 168 : 164));
    const baseGain = isSuppressed
      ? 0.36
      : Math.min(1.12, (opMult > 1.25 ? 1.04 : 0.92) * Math.max(0.82, Math.min(1.18, recoilIdx)));
    const lowpassHz = isSuppressed ? 1650 : (opMult > 1.25 ? 14000 : 9500);

    this.lastShotTelemetry = {
      suppressed: isSuppressed,
      overpressureMult: Number(opMult.toFixed(2)),
      acousticImpulseDb: db,
      gainApplied: Number(baseGain.toFixed(3)),
      lowpassHz,
      timestampMs: typeof performance !== 'undefined' ? Number(performance.now().toFixed(1)) : Date.now(),
    };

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
      src.playbackRate.value = isSuppressed ? (1.06 + Math.random() * 0.04) : (0.985 + Math.random() * 0.03);
      g.gain.value = baseGain;

      // Subtle pre-limiter soft-clip WaveShaperNode for crisp supersonic transient punch
      if (!this._shotSoftClipCurve) {
        const n = 256;
        const curve = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const x = (i * 2) / (n - 1) - 1;
          curve[i] = Math.tanh(x * 1.45) / Math.tanh(1.45);
        }
        this._shotSoftClipCurve = curve;
      }
      const shaper = this.ctx.createWaveShaper();
      shaper.curve = this._shotSoftClipCurve;
      shaper.oversample = '2x';

      if (isSuppressed) {
        // Muffled QD 5.56 baffle-stack signature: roll off harsh uncorked muzzle crack & add gas-stack hiss + BCG clack
        const suppLp = this.ctx.createBiquadFilter();
        suppLp.type = 'lowpass';
        suppLp.frequency.setValueAtTime(lowpassHz, t);
        suppLp.Q.value = 0.85;
        src.connect(suppLp).connect(shaper).connect(g).connect(out);
        this._burstNoise(out, t, 0.095, 2250, 1.8, 0.16);
        this._modalBurst(out, t + 0.012, [[1920, 1280, 0.11, 0.042], [3120, 2450, 0.075, 0.038]], 'triangle');
      } else {
        src.connect(shaper).connect(g).connect(out);
        if (opMult > 1.25) {
          // 3-Chamber Muzzle Brake concussive side-port bark
          this._burstNoise(out, t, 0.055, 2850, 0.9, 0.24);
        }
      }
      src.start(t);

      // Outdoor desert berm/canyon return echo (heavily attenuated when suppressed!)
      const echoSrc = this.ctx.createBufferSource();
      const lp = this.ctx.createBiquadFilter();
      const eg = this.ctx.createGain();
      echoSrc.buffer = shotBuf;
      lp.type = 'lowpass';
      lp.frequency.value = isSuppressed ? 620 : 920;
      eg.gain.value = isSuppressed ? 0.035 : (opMult > 1.25 ? 0.20 : 0.14);
      echoSrc.connect(lp).connect(eg).connect(this.masterGain);
      echoSrc.start(t + 1.65);
    } else if (isSuppressed) {
      // Procedural suppressed 5.56 baffle puff + crisp action clack
      this._burstNoise(out, t, 0.11, 1450, 1.4, 0.18);
      this._modalBurst(out, t, [[125, 58, 0.16, 0.11], [2180, 1420, 0.09, 0.045]], 'triangle');
    } else {
      // Procedural 5.56 muzzle crack + low chest thump fallback
      this._burstNoise(out, t, 0.36, opMult > 1.25 ? 1480 : 1150, 0.65, (opMult > 1.25 ? 0.48 : 0.42) * Math.min(1.3, recoilIdx));
      this._modalBurst(out, t, [[138, 40, 0.38, 0.22]], 'triangle');
    }

    // +34ms AR-15 receiver-extension helical buffer-spring metallic scrape ("sproing") right at shooter's cheekweld!
    this._burstNoise(out, t + 0.034, 0.068, 2650, 3.6, 0.075);
    this._modalBurst(
      out,
      t + 0.034,
      [
        [1190, 945, 0.068, 0.11],
        [1820, 1510, 0.052, 0.095],
        [2640, 2210, 0.036, 0.08],
      ],
      'sine'
    );

    // +68ms 7-lug bolt-to-barrel-extension steel lockup clack on carrier return!
    if (!this._playSample('bolt_lug_lockup', out, 0.46, 0.03, 0.068)) {
      this._burstNoise(out, t + 0.068, 0.022, 2480, 2.4, 0.14);
      this._modalBurst(out, t + 0.068, [[2150, 1680, 0.09, 0.04], [3380, 2760, 0.06, 0.032]], 'triangle');
    }

    // Ejected brass clink
    const clinkDelay = 0.32 + Math.random() * 0.05;
    if (!this._playSample('brass_eject_clink', out, 0.24, 0.05, clinkDelay)) {
      this._modalBurst(out, t + clinkDelay, [[3520, 3520, 0.045, 0.09], [5240, 5240, 0.025, 0.09]], 'sine');
    }

    // Delayed target impact (AR500 steel ring or E/F silhouette thwack)
    if (hit) {
      this.scheduleDownrangeImpact({
        hit: true,
        steel,
        distanceM: distM,
        tofSec: Math.max(0, delaySec - distM / 343.0),
      });
    }
  }

  // Speed-of-sound acoustic return scheduler: delays downrange AR500 steel PING! or caliche dirt THUMP
  // by projectile time-of-flight + distance_m / 343.0 seconds (~0.875s acoustic return from 300m!).
  scheduleImpactSound(opts = {}) {
    return this.scheduleDownrangeImpact(opts);
  }

  playDelayedImpact(opts = {}) {
    return this.scheduleDownrangeImpact(opts);
  }

  scheduleDownrangeImpact({ hit = false, steel = true, distanceM = 100, tofSec = 0, pan = 0, energyRatio = 1.0 } = {}) {
    const distM = Math.max(1, Number(distanceM) || 100);
    const flightSec = Math.max(0, Number(tofSec) || 0);
    const acousticDelaySec = Number((distM / 343.0).toFixed(4));
    const totalDelaySec = Number((flightSec + acousticDelaySec).toFixed(4));
    const evt = {
      kind: hit ? (steel ? 'steel_ping' : 'paper_thwack') : 'caliche_dirt_thump',
      hit: Boolean(hit),
      steel: Boolean(steel),
      distanceM: Number(distM.toFixed(1)),
      tofSec: flightSec,
      acousticDelaySec,
      totalDelaySec,
      scheduledAtMs: typeof performance !== 'undefined' ? Number(performance.now().toFixed(1)) : Date.now(),
    };
    this.scheduledImpacts.push(evt);
    if (this.scheduledImpacts.length > 64) this.scheduledImpacts.shift();

    this.ensureRunning();
    if (!this._isAudioReady() || !this.foleyEnabled || this.foleyVolume <= 0.005) {
      return evt;
    }

    const t = this.ctx.currentTime;
    const at = t + Math.max(0.02, totalDelaySec);
    const distAtten = Math.max(0.24, 1.0 - (distM - 25) / 420);
    const eScale = Math.max(0.55, Math.min(1.35, Number(energyRatio) || 1.0));

    let dest = this.foleyMasterGain || this.masterGain;
    if (pan && this.ctx.createStereoPanner) {
      const sp = this.ctx.createStereoPanner();
      sp.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      sp.connect(dest);
      dest = sp;
    }

    // Air high-frequency absorption filter so 300m steel rings warm & distant while 25m steel pings bright
    const airLp = this.ctx.createBiquadFilter();
    airLp.type = 'lowpass';
    airLp.frequency.setValueAtTime(Math.max(2100, 9800 - distM * 22), at);
    airLp.connect(dest);

    if (hit && steel) {
      // Crisp metallic 5.56 copper-jacket spall transient on AR500 face
      this._burstNoise(airLp, at, 0.028, 3600, 2.2, 0.22 * distAtten * eScale);
      // Multi-mode hardened AR500 plate bell partials + chain hanger clink
      const modes = [
        [1548, 1528, 0.16, 0.86],
        [2324, 2296, 0.13, 0.78],
        [3418, 3385, 0.085, 0.64],
        [3916, 3882, 0.095, 0.72],
        [5290, 5240, 0.055, 0.48],
      ];
      for (const [f0, f1, amp, decay] of modes) {
        const osc = this.ctx.createOscillator();
        const pg = this.ctx.createGain();
        osc.type = f0 > 3200 ? 'sine' : 'triangle';
        const jitter = 0.992 + Math.random() * 0.016;
        osc.frequency.setValueAtTime(f0 * jitter, at);
        osc.frequency.exponentialRampToValueAtTime(f1 * jitter, at + decay);
        pg.gain.setValueAtTime(0.0001, at);
        pg.gain.linearRampToValueAtTime(amp * distAtten * eScale, at + 0.004);
        pg.gain.exponentialRampToValueAtTime(0.0006, at + decay);
        osc.connect(pg).connect(airLp);
        osc.start(at);
        osc.stop(at + decay + 0.02);
      }
    } else if (hit) {
      // Cardboard/paper backer punch
      this._burstNoise(airLp, at, 0.065, 1180, 1.1, 0.30 * distAtten);
      this._modalBurst(airLp, at, [[220, 78, 0.18 * distAtten, 0.12]], 'triangle');
    } else {
      // Caliche desert dirt berm thump + dry gravel spray delayed by speed of sound
      this._modalBurst(airLp, at, [[98, 36, 0.28 * distAtten * eScale, 0.19], [186, 68, 0.14 * distAtten, 0.14]], 'triangle');
      this._burstNoise(airLp, at + 0.008, 0.16, 680, 0.85, 0.22 * distAtten * eScale);
      this._burstNoise(airLp, at + 0.035, 0.22, 1850, 1.4, 0.09 * distAtten);
    }
    return evt;
  }

  // Crisp tactile machined scope turret 0.5 MOA detent click
  playTurretClick(direction = 'up', _clickMoa = 0.5) {
    try { navigator.vibrate?.(6); } catch (_) {}
    this.ensureRunning();
    if (!this._isAudioReady() || !this.foleyEnabled || this.foleyVolume <= 0.01) return;
    const t = this.ctx.currentTime;
    const out = this.foleyMasterGain || this.masterGain;
    const pitchMap = { up: 1.04, down: 0.96, left: 1.01, right: 0.99 };
    const pMult = pitchMap[direction] || 1.0;

    // Spring-loaded brass/steel ball-detent snap inside knurled anodized turret cap
    this._burstNoise(out, t, 0.012, 4600 * pMult, 3.4, 0.16);
    this._modalBurst(out, t, [
      [3280 * pMult, 2140 * pMult, 0.17, 0.019],
      [5120 * pMult, 4680 * pMult, 0.11, 0.016],
      [1420 * pMult, 960 * pMult, 0.09, 0.022],
    ], 'triangle');
  }

  // Multi-bounce 5.56 brass casing clinking & skittering on concrete firing pad along ejection clock
  playBrassConcreteClink({ clockHours = 3.75, delaySec = 0.34, bounces = 3 } = {}) {
    this.ensureRunning();
    if (!this._isAudioReady() || !this.foleyEnabled || this.foleyVolume <= 0.01) return;
    const theta = (clockHours / 12.0) * Math.PI * 2;
    const pan = Math.max(-0.8, Math.min(0.85, Math.sin(theta) * 0.68));
    let dest = this.foleyMasterGain || this.masterGain;
    if (this.ctx.createStereoPanner) {
      const sp = this.ctx.createStereoPanner();
      sp.pan.value = pan;
      sp.connect(dest);
      dest = sp;
    }

    const baseDelay = Math.max(0.02, delaySec);
    if (this._playSample('brass_eject_clink', dest, 0.52, 0.05, baseDelay)) {
      // Layer crisp secondary concrete skitter clink
      const t2 = this.ctx.currentTime + baseDelay + 0.14;
      this._modalBurst(dest, t2, [[3640, 3610, 0.065, 0.075], [5420, 5380, 0.045, 0.070], [7680, 7600, 0.030, 0.065]], 'sine');
      return;
    }

    const t0 = this.ctx.currentTime + baseDelay;
    const offsets = [0.0, 0.115, 0.205].slice(0, Math.max(1, bounces));
    offsets.forEach((off, idx) => {
      const att = Math.pow(0.56, idx);
      const pShift = 1.0 + idx * 0.022 + (Math.random() - 0.5) * 0.02;
      this._burstNoise(dest, t0 + off, 0.010, 5200, 3.0, 0.06 * att);
      this._modalBurst(dest, t0 + off, [
        [3510 * pShift, 3490 * pShift, 0.13 * att, 0.095],
        [5240 * pShift, 5210 * pShift, 0.095 * att, 0.090],
        [7460 * pShift, 7420 * pShift, 0.065 * att, 0.080],
        [9240 * pShift, 9180 * pShift, 0.042 * att, 0.070],
      ], 'sine');
    });
  }

  // Felt shoulder-stock buffer bottom-out thump + action-spring resonance driven by cycle.bufferImpactJ
  playBufferBottomThump(bufferImpactJ = 1.0) {
    this.ensureRunning();
    if (!this._isAudioReady() || !this.foleyEnabled || this.foleyVolume <= 0.01) return;
    const t = this.ctx.currentTime + 0.032; // ~32ms carrier rear stroke bottom-out!
    const out = this.foleyMasterGain || this.masterGain;
    const scale = Math.max(0.45, Math.min(1.65, (Number(bufferImpactJ) || 1.0) / 1.1));
    this._modalBurst(out, t, [
      [84, 34, 0.22 * scale, 0.085],
      [195, 92, 0.09 * scale, 0.065],
      [540, 515, 0.032 * scale, 0.11], // subtle receiver-extension buffer spring ring
    ], 'sine');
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
    const irLabel = this.reverbEnvironment === 'sonoran_canyon'
      ? 'SONORAN CANYON IR 1.15s'
      : this.reverbEnvironment === 'indoor_bay'
        ? 'CONCRETE BAY SLAP IR'
        : 'HALL IR';
    this.acousticState.zoneKey = zoneKey;
    this.acousticState.zoneLabel = `${zoneName} (HRTF • ${wetPct}% ${irLabel})`;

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
