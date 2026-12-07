// Speed-Tac 3D Showcase - Holdtrace Daily Run Controller
// Reuses the Outdoor Range camera, corridor & audio; every hit, zone, score,
// sway, breath, zero, press and berm impact is decided by js/engine/.

import * as THREE from '../../vendor/three.module.js';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import * as E from '../engine/index.js';
import { createPulse } from '../../tools/holdtrace/js/pulse.js';
import { renderCoach } from '../../tools/holdtrace/js/coachui.js';

const POS_NAME = {
  prone_supported: 'prone supported',
  prone_unsupported: 'prone unsupported',
  kneeling_supported: 'kneeling supported',
  standing_supported: 'standing supported',
  standing_unsupported: 'standing unsupported',
};

const MOA_TO_RAD = (Math.PI / 180) / 60;
const Z_DIST_ZERO = 21.0;
const Z_DIST_MIN = 26.0;
const Z_DIST_MAX = 126.0;
const Z_DIST_BACKSTOP = 135.5;

const zDistForMeters = (m) => {
  if (m >= E.DAILY.backstop_m) return Z_DIST_BACKSTOP;
  if (m <= 50) return Z_DIST_MIN * Math.max(0.45, m / 50);
  if (m <= 300) return Z_DIST_MIN + ((m - 50) / 250) * (Z_DIST_MAX - Z_DIST_MIN);
  return Z_DIST_MAX + ((m - 300) / Math.max(1, E.DAILY.backstop_m - 300)) * (Z_DIST_BACKSTOP - Z_DIST_MAX);
};

const store = {
  get(k, d) {
    try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {}
  },
};

const cleanName = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9 _.\-]/g, '').trim().slice(0, 16);

function parseChallenge() {
  try {
    const qp = new URLSearchParams(window.location.search);
    const b = qp.get('beat');
    const by = cleanName(qp.get('by'));
    if (b == null || b.trim() === '' || !Number.isFinite(Number(b))) return null;
    const sc = Math.round(Number(b));
    const who = by || 'CHALLENGER';
    return { score: sc, by: who, text: `Beat ${who}: ${sc}` };
  } catch (_) {
    return null;
  }
}

export class DailyRunController {
  constructor({ scene, camera, renderer, world, audio = null, getBuildAndStats, onReturnToDoors = null }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.world = world;
    this.audio = audio;
    this.getBuildAndStats = getBuildAndStats;
    this.onReturnToDoors = onReturnToDoors;

    this.active = false;
    this.challenge = parseChallenge();

    const DZ = E.DAILY.zero;
    this.DZ = DZ;

    const initialSeed = (Number(new URLSearchParams(window.location.search).get('seed')) || (Date.now() & 0xffffff)) | 1;
    this.S = {
      lane: 'zero',
      trigger: 'trig_milspec',
      position: 'prone_supported',
      breathPattern: 'vertical',
      optic: 'red_dot',
      hr: 115,
      body: null,
      bv: null,
      weapon: null,
      cycleS: E.RANGE.breath_cycle_s,
      nudge: 0,
      aim: { x: 0, y: 0 },
      aimVel: 0,
      kick: { x: 0, y: 0, vx: 0, vy: 0 },
      flash: 0,
      fx: [],
      later: [],
      heat: 0,
      buf: [],
      brk: null,
      t: 0,
      phase: 0.1,
      holes: [],
      shots: 0,
      hits: 0,
      breath: { holding: false, holdElapsed: 0, exhausted: 0, fatigueAccum: 0 },
      track: null,
      feel: null,
      held: null,
      glide: null,
      mustLift: false,
      ft: null,
      zero: null,
      group: [],
      groupNo: 1,
      pending: null,
      beatIdx: -1,
      pulseBeat: null,
      rng: E.createSeededRng(initialSeed),
    };
    this.G = {
      mode: 'menu',
      key: '',
      record: false,
      diff: E.DAILY.record_difficulty,
      course: null,
      t0: 0,
      zeroT0: 0,
      rounds: E.DAILY.rounds,
      hits: [],
      zoneOf: new Map(),
      scored: new Set(),
      down: new Map(),
      score: 0,
      lastEv: -1,
      lastShotT: 0,
      shots: 0,
      crossLane: 0,
      afterCease: 0,
      notCleared: false,
      unloadT0: 0,
      reloads: [],
      ia: [],
      log: [],
      openDone: true,
      justReloaded: false,
      name: 'SHOOTER',
      result: null,
    };

    this._breathRng = E.createSeededRng(977);
    this._stats = null;
    this._lane = { id: 'zero', distanceYd: E.ZERO.distance_yd, plateRadiusIn: 1 };
    this._ppm = 4;
    this._camYawRad = 0;
    this._camPitchRad = 0;
    this._camFov = E.RANGE.view_fov_1x_deg;

    // Practice preferences, Real Pulse, Rifle Source (Standard Issue vs My Bench Build) & Tilt-to-Aim
    let phr = Number(store.get('ht_prac_hr', 95)) || 95;
    if (![70, 95, 115].includes(phr)) phr = 95;
    this._pracHr = phr;
    const savedOpt = store.get('ht_prac_optic', 'red_dot');
    this._pracOptic = ['red_dot', 'chevron_bdc', 'lpvo', 'irons'].includes(savedOpt) ? savedOpt : 'red_dot';
    this._pracRifle = store.get('ht_prac_rifle', 'standard') === 'bench' ? 'bench' : 'standard';
    this._pracLpvoMag = Number(store.get('ht_prac_lpvo_mag', 4)) || 4;
    this._pracPulse = Boolean(store.get('ht_prac_pulse', false));
    this._useRealPulse = false;
    this._realBpm = null;
    this._pulse = createPulse(E);
    this._tiltOn = Boolean(store.get('ht_tilt', false));
    this._tilt = null;
    this._tiltSample = null;

    // Weapon action pad state ('trigger' | 'reload' | 'ia' | 'remedial' | 'unload' | 'empty' | 'off')
    this._padMode = 'off';
    this._steps = [];
    this._stepIdx = 0;
    this._stepT0 = 0;
    this._actStart = null;
    this._callTimer = null;
    this._hrShown = null;

    // Controls, smooth movement & Gamepad state
    this._tp = null;
    this._K = { y: 0, x: 0, ty: 0, tx: 0, squash: 0 };
    this._leftPtr = null;
    this._leftOnPad = false;
    this._bLast = null;
    this._aimPtr = null;
    this._aimLast = null;
    this._aimT = 0;
    this._lastMoveT = 0;
    this._aimTravel = 0;
    this._GP = { on: false, hold: false, pad: null, btn: {}, rt: 0, dT: 0 };
    this._shiftHeld = false;
    this._spaceSqueeze = null;
    this._bannerT = 0;
    this._lastWallMs = 0;

    // Audio buffers & iOS unlock state
    this._soundOn = true;
    this._shotFlip = 0;
    this._sfxRaw = {};
    this._sfxBuf = {};
    this._sfxDecoding = {};
    this._rubGain = null;
    this._localAc = null;
    this._preloadSfx();

    // 3D scene groups & 4x both-eyes-open GPU render target
    this.dailyGroup = new THREE.Group();
    this.dailyGroup.name = 'DailyRun_3DField';
    this.dailyGroup.visible = false;
    this.scene.add(this.dailyGroup);

    this.zeroGroup = new THREE.Group();
    this.zeroGroup.name = 'DailyRun_ZeroPaper25m';
    this.dailyGroup.add(this.zeroGroup);

    this.targetsGroup = new THREE.Group();
    this.targetsGroup.name = 'DailyRun_PopUpTargets';
    this.dailyGroup.add(this.targetsGroup);

    this.fxGroup = new THREE.Group();
    this.fxGroup.name = 'DailyRun_3DFX';
    this.dailyGroup.add(this.fxGroup);

    this._dustPuffs = [];
    this._brassCases = [];
    this._emplNodes = new Map();
    this._qualGlbScene = null;
    this._zeroCanvas = null;
    this._zeroTex = null;
    this._zeroDirty = true;

    // Secondary 4x camera + render target for both-eyes-open tube
    this._cam4x = new THREE.PerspectiveCamera(4.0, 1.0, 0.25, 310);
    this._scopeRT = new THREE.WebGLRenderTarget(384, 384, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    this._scopeScene = new THREE.Scene();
    this._scopeOrtho = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    this._scopeMat = new THREE.MeshBasicMaterial({
      map: this._scopeRT.texture,
      transparent: true,
      opacity: 1.0,
      depthTest: false,
      depthWrite: false,
    });
    this._scopeMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 64), this._scopeMat);
    this._scopeMesh.frustumCulled = false;
    this._scopeScene.add(this._scopeMesh);

    this._tmpVec = new THREE.Vector3();
    this._savedCamFar = 150;
    this._savedCamNear = 0.04;
    this._savedFogRef = null;
    this._savedRigVisible = true;
    this._savedCorridorVisible = false;

    this._injectStyles();
    this._buildZeroPaper3D();
    this._buildEmplacements3D();
    this._loadQualTargetModels();
    this._mountDom();
    this._bindEvents();
  }

  // ---- Audio (Phase 4: iOS silent-switch bypass + synchronous touch unlock + interrupted recovery + synth fallback)
  _preloadSfx() {
    const files = [
      ['shot1', '../../assets/audio/foley/ar15_556_shot_1.wav'],
      ['shot2', '../../assets/audio/foley/ar15_556_shot_2.wav'],
      ['shotfar', '../../assets/audio/foley/ar15_556_shot_far.mp3'],
      ['clink', '../../assets/audio/foley/brass_eject_clink.mp3'],
      ['magseat', '../../assets/audio/foley/mag_seat_click.mp3'],
      ['flatthud', '../../assets/audio/foley/flat_stack_thud.mp3'],
      ['bolt', '../../assets/audio/foley/bolt_lug_lockup.mp3'],
      ['hammer', '../../assets/audio/foley/sear_hammer_snap.mp3'],
      ['maginsert', '../../assets/audio/foley/ar15_mag_insert.mp3'],
      ['magdetach', '../../assets/audio/foley/ar15_mag_detach.mp3'],
      ['boltdrop', '../../assets/audio/foley/ar15_bolt_drop.mp3'],
      ['fullrack', '../../assets/audio/foley/ar15_full_rack.mp3'],
      ['pullback', '../../assets/audio/foley/ar15_bolt_pull_back.mp3'],
      ['dryfire', '../../assets/audio/foley/ar15_dry_fire.mp3'],
      ['safety', '../../assets/audio/foley/ar15_safety.mp3'],
      ['trigreset', '../../assets/audio/foley/ar15_trigger_reset.mp3'],
    ];
    for (const [k, rel] of files) {
      const url = new URL(rel, import.meta.url).href;
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => {
          if (ab) {
            this._sfxRaw[k] = ab;
            this._decodeSfx();
          }
        })
        .catch(() => {});
    }
  }

  _getAudioContext() {
    try {
      if (typeof navigator !== 'undefined' && navigator.audioSession && navigator.audioSession.type !== 'playback') {
        navigator.audioSession.type = 'playback';
      }
    } catch (_) {}
    if (this.audio) {
      this.audio.ensureRunning?.();
      if (this.audio.ctx) return this.audio.ctx;
    }
    if (!this._localAc) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        try { this._localAc = new Ctx(); } catch (_) {}
      }
    }
    return this._localAc;
  }

  _unlockAudio() {
    if (!this._soundOn) return null;
    const ac = this._getAudioContext();
    if (!ac) return null;
    try {
      if (ac.state !== 'running') {
        ac.resume().then(() => this._decodeSfx()).catch(() => {});
        const sr = Math.min(48000, Math.max(8000, ac.sampleRate || 22050));
        const b = ac.createBuffer(1, 1, sr);
        const s = ac.createBufferSource();
        s.buffer = b;
        s.connect(ac.destination);
        s.start(0);
      }
      if (!this._rubGain) {
        const n = ac.sampleRate;
        const buf = ac.createBuffer(1, n, n);
        const d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        const src = ac.createBufferSource();
        const f = ac.createBiquadFilter();
        this._rubGain = ac.createGain();
        src.buffer = buf;
        src.loop = true;
        f.type = 'bandpass';
        f.frequency.value = 2400;
        f.Q.value = 1.2;
        this._rubGain.gain.value = 0;
        src.connect(f).connect(this._rubGain).connect(ac.destination);
        src.start();
      }
      this._decodeSfx();
    } catch (_) {}
    return ac;
  }

  _decodeSfx() {
    const ac = this.audio?.ctx || this._localAc;
    if (!ac) return;
    for (const k of Object.keys(this._sfxRaw)) {
      if (this._sfxBuf[k] || !this._sfxRaw[k] || this._sfxDecoding[k]) continue;
      this._sfxDecoding[k] = true;
      const ab = this._sfxRaw[k].slice(0);
      ac.decodeAudioData(ab)
        .then((b) => {
          this._sfxBuf[k] = b;
          this._sfxRaw[k] = null;
          this._sfxDecoding[k] = false;
        })
        .catch(() => {
          this._sfxDecoding[k] = false;
        });
    }
  }

  _takeup(speed) {
    const ac = this.audio?.ctx || this._localAc;
    if (!this._rubGain || !ac) return;
    try {
      if (!this._soundOn) speed = 0;
      this._rubGain.gain.setTargetAtTime(Math.min(0.05, speed * 0.035), ac.currentTime, 0.03);
    } catch (_) {}
  }

  _tick(freq, dur) {
    if (!this._soundOn) return;
    const ac = this._unlockAudio();
    if (!ac) return;
    try {
      const o = ac.createOscillator();
      const g = ac.createGain();
      const t = ac.currentTime;
      o.type = 'square';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + dur);
    } catch (_) {}
  }

  _heartbeat(hr, holding) {
    if (!this._soundOn) return;
    const ac = this.audio?.ctx || this._localAc;
    if (!ac || ac.state !== 'running') return;
    try {
      const t = ac.currentTime;
      const lvl = (0.04 + (Math.max(0, hr - 70) / 45) * 0.13) * (holding ? 1.25 : 1);
      const gap = Math.max(0.12, 0.18 * (75 / Math.max(60, hr)));
      for (const [dtB, f0, f1, mul] of [[0, 108, 52, 1.0], [gap, 128, 60, 0.68]]) {
        const o = ac.createOscillator();
        const flt = ac.createBiquadFilter();
        const g = ac.createGain();
        const t0 = t + dtB;
        o.type = 'triangle';
        o.frequency.setValueAtTime(f0, t0);
        o.frequency.exponentialRampToValueAtTime(f1, t0 + 0.085);
        flt.type = 'lowpass';
        flt.frequency.value = 175;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(lvl * mul, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
        o.connect(flt).connect(g).connect(ac.destination);
        o.start(t0);
        o.stop(t0 + 0.12);
      }
    } catch (_) {}
  }

  _synth556Shot(ac, t) {
    const n = Math.floor(ac.sampleRate * 0.45);
    const buf = ac.createBuffer(1, n, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6.2);
    const src = ac.createBufferSource();
    const bp = ac.createBiquadFilter();
    const g = ac.createGain();
    src.buffer = buf;
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, t);
    bp.Q.value = 0.7;
    g.gain.value = 0.85;
    src.connect(bp).connect(g).connect(ac.destination);
    src.start(t);

    const thump = ac.createOscillator();
    const tg = ac.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(138, t);
    thump.frequency.exponentialRampToValueAtTime(42, t + 0.15);
    tg.gain.setValueAtTime(0.38, t);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    thump.connect(tg).connect(ac.destination);
    thump.start(t);
    thump.stop(t + 0.24);
  }

  _bang(hit, delaySec, distM = 100) {
    if (!this._soundOn) return;
    const ac = this._unlockAudio();
    if (!ac) return;
    try {
      this._takeup(0);
      const t = ac.currentTime;
      const sb = this._sfxBuf[(this._shotFlip++ & 1) ? 'shot2' : 'shot1'] || this._sfxBuf.shot1 || this._sfxBuf.shot2;
      if (sb) {
        try {
          const src = ac.createBufferSource();
          const g = ac.createGain();
          src.buffer = sb;
          src.playbackRate.value = 0.985 + Math.random() * 0.03;
          g.gain.value = 0.92;
          src.connect(g).connect(ac.destination);
          src.start(t);
        } catch (_) {
          this._synth556Shot(ac, t);
        }
      } else {
        this._synth556Shot(ac, t);
      }

      // Soft brass clink as the ejected casing lands beside the shooter
      const ct = t + 0.31 + Math.random() * 0.05;
      if (this._sfxBuf.clink) {
        const cs = ac.createBufferSource();
        const cg = ac.createGain();
        cs.buffer = this._sfxBuf.clink;
        cs.playbackRate.value = 0.96 + Math.random() * 0.08;
        cg.gain.value = 0.22;
        cs.connect(cg).connect(ac.destination);
        cs.start(ct);
      } else {
        for (const [dtC, g0] of [[0, 0.045], [0.085, 0.024]]) {
          const co = ac.createOscillator();
          const co2 = ac.createOscillator();
          const cg = ac.createGain();
          co.frequency.value = 3520;
          co2.frequency.value = 5240;
          cg.gain.setValueAtTime(g0, ct + dtC);
          cg.gain.exponentialRampToValueAtTime(0.0001, ct + dtC + 0.09);
          co.connect(cg);
          co2.connect(cg);
          cg.connect(ac.destination);
          co.start(ct + dtC);
          co2.start(ct + dtC);
          co.stop(ct + dtC + 0.1);
          co2.stop(ct + dtC + 0.1);
        }
      }

      // Flight-time + speed-of-sound delayed target hit sound
      if (hit) {
        const at = t + delaySec;
        const near = Math.max(0.28, 1 - (distM - 50) / 360);
        const n = Math.floor(ac.sampleRate * 0.09);
        const ibuf = ac.createBuffer(1, n, ac.sampleRate);
        const id = ibuf.getChannelData(0);
        for (let i = 0; i < n; i++) id[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.4);
        const ns = ac.createBufferSource();
        const nf = ac.createBiquadFilter();
        const ng = ac.createGain();
        ns.buffer = ibuf;
        nf.type = 'bandpass';
        nf.frequency.value = 950 + near * 700;
        nf.Q.value = 0.9;
        ng.gain.value = 0.42 * near;
        ns.connect(nf).connect(ng).connect(ac.destination);
        ns.start(at);

        const p = ac.createOscillator();
        const p2 = ac.createOscillator();
        const pg = ac.createGain();
        p.frequency.value = distM > 180 ? 1180 : 1680;
        p2.frequency.value = p.frequency.value * 2.72;
        pg.gain.setValueAtTime(0.0001, at);
        pg.gain.exponentialRampToValueAtTime(0.26 * near, at + 0.007);
        pg.gain.exponentialRampToValueAtTime(0.0001, at + 0.65);
        p.connect(pg);
        p2.connect(pg);
        pg.connect(ac.destination);
        p.start(at);
        p2.start(at);
        p.stop(at + 0.7);
        p2.stop(at + 0.7);
      }
    } catch (_) {}
  }

  _rumble(ms, strong) {
    try {
      const a = this._GP?.pad && this._GP.pad.vibrationActuator;
      if (a && a.playEffect) {
        a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 });
      }
    } catch (_) {}
  }

  _buzz(ms) {
    try {
      if (this._GP?.on) this._rumble(ms * 4, Math.min(1, ms / 40));
      if (navigator.vibrate) navigator.vibrate(ms);
      else this._root?.querySelector('#dr-hxl')?.click();
    } catch (_) {}
  }

  _playBuffer(name, gain = 0.8, rate = 1.0, offset = 0) {
    if (!this._soundOn) return false;
    const ac = this._unlockAudio();
    const b = this._sfxBuf[name];
    if (!ac || !b) return false;
    try {
      const s = ac.createBufferSource();
      const g = ac.createGain();
      s.buffer = b;
      s.playbackRate.value = rate;
      g.gain.value = gain;
      s.connect(g).connect(ac.destination);
      s.start(ac.currentTime + offset);
      return true;
    } catch (_) {
      return false;
    }
  }

  _clickSfx() {
    if (!this._soundOn) return;
    if (this._playBuffer('dryfire', 0.90, 1.0)) return;
    if (!this._playBuffer('hammer', 0.72, 1.0)) this._tick(2200, 0.03);
  }
  _magOutSfx() {
    if (!this._soundOn) return;
    if (this._playBuffer('magdetach', 0.90, 1.0)) return;
    if (!this._playBuffer('hammer', 0.22, 1.5)) this._tick(2000, 0.02);
    this._tick(260, 0.09);
  }
  _magInSfx(seated = true) {
    if (!this._soundOn) return;
    const played = this._playBuffer('maginsert', seated ? 0.92 : 0.55, seated ? 1.0 : 0.92);
    if (seated) {
      if (!this._playBuffer('magseat', 0.85, 1.0, played ? 0.08 : 0.04) && !played) {
        this._tick(1600, 0.04);
      }
    } else if (!this._playBuffer('flatthud', 0.92, 1.0, played ? 0.07 : 0.02)) {
      this._tick(900, 0.05);
    }
  }
  _boltReleaseSfx() {
    if (!this._soundOn) return;
    if (this._playBuffer('boltdrop', 0.98, 1.0)) return;
    if (!this._playBuffer('bolt', 0.92, 1.0)) this._tick(520, 0.06);
  }
  _rackSfx() {
    if (!this._soundOn) return;
    if (this._playBuffer('fullrack', 0.98, 1.0)) return;
    if (!this._playBuffer('bolt', 0.95, 1.0, 0.16)) this._tick(620, 0.06);
  }
  _lockBackSfx() {
    if (!this._soundOn) return;
    if (this._playBuffer('pullback', 0.95, 1.0)) return;
    this._rackSfx();
  }
  _safetySfx() {
    if (!this._soundOn) return;
    if (this._playBuffer('safety', 0.78, 1.0)) return;
    this._tick(900, 0.03);
  }
  _trigResetSfx() {
    if (!this._soundOn) return;
    if (this._playBuffer('trigreset', 0.42, 1.0)) return;
    this._tick(2100, 0.02);
  }
  _gritSfx(amount = 0.5) {
    if (!this._soundOn) return;
    if (this.audio?.playCreepGrit) {
      this.audio.playCreepGrit(amount);
      return;
    }
    const ac = this._unlockAudio();
    if (!ac) return;
    try {
      const n = Math.max(1, Math.floor(ac.sampleRate * 0.012));
      const b = ac.createBuffer(1, n, ac.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = ac.createBufferSource();
      const fl = ac.createBiquadFilter();
      const g = ac.createGain();
      s.buffer = b;
      fl.type = 'bandpass';
      fl.frequency.value = 3400 + Math.random() * 1400;
      fl.Q.value = 4.0;
      g.gain.value = 0.05 + 0.09 * amount;
      s.connect(fl).connect(g).connect(ac.destination);
      s.start(ac.currentTime);
    } catch (_) {}
  }
  _tapSfx() {
    if (!this._soundOn) return;
    this._playBuffer('magseat', 0.45, 0.85, 0.015);
    this._tick(180, 0.07);
  }

  // ---- 3D World Builders (Zero 25m Paper + 18 Fixed Pop-Up Qualification Emplacements)
  _eyeOrigin() {
    const ar = this.world?.arCycle3D;
    const boreY = ar?.boreY ?? 2.40;
    const sightY = boreY + 0.96;
    const eyeZ = (ar?.boltFaceZ ?? 7.65) - 3.36;
    return { sightY, eyeZ };
  }

  _buildZeroPaper3D() {
    const { sightY, eyeZ } = this._eyeOrigin();
    const halfW = Z_DIST_ZERO * Math.tan(E.ZERO.paper_half_width_moa * MOA_TO_RAD);
    const halfH = Z_DIST_ZERO * Math.tan(E.ZERO.paper_half_height_moa * MOA_TO_RAD);

    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = Math.round(512 * (E.ZERO.paper_half_height_moa / E.ZERO.paper_half_width_moa));
    this._zeroCanvas = cv;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this._zeroTex = tex;

    const backer = new THREE.Mesh(
      new THREE.PlaneGeometry(halfW * 2.8, halfH * 2.6),
      new THREE.MeshBasicMaterial({ color: 0x6f573b, side: THREE.DoubleSide, fog: false })
    );
    backer.position.set(0, sightY, eyeZ + Z_DIST_ZERO + 0.03);

    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(halfW * 2, halfH * 2),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false })
    );
    paper.position.set(0, sightY, eyeZ + Z_DIST_ZERO);
    paper.rotation.y = Math.PI;

    const post = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 0.25, sightY, halfW * 0.25),
      new THREE.MeshBasicMaterial({ color: 0x4b3a28, fog: false })
    );
    post.position.set(0, sightY * 0.5 - halfH * 0.5, eyeZ + Z_DIST_ZERO + 0.06);

    this.zeroGroup.add(backer, paper, post);
    this.zeroGroup.visible = false;
  }

  _redrawZeroPaperTexture() {
    const cv = this._zeroCanvas;
    if (!cv || !this._stats) return;
    const g = cv.getContext('2d');
    const w = cv.width;
    const h = cv.height;
    const cx = w / 2;
    const cy = h / 2;
    const ppm = w / (2 * E.ZERO.paper_half_width_moa);

    g.fillStyle = '#f1eee2';
    g.fillRect(0, 0, w, h);

    for (let i = -20; i <= 20; i++) {
      g.strokeStyle = i % 5 === 0 ? '#9c9a8c' : '#d2cfbf';
      g.lineWidth = i === 0 ? 2.0 : 1.0;
      g.beginPath();
      g.moveTo(cx + i * ppm, 0);
      g.lineTo(cx + i * ppm, h);
      g.moveTo(0, cy + i * ppm);
      g.lineTo(w, cy + i * ppm);
      g.stroke();
    }

    g.fillStyle = '#6f6d62';
    g.font = `600 ${Math.max(10, ppm * 0.85)}px "Barlow Condensed", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = -14; i <= 14; i += 2) {
      if (!i) continue;
      g.fillText(Math.abs(i), cx + i * ppm, ppm * 0.8);
      g.fillText(Math.abs(i), ppm * 0.8, cy + i * ppm);
    }
    g.fillText('UP', cx, ppm * 2.0);
    g.fillText('DOWN', cx, h - ppm * 0.9);
    g.fillText('L', ppm * 2.0, cy);
    g.fillText('R', w - ppm * 0.9, cy);
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';

    // Scaled aiming silhouette & white diamond
    g.fillStyle = '#17181a';
    g.beginPath();
    const sw2 = 2.8 * ppm;
    const sh = 5.6 * ppm;
    const nk = 1.1 * ppm;
    g.moveTo(cx - sw2, cy + sh);
    g.lineTo(cx - sw2, cy - sh * 0.45);
    g.lineTo(cx - nk, cy - sh * 0.62);
    g.lineTo(cx - nk, cy - sh);
    g.lineTo(cx + nk, cy - sh);
    g.lineTo(cx + nk, cy - sh * 0.62);
    g.lineTo(cx + sw2, cy - sh * 0.45);
    g.lineTo(cx + sw2, cy + sh);
    g.closePath();
    g.fill();

    g.fillStyle = '#f1eee2';
    g.beginPath();
    g.moveTo(cx, cy - 1.9 * ppm);
    g.lineTo(cx + 1.9 * ppm, cy);
    g.lineTo(cx, cy + 1.9 * ppm);
    g.lineTo(cx - 1.9 * ppm, cy);
    g.closePath();
    g.fill();

    if (this.S.zero) {
      const mark = E.zeroTargetMarkMoa(this.S.zero, this._stats);
      const mx = cx - mark.x * ppm;
      const my = cy - mark.y * ppm;
      g.setLineDash([6, 5]);
      g.lineWidth = 2.2;
      g.strokeStyle = '#27a35c';
      g.beginPath();
      g.arc(mx, my, (E.ZERO.inner_ring_moa / 2) * ppm, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = '#d9822b';
      g.beginPath();
      g.arc(mx, my, (E.ZERO.outer_ring_moa / 2) * ppm, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = '#1d8a4d';
      g.font = `700 ${Math.max(11, ppm * 0.9)}px "Barlow Condensed", sans-serif`;
      g.fillText('GROUP HERE', mx + (E.ZERO.outer_ring_moa / 2) * ppm + 5, my + 4);
    }

    // Bullet holes
    for (const o of this.S.holes) {
      const cur = o.g === this.S.groupNo;
      g.fillStyle = cur ? '#b8862b' : 'rgba(40,60,120,0.58)';
      g.beginPath();
      g.arc(cx - o.x * ppm, cy - o.y * ppm, Math.max(4, 0.34 * ppm), 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#111';
      g.lineWidth = 1;
      g.stroke();
    }

    if (this.S.pending && this.S.pending.a.readable) {
      const a = this.S.pending.a;
      const gx = cx - a.centerXMoa * ppm;
      const gy = cy - a.centerYMoa * ppm;
      g.strokeStyle = '#d23a2e';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(gx, gy, Math.max(10, (a.groupMoa / 2) * ppm + 5), 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(gx - 7, gy - 7);
      g.lineTo(gx + 7, gy + 7);
      g.moveTo(gx + 7, gy - 7);
      g.lineTo(gx - 7, gy + 7);
      g.stroke();
    }

    if (this._zeroTex) this._zeroTex.needsUpdate = true;
    this._zeroDirty = false;
  }

  _makeProceduralSilhouetteMesh(wHalf, hHalf, isSmall, mat) {
    const H = hHalf * 2;
    const nk = isSmall ? 0.3 : 0.42;
    const sh = isSmall ? 0.62 : 0.42;
    const ns = isSmall ? 0.4 : 0.27;
    const shape = new THREE.Shape();
    shape.moveTo(-wHalf, 0);
    shape.lineTo(wHalf, 0);
    shape.lineTo(wHalf, H * (1 - sh));
    shape.lineTo(wHalf * nk, H * (1 - ns));
    shape.lineTo(wHalf * nk, H * 0.92);
    shape.lineTo(wHalf * nk * 0.7, H);
    shape.lineTo(-wHalf * nk * 0.7, H);
    shape.lineTo(-wHalf * nk, H * 0.92);
    shape.lineTo(-wHalf * nk, H * (1 - ns));
    shape.lineTo(-wHalf, H * (1 - sh));
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
    geo.translate(0, 0, -0.02);
    return new THREE.Mesh(geo, mat);
  }

  _buildEmplacements3D() {
    const { sightY, eyeZ } = this._eyeOrigin();
    const empls = E.dailyEmplacements();
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x2f382d, roughness: 0.72, metalness: 0.15, fog: false });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x453a2e, roughness: 0.88, metalness: 0.1, fog: false });

    for (const em of empls) {
      const zDist = zDistForMeters(em.distanceM);
      const wx = zDist * Math.tan(em.xMoa * MOA_TO_RAD);
      const wy = sightY + zDist * Math.tan(em.yMoa * MOA_TO_RAD);
      const wz = eyeZ + zDist;
      const wHalf = zDist * Math.tan(em.halfWidthMoa * MOA_TO_RAD);
      const hHalf = zDist * Math.tan(em.halfHeightMoa * MOA_TO_RAD);
      const hingeY = wy - hHalf;
      const isSmall = em.distanceM <= 100;

      const root = new THREE.Group();
      root.name = `DailyEmpl_${em.id}`;
      root.position.set(wx, 0, wz);

      // Lifter housing & pedestal post reaching cleanly down to desert floor y=0 (below hingeY so it never obscures silhouette)
      const postH = Math.max(0.3, hingeY - 0.06);
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.10, wHalf * 0.28), postH, Math.max(0.10, wHalf * 0.24)),
        postMat
      );
      post.position.set(0, postH * 0.5, 0.06);
      root.add(post);

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.24, wHalf * 0.95), Math.max(0.08, Math.min(0.16, hHalf * 0.22)), Math.max(0.18, wHalf * 0.45)),
        baseMat
      );
      box.position.set(0, hingeY - 0.08, 0.06);
      root.add(box);

      const pivot = new THREE.Group();
      pivot.position.set(0, hingeY, 0);
      pivot.rotation.x = Math.PI * 0.52;
      pivot.visible = false;

      const silMat = new THREE.MeshStandardMaterial({
        color: 0x1b2b1e,
        emissive: 0x0a140c,
        emissiveIntensity: 0.28,
        roughness: 0.78,
        metalness: 0.04,
        fog: false,
      });
      const procMesh = this._makeProceduralSilhouetteMesh(wHalf, hHalf, isSmall, silMat);
      pivot.add(procMesh);

      // Visible center circle (scaled dynamically to dailyCenterRadiusMoa(t, G.diff))
      const initCenterR = zDist * Math.tan(E.dailyCenterRadiusMoa(em, E.DAILY.record_difficulty) * MOA_TO_RAD);
      const centerMat = new THREE.MeshBasicMaterial({
        color: 0xe4eed2,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        fog: false,
      });
      const centerDisc = new THREE.Mesh(new THREE.CircleGeometry(initCenterR, 28), centerMat);
      centerDisc.position.set(0, hHalf, -0.05);
      centerDisc.rotation.y = Math.PI;
      pivot.add(centerDisc);

      root.add(pivot);
      this.targetsGroup.add(root);

      this._emplNodes.set(em.id, {
        em,
        zDist,
        wx,
        wy,
        wz,
        wHalf,
        hHalf,
        isSmall,
        root,
        pivot,
        procMesh,
        glbArm: null,
        silMat,
        centerDisc,
        baseCenterR: initCenterR,
      });
    }
  }

  _loadQualTargetModels() {
    new GLTFLoader().load(
      './assets/models/qual_targets_and_props.glb?v=20261204',
      (gltf) => {
        if (!gltf?.scene) return;
        this._qualGlbScene = gltf.scene;
        for (const node of this._emplNodes.values()) {
          const armName = node.isSmall ? 'QualF_PivotArm' : 'QualE_PivotArm';
          const srcArm = gltf.scene.getObjectByName(armName);
          if (!srcArm) continue;

          const armClone = srcArm.clone(true);
          armClone.rotation.set(0, 0, 0);
          armClone.position.set(0, 0, 0);
          armClone.scale.set(1, 1, 1);
          armClone.updateMatrixWorld(true);

          const silName = node.isSmall ? 'QualF_Silhouette' : 'QualE_Silhouette';
          const silObj = armClone.getObjectByName(silName);
          const bb = new THREE.Box3().setFromObject(silObj || armClone);
          const sz = new THREE.Vector3();
          const ctr = new THREE.Vector3();
          bb.getSize(sz);
          bb.getCenter(ctr);

          if (sz.x > 0.01 && sz.y > 0.01) {
            const sx = (node.wHalf * 2) / sz.x;
            const sy = (node.hHalf * 2) / sz.y;
            const sAvg = (sx + sy) * 0.5;
            armClone.scale.set(sx, sy, sAvg);
            armClone.position.set(-ctr.x * sx, -bb.min.y * sy, -ctr.z * sAvg);
            node.centerDisc.position.z = -Math.max(0.04, (sz.z * sAvg) * 0.5 + 0.025);
          }

          armClone.traverse((m) => {
            if (!m.isMesh) return;
            m.material = node.silMat;
          });

          node.pivot.add(armClone);
          node.glbArm = armClone;
          if (node.procMesh) node.procMesh.visible = false;
        }
      },
      undefined,
      () => { /* Keep procedural silhouette fallback */ }
    );
  }

  // ---- 3D FX (Dirt puffs on misses & hits, muzzle smoke, corner brass)
  _ensureFxTex() {
    if (this._puffTex) return;
    const pc = document.createElement('canvas');
    pc.width = 128;
    pc.height = 128;
    const pg = pc.getContext('2d');
    for (const [ox, oy, r, a] of [[64, 64, 56, 0.55], [46, 58, 38, 0.35], [82, 60, 36, 0.35], [64, 44, 34, 0.32]]) {
      const gr = pg.createRadialGradient(ox, oy, 2, ox, oy, r);
      gr.addColorStop(0, `rgba(255,255,255,${a})`);
      gr.addColorStop(0.55, `rgba(245,242,236,${(a * 0.45).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      pg.fillStyle = gr;
      pg.fillRect(0, 0, 128, 128);
    }
    this._puffTex = new THREE.CanvasTexture(pc);
  }

  _spawn3DDirt(xMoa, yMoa, distM, isHit = false) {
    this._ensureFxTex();
    const { sightY, eyeZ } = this._eyeOrigin();
    const zDist = zDistForMeters(distM || 150);
    const wx = zDist * Math.tan(xMoa * MOA_TO_RAD);
    const wy = sightY + zDist * Math.tan(yMoa * MOA_TO_RAD);
    const wz = eyeZ + zDist;
    const near = Math.max(0.25, Math.min(1.0, (300 - (distM || 150)) / 250));
    const scaleRef = (isHit ? 0.14 : 0.28) + (1 - near) * 0.28;
    const count = isHit ? 4 : 8;

    for (let i = 0; i < count; i++) {
      const r = scaleRef * (0.75 + Math.random() * 1.1);
      const col = isHit ? 0xdad2be : (i % 3 === 0 ? 0xd9bf98 : i % 3 === 1 ? 0xc2a378 : 0xa88962);
      const mat = new THREE.SpriteMaterial({
        map: this._puffTex,
        color: col,
        transparent: true,
        opacity: isHit ? 0.68 : 0.85,
        depthWrite: false,
        fog: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.scale.setScalar(r * 2.2);
      sp.position.set(
        wx + (Math.random() - 0.5) * r * 0.9,
        Math.max(0.2, wy + (Math.random() - 0.25) * r * 0.6),
        wz - 0.18 + (Math.random() - 0.5) * 0.25
      );
      mat.rotation = Math.random() * Math.PI * 2;
      this.fxGroup.add(sp);
      this._dustPuffs.push({
        mesh: sp,
        baseScale: r * 2.2,
        vx: 0.35 + (Math.random() - 0.2) * 0.6,
        vy: 0.55 + Math.random() * 0.85,
        vz: -0.1 + Math.random() * 0.2,
        baseOpacity: isHit ? 0.68 : 0.85,
        age: 0,
        life: isHit ? 0.45 : 1.2 + Math.random() * 0.45,
      });
    }
  }

  _spawn3DBrass(clockHr = 3.75) {
    const thetaFromFwd = (clockHr / 12.0) * Math.PI * 2;
    const caseGrp = new THREE.Group();
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: 0x854d0e,
      emissiveIntensity: 0.32,
      roughness: 0.26,
      metalness: 0.88,
      fog: false,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.010, 0.046, 8), brassMat);
    body.rotation.z = Math.PI * 0.5;
    caseGrp.add(body);

    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);

    caseGrp.position.copy(this.camera.position)
      .addScaledVector(camFwd, 0.48)
      .addScaledVector(camRight, 0.14)
      .addScaledVector(camUp, -0.10);

    const vel = new THREE.Vector3()
      .addScaledVector(camRight, Math.sin(thetaFromFwd) * 1.65)
      .addScaledVector(camFwd, Math.cos(thetaFromFwd) * 1.65)
      .addScaledVector(camUp, 0.72);

    this.fxGroup.add(caseGrp);
    this._brassCases.push({
      mesh: caseGrp,
      vel,
      spin: new THREE.Vector3(14, 22, 19),
      age: 0,
      life: 0.8,
    });
  }

  // ---- DOM & Styles
  _injectStyles() {
    if (document.getElementById('daily-run-styles')) return;
    const st = document.createElement('style');
    st.id = 'daily-run-styles';
    st.textContent = `
      body.daily-run-active #cinema-header,
      body.daily-run-active #cinema-try-card,
      body.daily-run-active #three-doors-bar,
      body.daily-run-active #doors-brand-badge,
      body.daily-run-active #hud-top,
      body.daily-run-active #hud-bottom,
      body.daily-run-active #build-bench-dock,
      body.daily-run-active #marvel-deck,
      body.daily-run-active #joyride-dock,
      body.daily-run-active #lore-toast {
        display: none !important;
      }
      #daily-run-root {
        position: fixed;
        inset: 0;
        z-index: 48;
        pointer-events: none;
        font-family: "Barlow", -apple-system, BlinkMacSystemFont, sans-serif;
        color: #e9e6d8;
        overscroll-behavior: none;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
      }
      #daily-run-root.hidden { display: none !important; }
      #dr-view {
        position: absolute;
        inset: 0;
        pointer-events: auto;
        touch-action: none;
        -webkit-touch-callout: none;
      }
      #dr-scope {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
        pointer-events: none;
      }
      #dr-top {
        position: absolute;
        top: max(8px, env(safe-area-inset-top, 8px));
        left: 10px;
        right: 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        pointer-events: none;
      }
      #dr-tally {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 13px;
        font-weight: 800;
        letter-spacing: 0.04em;
        color: #f8fafc;
        background: rgba(11, 15, 20, 0.82);
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 10px;
        padding: 7px 11px;
        font-variant-numeric: tabular-nums;
        text-shadow: 0 1px 2px #000;
      }
      .dr-top-btns {
        display: flex;
        gap: 6px;
        pointer-events: auto;
      }
      .dr-pill-btn {
        min-height: 44px;
        min-width: 44px;
        padding: 0 11px;
        border-radius: 10px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(14, 18, 22, 0.86);
        color: #e9e6d8;
        font-weight: 800;
        font-size: 12px;
        cursor: pointer;
      }
      .dr-pill-btn.on { border-color: #7fd08a; color: #7fd08a; }
      .dr-pill-btn.exit { border-color: #f0a93b; color: #fef08a; }
      #dr-tally-pips {
        position: absolute;
        left: 12px;
        top: calc(58px + env(safe-area-inset-top, 0px));
        display: flex;
        gap: 1.5px;
        max-width: calc(100% - 144px);
        flex-wrap: wrap;
        justify-content: flex-start;
        pointer-events: none;
        z-index: 4;
      }
      #dr-tally-pips[hidden] { display: none !important; }
      #dr-tally-pips i {
        width: 4px;
        height: 9px;
        border-radius: 1.5px;
        background: rgba(255, 255, 255, 0.18);
        display: block;
      }
      #dr-tally-pips i.c { background: #8fe39a; }
      #dr-tally-pips i.e { background: #f2c14b; }
      #dr-tally-pips i.m { background: #ff6b55; }
      #dr-tally-pips i.now { outline: 1.5px solid #fff; }
      #dr-call {
        position: absolute;
        left: 50%;
        top: calc(88px + env(safe-area-inset-top, 0px));
        transform: translate(-50%, -6px) scale(0.92);
        opacity: 0;
        pointer-events: none;
        z-index: 5;
        text-align: center;
        transition: opacity 0.18s, transform 0.18s;
      }
      #dr-call.on { opacity: 1; transform: translate(-50%, 0) scale(1); }
      #dr-call b {
        display: block;
        font-family: "Barlow Condensed", "Arial Narrow", sans-serif;
        font-size: 40px;
        font-weight: 800;
        line-height: 1;
        letter-spacing: 0.06em;
        text-shadow: 0 2px 14px rgba(0, 0, 0, 0.85);
      }
      #dr-call small {
        display: block;
        margin-top: 3px;
        font-family: "Barlow Condensed", "Arial Narrow", sans-serif;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: #f1ebdb;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.9);
      }
      #dr-call.pos b { color: #9fd2ff; }
      #dr-call.hit b { color: #8fe39a; }
      #dr-call.edge b { color: #f2c14b; }
      #dr-call.miss b, #dr-call.pen b { color: #ff6b55; }
      #dr-hud-sub {
        position: absolute;
        right: 12px;
        top: calc(56px + env(safe-area-inset-top, 0px));
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 3px;
        pointer-events: none;
        z-index: 4;
      }
      #dr-mags {
        display: flex;
        gap: 3px;
        align-items: center;
      }
      #dr-mags i {
        width: 8px;
        height: 15px;
        border-radius: 2px;
        background: linear-gradient(#d6c9a5, #8c7e5c);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
        display: block;
      }
      #dr-mags i.used { background: rgba(255, 255, 255, 0.16); box-shadow: none; }
      #dr-mags i.in { outline: 1.5px solid #f2c14b; outline-offset: 1px; }
      #dr-mags .mlab {
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.08em;
        color: #cbd5e1;
        margin-left: 4px;
        text-shadow: 0 1px 2px #000;
      }
      #dr-wind {
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 0.08em;
        color: #f2c14b;
        text-shadow: 0 1px 3px #000;
      }
      #dr-hint {
        position: absolute;
        left: 12px;
        right: 12px;
        bottom: calc(266px + env(safe-area-inset-bottom, 0px));
        font-size: 12px;
        font-weight: 600;
        color: #cbd5e1;
        text-shadow: 0 1px 3px #000;
        pointer-events: none;
      }
      #dr-banner {
        position: absolute;
        left: 0;
        right: 0;
        top: calc(146px + env(safe-area-inset-top, 0px));
        text-align: center;
        font-size: 30px;
        font-weight: 900;
        letter-spacing: 0.08em;
        color: #f0a93b;
        text-shadow: 0 2px 8px #000;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.14s ease;
      }
      #dr-banner.on { opacity: 1; }
      #dr-coach {
        position: absolute;
        left: 10px;
        right: 10px;
        bottom: calc(206px + env(safe-area-inset-bottom, 0px));
        padding: 8px 12px;
        border-radius: 11px;
        background: rgba(20, 24, 18, 0.90);
        border-left: 4px solid #343a2c;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
        pointer-events: auto;
        backdrop-filter: blur(8px);
      }
      #dr-coach.good { border-left-color: #7fd08a; }
      #dr-coach.mid { border-left-color: #f0a93b; }
      #dr-coach.bad { border-left-color: #ef6a5b; }
      #dr-ctext { flex: 1; min-width: 0; }
      #dr-ctext b { display: block; font-size: 15px; line-height: 1.2; color: #f8fafc; }
      #dr-ctext span { display: block; font-size: 12px; color: #cbd5e1; margin-top: 2px; }
      #dr-zbtns {
        display: none;
        gap: 8px;
        width: 100%;
      }
      #dr-zbtns button {
        flex: 1;
        min-height: 46px;
        border-radius: 8px;
        border: 1px solid #3c4333;
        background: #262b20;
        color: #e9e6d8;
        font-weight: 800;
        font-size: 13.5px;
        cursor: pointer;
      }
      #dr-zbtns button.rec { border-color: #f0a93b; color: #f0a93b; }
      #dr-hands {
        position: absolute;
        left: 10px;
        right: 10px;
        bottom: max(12px, env(safe-area-inset-bottom, 12px));
        height: 186px;
        display: flex;
        gap: 10px;
        align-items: stretch;
        pointer-events: none;
      }
      #dr-breath {
        flex: 1;
        border-radius: 14px;
        border: 1px solid #343a2c;
        background: rgba(28, 32, 24, 0.88);
        color: #e9e6d8;
        font-size: 15px;
        font-weight: 800;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        position: relative;
        overflow: hidden;
        padding: 0 12px 0 54px;
        text-align: left;
        pointer-events: auto;
        touch-action: none;
        -webkit-touch-callout: none;
      }
      #dr-airbar {
        position: absolute;
        left: 38px;
        top: 14px;
        bottom: 14px;
        width: 5px;
        border-radius: 3px;
        background: rgba(255, 255, 255, 0.08);
        overflow: hidden;
      }
      #dr-air {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 100%;
        background: #8fe39a;
        transition: background 0.2s;
      }
      #dr-air.mid { background: #f2c14b; }
      #dr-air.low { background: #ff6b55; }
      #dr-hr {
        position: absolute;
        right: 11px;
        top: 9px;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
        color: #9aa089;
      }
      #dr-hr b { color: #ef6a5b; font-size: 14px; }
      #dr-hr.up { color: #f2c14b; }
      #dr-hr.hi { color: #ff6b55; }
      #dr-breath small {
        display: block;
        font-size: 11.5px;
        font-weight: 500;
        color: #9aa089;
        text-transform: none;
        letter-spacing: 0;
        margin-top: 3px;
      }
      #dr-lungs {
        position: absolute;
        left: 12px;
        top: 14px;
        bottom: 14px;
        width: 20px;
        border-radius: 10px;
        background: #262b20;
        overflow: hidden;
      }
      #dr-lung {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        background: #c9cfd6;
        height: 0%;
      }
      #dr-breath.pause { border-color: #7fd08a; }
      #dr-breath.pause #dr-lungs { outline: 2px solid #7fd08a; }
      #dr-breath.on { background: rgba(35, 42, 38, 0.94); border-color: #38d6f5; }
      #dr-breath.gasp { border-color: #ef6a5b; color: #ef6a5b; }
      #dr-trig {
        width: 124px;
        border-radius: 16px;
        border: 1px solid #343a2c;
        background: radial-gradient(120% 90% at 50% 10%, #1d2118, #121410);
        position: relative;
        touch-action: none;
        pointer-events: auto;
        -webkit-touch-callout: none;
        overflow: hidden;
      }
      #dr-trig::before {
        content: "TRIGGER";
        position: absolute;
        top: 7px;
        left: 0;
        right: 0;
        text-align: center;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.14em;
        color: #9aa089;
        z-index: 2;
      }
      #dr-trgv {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
      #dr-rail, #dr-wall, #dr-knob {
        display: none !important;
      }
      #dr-trig.actmode #dr-trgv {
        display: none !important;
      }
      #dr-aim-hint {
        position: absolute;
        left: 50%;
        top: 44%;
        transform: translate(-50%, -50%);
        z-index: 4;
        pointer-events: none;
        text-align: center;
        padding: 12px 16px;
        border-radius: 14px;
        background: rgba(10, 12, 9, 0.76);
        border: 1px solid rgba(255, 240, 210, 0.22);
        width: min(268px, 76%);
      }
      #dr-aim-hint[hidden] { display: none !important; }
      #dr-aim-hint b {
        display: block;
        font-size: 15px;
        font-weight: 800;
        letter-spacing: 0.06em;
        color: #ffd27f;
      }
      #dr-aim-hint span {
        display: block;
        margin-top: 5px;
        font-size: 12px;
        line-height: 1.38;
        color: #e9e6d8;
      }
      #dr-aim-hint i {
        display: block;
        width: 30px;
        height: 30px;
        margin: 0 auto 7px;
        border-radius: 50%;
        border: 2px solid #ffd27f;
        background: rgba(255, 210, 127, 0.20);
        animation: drAimSwipe 1.6s ease-in-out infinite;
      }
      @keyframes drAimSwipe { 0%, 100% { transform: translateX(-42px); } 50% { transform: translateX(42px); } }
      #dr-lpvo-zoom {
        position: absolute;
        right: 144px;
        bottom: calc(204px + env(safe-area-inset-bottom, 0px));
        z-index: 5;
        min-height: 42px;
        min-width: 68px;
        border-radius: 999px;
        border: 1px solid #f0a93b;
        background: rgba(20, 24, 17, 0.92);
        color: #ffcf7a;
        font-size: 12.5px;
        font-weight: 800;
        padding: 0 12px;
        cursor: pointer;
        pointer-events: auto;
      }
      #dr-lpvo-zoom[hidden] { display: none !important; }
      #dr-pRifleInfo {
        font-size: 11.5px;
        line-height: 1.35;
        color: #cbd5e1;
        padding: 6px 9px;
        border-radius: 7px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(240, 169, 59, 0.24);
      }
      #dr-act {
        position: absolute;
        inset: 0;
        display: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 6px;
        text-align: center;
        background: radial-gradient(120% 90% at 50% 20%, #2a2416, #14120c);
      }
      #dr-trig.actmode #dr-act { display: flex; }
      #dr-trig.actmode #dr-knob, #dr-trig.actmode #dr-rail, #dr-trig.actmode #dr-wall, #dr-trig.actmode::before { display: none; }
      #dr-wpn { width: min(104px, 95%); height: auto; }
      #dr-act .arrow { font-size: 32px; font-weight: 900; line-height: 1; color: #ffcf7a; }
      #dr-act b { font-size: 14px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: #f8fafc; }
      #dr-act small { font-size: 10.5px; font-weight: 700; letter-spacing: 0.09em; color: #9aa089; text-transform: uppercase; }
      #dr-act .dots { display: flex; gap: 4px; margin-top: 2px; }
      #dr-act .dots i { width: 6px; height: 6px; border-radius: 50%; background: rgba(255, 255, 255, 0.18); display: block; }
      #dr-act .dots i.done { background: #7fd08a; }
      #dr-act .dots i.now { background: #f0a93b; }
      #dr-act.bad { animation: drShake 0.25s; }
      @keyframes drShake { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
      .dr-toggle {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        font-size: 13px;
        color: #e9e6d8;
        padding: 2px 0;
      }
      .dr-toggle small { display: block; font-size: 11px; color: #9aa089; margin-top: 2px; }
      .dr-sw {
        width: 48px;
        height: 28px;
        border-radius: 999px;
        border: 1px solid #343a2c;
        background: #141811;
        position: relative;
        flex: 0 0 auto;
        cursor: pointer;
      }
      .dr-sw::after {
        content: "";
        position: absolute;
        left: 3px;
        top: 3px;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: #8a8a7a;
        transition: transform 0.15s, background 0.15s;
      }
      .dr-sw[aria-pressed="true"] { border-color: rgba(127, 208, 138, 0.55); background: rgba(127, 208, 138, 0.18); }
      .dr-sw[aria-pressed="true"]::after { transform: translateX(20px); background: #7fd08a; }
      #dr-pulseBox {
        border-radius: 12px;
        border: 1px solid rgba(255, 107, 85, 0.4);
        background: rgba(255, 107, 85, 0.08);
        padding: 12px;
        display: grid;
        gap: 8px;
      }
      .dr-puRead { display: flex; align-items: center; gap: 12px; }
      .dr-puRead b { font-size: 42px; font-weight: 900; line-height: 1; color: #ff6b55; min-width: 78px; }
      .dr-puRead span { font-size: 12.5px; color: #cbd5e1; }
      .dr-puBtns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
      .dr-puBtns .dr-chip { min-height: 44px; font-size: 12px; display: flex; align-items: center; justify-content: center; text-align: center; }
      #dr-dCoach {
        border-radius: 12px;
        background: #1c2018;
        border: 1px solid #343a2c;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      #dr-dCoach .lab { font-size: 11px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #9aa089; }
      #dr-dCoach .coachList { margin: 0; padding-left: 18px; font-size: 13.5px; line-height: 1.45; color: #e9e6d8; }
      #dr-dCoach .coachList li { margin-bottom: 5px; }
      #dr-dCoach .fine { margin: 0; font-size: 12.5px; color: #9aa089; }
      #dr-dCoach .coachDrill { margin: 0; font-size: 13.5px; font-weight: 700; color: #f0a93b; }
      #dr-dCoach .coachSay { display: none; margin: 0; font-size: 14px; color: #e9e6d8; border-left: 3px solid #f0a93b; padding-left: 10px; }
      #dr-dCoach .coachSay.on { display: block; }
      #dr-dCoach .tapeCv { display: block; width: 100%; height: auto; border-radius: 9px; background: #12140f; border: 1px solid #2d3326; }
      #dr-dCoach .tapeCap { margin: 0; font-size: 12px; line-height: 1.4; color: #9aa089; }
      #dr-dCoach .row { display: flex; gap: 6px; }
      #dr-dCoach .row .ghost { flex: 1; min-height: 42px; border-radius: 8px; border: 1px solid #3c4333; background: #141811; color: #f0a93b; font-weight: 800; font-size: 13px; cursor: pointer; }
      #dr-hxl { position: absolute; left: -99px; top: 0; width: 1px; height: 1px; overflow: hidden; }
      #dr-hx { opacity: 0; pointer-events: none; width: 1px; height: 1px; }

      .dr-ov {
        position: absolute;
        inset: 0;
        z-index: 12;
        background: rgba(12, 15, 11, 0.94);
        backdrop-filter: blur(10px);
        display: grid;
        align-items: start;
        justify-items: center;
        padding: 18px 14px 28px;
        overflow-y: auto;
        touch-action: pan-y;
        pointer-events: auto;
      }
      .dr-ov[hidden] { display: none !important; }
      .dr-card {
        width: 100%;
        max-width: 430px;
        display: grid;
        gap: 11px;
      }
      .dr-card h1 {
        font-size: 38px;
        font-weight: 900;
        line-height: 1;
        letter-spacing: 0.05em;
        color: #f0a93b;
        margin: 4px 0 0;
      }
      .dr-metaRow {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .dr-tag {
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: #9aa089;
        margin: 0;
      }
      #dr-mStreak {
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.07em;
        text-transform: uppercase;
        color: #9aa089;
        padding: 3px 9px;
        border-radius: 999px;
        background: #1c2018;
        border: 1px solid #343a2c;
      }
      #dr-mStreak.hot { color: #7fd08a; border-color: rgba(127, 208, 138, 0.45); }
      .dr-chall {
        padding: 8px 12px;
        border-radius: 9px;
        background: rgba(240, 169, 59, 0.14);
        border: 1px solid #f0a93b;
        color: #f0a93b;
        font-weight: 800;
        font-size: 16px;
        letter-spacing: 0.04em;
        text-align: center;
      }
      .dr-chall[hidden] { display: none !important; }
      .dr-how {
        margin: 0;
        padding: 11px 12px 11px 28px;
        border-radius: 10px;
        background: #1c2018;
        font-size: 13px;
        line-height: 1.42;
        color: #e9e6d8;
      }
      .dr-card label {
        display: grid;
        gap: 4px;
        font-size: 12px;
        color: #9aa089;
      }
      .dr-card input {
        min-height: 48px;
        border-radius: 8px;
        border: 1px solid #343a2c;
        background: #1c2018;
        color: #e9e6d8;
        font-size: 18px;
        font-weight: 700;
        letter-spacing: 0.04em;
        padding: 0 12px;
        user-select: text;
        -webkit-user-select: text;
      }
      .dr-big {
        min-height: 54px;
        border-radius: 10px;
        border: 1px solid #f0a93b;
        background: #f0a93b;
        color: #12140f;
        font-weight: 900;
        font-size: 18px;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        cursor: pointer;
      }
      .dr-big.ghost { background: transparent; color: #f0a93b; }
      .dr-big:disabled { border-color: #343a2c; background: #1c2018; color: #9aa089; cursor: not-allowed; }
      .dr-row { display: flex; gap: 8px; }
      .dr-row > * { flex: 1; }
      .dr-pracBox {
        display: grid;
        gap: 8px;
        padding: 10px 12px;
        border-radius: 10px;
        background: #1c2018;
        border: 1px solid #343a2c;
      }
      .dr-pracRow { display: grid; gap: 4px; }
      .dr-pracRow i { font-size: 11px; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase; color: #9aa089; font-style: normal; }
      .dr-chips { display: flex; gap: 5px; }
      .dr-chip {
        flex: 1;
        min-height: 44px;
        font-size: 13px;
        font-weight: 700;
        padding: 0 8px;
        border-radius: 8px;
        border: 1px solid #343a2c;
        background: #141811;
        color: #9aa089;
        cursor: pointer;
      }
      .dr-chip[aria-pressed="true"] { color: #12140f; background: #f0a93b; border-color: #f0a93b; }
      .dr-board {
        border-radius: 10px;
        background: #1c2018;
        padding: 10px 12px;
        font-size: 13px;
      }
      .dr-board h2 { font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; color: #9aa089; margin: 0 0 6px; }
      .dr-board div { display: flex; gap: 8px; padding: 3px 0; font-variant-numeric: tabular-nums; }
      .dr-board div b { flex: 1; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .dr-board div.me { color: #f0a93b; }
      .dr-fine { font-size: 11.5px; line-height: 1.4; color: #9aa089; margin: 0; }
      #dr-dCardWrap {
        border-radius: 12px;
        overflow: hidden;
        border: 1px solid #343a2c;
        background: #141711;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
      }
      #dr-dCard { display: block; width: 100%; height: auto; }
      @media (orientation: landscape) and (max-height: 520px) {
        #dr-hands { height: 148px; }
        #dr-coach { bottom: calc(164px + env(safe-area-inset-bottom, 0px)); }
      }
    `;
    document.head.appendChild(st);
  }

  _mountDom() {
    const root = document.createElement('div');
    root.id = 'daily-run-root';
    root.className = 'hidden';
    root.innerHTML = `
      <div id="dr-view">
        <canvas id="dr-scope"></canvas>
        <div id="dr-top">
          <div id="dr-tally">ZERO</div>
          <div class="dr-top-btns">
            <button class="dr-pill-btn on" id="dr-snd" aria-pressed="true">Sound on</button>
            <button class="dr-pill-btn exit" id="dr-exit-btn">&times; Doors</button>
          </div>
        </div>
        <div id="dr-tally-pips" hidden></div>
        <div id="dr-hud-sub">
          <div id="dr-mags"></div>
          <div id="dr-wind"></div>
        </div>
        <div id="dr-call" aria-live="polite"><b></b><small></small></div>
        <div id="dr-hint">Drag anywhere to aim · Hold breath pad or pause 0.18 s · Right: slide trigger</div>
        <div id="dr-aim-hint" hidden><i></i><b>DRAG ANYWHERE TO AIM</b><span>Slide on the range or breath pad. Flick toward a target to swing close; pause 0.18 s to hold breath.</span></div>
        <button id="dr-lpvo-zoom" hidden type="button" title="Cycle LPVO magnification">LPVO 4x</button>
        <div id="dr-banner"></div>
        <div id="dr-coach">
          <div id="dr-ctext"><b></b><span></span></div>
          <div id="dr-zbtns">
            <button id="dr-zAdjust">Adjust</button>
            <button id="dr-zLeave">Leave the sights</button>
          </div>
        </div>
        <div id="dr-hands">
          <button id="dr-breath" aria-label="Hold breath">
            <div id="dr-lungs"><div id="dr-lung"></div></div>
            <div id="dr-airbar"><div id="dr-air"></div></div>
            <span id="dr-bLabel">Breathing in</span>
            <small id="dr-bSub">hold to stop</small>
            <span id="dr-hr"><b>&#9829;</b> <span id="dr-hrN">115</span></span>
          </button>
          <div id="dr-trig" role="slider" aria-label="Trigger slide">
            <canvas id="dr-trgv" aria-hidden="true"></canvas>
            <div id="dr-rail"></div>
            <div id="dr-wall"></div>
            <div id="dr-knob">PRESS</div>
            <div id="dr-act">
              <canvas id="dr-wpn" width="360" height="132" aria-hidden="true"></canvas>
              <div class="arrow" id="dr-aArrow">&#8595;</div>
              <b id="dr-aLab">Drop mag</b>
              <small id="dr-aHow">swipe down</small>
              <div class="dots" id="dr-aDots"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="dr-ov" id="dr-menu">
        <div class="dr-card">
          <h1>HOLDTRACE</h1>
          <div class="dr-metaRow">
            <p class="dr-tag">Daily run · 3D Range · <span id="dr-mDate"></span></p>
            <span id="dr-mStreak"></span>
          </div>
          <div class="dr-chall" id="dr-mChall" hidden></div>
          <details class="dr-rules-details" style="margin:6px 0;">
            <summary style="cursor:pointer;font-size:11.5px;font-weight:800;color:#ffcf7a;min-height:44px;display:flex;align-items:center;">Course Rules &amp; Scoring (40 Pop-Up Silhouettes) &#9662;</summary>
            <ol class="dr-how">
              <li id="dr-rule-zero"><b>Zero.</b> ${(() => { const dz = E.DAILY.zero; const w = ['', 'one', 'two', 'three', 'four', 'five', 'six'][dz.groups] || String(dz.groups); return `${dz.seconds} seconds, ${w} ${dz.groups === 1 ? 'group' : 'groups'} of ${dz.rounds_per_group}`; })()} at the 25 m paper. After each group: adjust the sights or leave them.</li>
              <li><b>Run.</b> ${E.DAILY.targets} 3D pop-up targets, ${E.DAILY.rounds} rounds, 50 to 300 m. Opening shot standing unsupported, then four 10-round magazines across positions.</li>
              <li><b>Pairs pay 1.5x, triples 2x</b>, only if you drop every one of them. Faster hits score more.</li>
              <li><b>Center circle pays full, edge pays half.</b> Breathing moves the sight: press in the pause. Hold high at 250 and 300 m.</li>
              <li><b>Drag anywhere</b> or on the breath pad to aim. <b>Right thumb</b> slides the trigger (hold and ease to green to ride the reset), reloads, clears, and unloads on cease fire.</li>
            </ol>
          </details>
          <label>Name on the board<input id="dr-nm" maxlength="16" autocomplete="off" autocapitalize="characters" placeholder="YOUR NAME"></label>
          <button class="dr-big" id="dr-goRec">Today's record run</button>
          <div class="dr-pracBox">
            <div class="dr-pracRow"><i>Practice rifle (never affects record run)</i>
              <div class="dr-chips" id="dr-pRifle">
                <button class="dr-chip" data-rifle="standard" aria-pressed="true">Standard Issue</button>
                <button class="dr-chip" data-rifle="bench" aria-pressed="false">My Bench Build</button>
              </div>
              <div id="dr-pRifleInfo">Standard modeled carbine (Mil-Spec trigger, select optic below)</div>
            </div>
            <div class="dr-pracRow"><i>Practice difficulty (heart rate)</i>
              <div class="dr-chips" id="dr-pDiff">
                <button class="dr-chip" data-hr="70" aria-pressed="false">Easy · 70</button>
                <button class="dr-chip" data-hr="95" aria-pressed="true">Medium · 95</button>
                <button class="dr-chip" data-hr="115" aria-pressed="false">Hard · 115</button>
              </div>
            </div>
            <div class="dr-pracRow"><i>Practice optic</i>
              <div class="dr-chips" id="dr-pOptic" style="flex-wrap:wrap;">
                <button class="dr-chip" data-optic="red_dot" aria-pressed="true">1x Red Dot</button>
                <button class="dr-chip" data-optic="chevron_bdc" aria-pressed="false">4x Chevron</button>
                <button class="dr-chip" data-optic="lpvo" aria-pressed="false">1-6x LPVO</button>
                <button class="dr-chip" data-optic="irons" aria-pressed="false">Iron Sights</button>
              </div>
            </div>
            <div class="dr-toggle">
              <span>My real pulse<small>Stress shoot: measure pulse via camera, clip or tap along</small></span>
              <button class="dr-sw" id="dr-pPulse" aria-pressed="false" aria-label="My real pulse"></button>
            </div>
            <button class="dr-big ghost" id="dr-goPrac">Practice run</button>
          </div>
          <div class="dr-toggle">
            <span>Tilt to aim <small id="dr-tiltState" style="display:inline;color:#9aa089"></small><small>Tip and turn phone like a rifle. Drag still aims.</small></span>
            <button class="dr-sw" id="dr-mTilt" aria-pressed="false" aria-label="Tilt to aim"></button>
          </div>
          <div class="dr-board" id="dr-mBoard"></div>
          <p class="dr-fine">Everyone gets the same modeled rifle, red dot, ${E.dailyDifficulty(E.DAILY.record_difficulty).heartRate} BPM heart rate, sight error and ${E.DAILY.targets} targets on the record run. One record run a day on this phone, honor system. MODELED simulation and game for entertainment only.</p>
          <div class="dr-row">
            <button class="dr-chip" id="dr-mSnd" aria-pressed="true" style="flex:1;color:#12140f;background:#7fd08a;border-color:#7fd08a;">Sound on</button>
            <button class="dr-chip" id="dr-mExit" style="flex:1;">Back to Doors</button>
          </div>
        </div>
      </div>

      <div class="dr-ov" id="dr-pulseModal" hidden>
        <div class="dr-card">
          <h1>REAL PULSE</h1>
          <p class="dr-tag">Practice stress shoot · Camera / Clip / Tap</p>
          <div id="dr-pulseBox">
            <p class="dr-fine">Do 15 push-ups, then read your pulse. Your heart rate drives breath cadence, pause length, and pulse bounce. Not a medical device.</p>
            <div class="dr-puRead"><b id="dr-puBpm">--</b><span>beats per minute<br><small id="dr-puSrc">no reading yet</small></span></div>
            <div class="dr-puBtns">
              <button class="dr-chip" id="dr-puLive">Camera, live</button>
              <label class="dr-chip" for="dr-puClip">Record 10 s clip<input type="file" id="dr-puClip" accept="video/*" capture="environment" hidden></label>
              <button class="dr-chip" id="dr-puTap">Tap each beat</button>
            </div>
            <p class="dr-fine" id="dr-puStatus" style="min-height:1.3em"></p>
          </div>
          <button class="dr-big" id="dr-puGo">To the firing line</button>
          <button class="dr-big ghost" id="dr-puBack">Back to menu</button>
        </div>
      </div>

      <div class="dr-ov" id="dr-done" hidden>
        <div class="dr-card">
          <div id="dr-dCardWrap"><canvas id="dr-dCard" width="840" height="560" aria-label="Holdtrace Daily Run result card"></canvas></div>
          <div id="dr-dCoach"></div>
          <button class="dr-big" id="dr-dShare">Save / Share Picture</button>
          <button class="dr-big ghost" id="dr-dChallengeBtn">Beat My Score Link</button>
          <div class="dr-row">
            <button class="dr-big ghost" id="dr-dPrac">Practice</button>
            <button class="dr-big ghost" id="dr-dMenu">Menu</button>
            <button class="dr-big ghost" id="dr-dDoors">Doors</button>
          </div>
          <div class="dr-board" id="dr-dBoard"></div>
          <p class="dr-fine">To claim a record score, screen record the run and show this card with the code at the end. MODELED simulation for entertainment only.</p>
        </div>
      </div>
      <label for="dr-hx" id="dr-hxl" aria-hidden="true"><input type="checkbox" id="dr-hx" switch tabindex="-1"></label>
    `;
    document.body.appendChild(root);
    this._root = root;
    this._scope = root.querySelector('#dr-scope');
    this._ctx = this._scope.getContext('2d');
  }

  $(sel) { return this._root?.querySelector(sel) || null; }

  _bindEvents() {
    const root = this._root;
    const view = this.$('#dr-view');
    const trig = this.$('#dr-trig');
    const breathBtn = this.$('#dr-breath');

    // Prevent showcase orbit/raycaster handlers from seeing Daily Run touches/clicks
    for (const ev of ['pointerdown', 'pointerup', 'click', 'wheel']) {
      root.addEventListener(ev, (e) => e.stopPropagation());
    }

    // Unlock audio synchronously on every gesture inside Daily Run
    for (const ev of ['touchstart', 'pointerdown', 'touchend', 'pointerup', 'click']) {
      root.addEventListener(ev, () => this._unlockAudio(), { passive: true, capture: true });
    }

    // Keep phone from scrolling or swipe-navigating during aiming/trigger slide
    for (const el of [trig, view, breathBtn]) {
      for (const ev of ['touchstart', 'touchmove']) {
        el.addEventListener(ev, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
      }
    }

    // Drag anywhere on the range OR on the breath pad to move the rifle (Section 15 smooth movement)
    const isAimZone = (e) => {
      if (this.G.mode !== 'zero' && this.G.mode !== 'run') return false;
      if (e.target.closest('#dr-trig, #dr-zbtns, #dr-top, #dr-lpvo-zoom, .dr-ov')) return false;
      if (e.target.closest('#dr-breath')) return true;
      if (e.target.closest('button, a, input')) return false;
      return true;
    };

    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha == null || e.beta == null) return;
      this._tiltSample = { xDeg: e.alpha, yDeg: e.beta };
    });

    const aimMove = (dx, dy, ts) => {
      const S = this.S;
      if (Math.hypot(dx, dy) > 1.2) this._lastMoveT = S.t;
      if (!this.isRun()) {
        S.aim.x -= (dx / this._ppm) * 0.45;
        S.aim.y -= (dy / this._ppm) * 0.45;
        this._aimTravel += Math.hypot(dx, dy);
        return;
      }
      const dtm = Math.max(4, Math.min(60, ts - this._aimT));
      this._aimT = ts;
      const v = Math.hypot(dx, dy) / dtm;
      const flickMoa = Math.min(3.4, Math.pow(Math.max(0, v - 0.07), 1.2) * 7.2);
      const magScale = S.optic === 'chevron_bdc'
        ? E.RETICLES.chevron_bdc.magnification * 0.6
        : S.optic === 'lpvo'
          ? Math.max(1, (this._stats?.activeMag || 4) * 0.6)
          : 1;
      let g = 0.75 / (this._ppm * magScale) + flickMoa;
      const F = E.DAILY.lane_limit_moa + 40;
      if (S.glide) return;
      this._aimTravel += Math.hypot(dx, dy);
      if (this._aimTravel > 160) {
        const ah = this.$('#dr-aim-hint');
        if (ah && !ah.hidden) {
          ah.hidden = true;
          store.set('ht_aimhint2', true);
        }
      }
      const vis = this._upTargets();
      // Flick toward a standing target: swing to it and stop ~1.5 target widths short so the shooter finishes the aim
      if (v > 0.6 && vis.length) {
        const magD = Math.hypot(dx, dy) || 1;
        const ux = -dx / magD;
        const uy = -dy / magD;
        let best = null;
        let bs = 0;
        for (const t of vis) {
          const tx = t.xMoa - S.aim.x;
          const ty = t.yMoa - S.aim.y;
          const d = Math.hypot(tx, ty);
          if (d < t.halfWidthMoa * 3) continue;
          const c = (tx * ux + ty * uy) / d;
          const score = c / (1 + d / 200);
          if (c > 0.8 && score > bs) {
            bs = score;
            best = { t, tx, ty, d };
          }
        }
        if (best) {
          const k = 1 - Math.min(0.5, (best.t.halfWidthMoa * 1.6) / best.d);
          S.glide = {
            fx: S.aim.x,
            fy: S.aim.y,
            tx: S.aim.x + best.tx * k,
            ty: S.aim.y + best.ty * k,
            t0: S.t,
            dur: 0.13 + Math.min(0.1, best.d / 1500),
          };
          S.aimVel = 200;
          return;
        }
      }
      // Slow drag near a target: 50% settle damping inside the target silhouette
      if (v < 0.3) {
        for (const t of vis) {
          const d = Math.max(Math.abs(S.aim.x - t.xMoa) / t.halfWidthMoa, Math.abs(S.aim.y - t.yMoa) / t.halfHeightMoa);
          if (d < 2.5) {
            g *= d < 1 ? 0.5 : 0.5 + (0.5 * (d - 1)) / 1.5;
            break;
          }
        }
      }
      S.aimVel = Math.max(S.aimVel || 0, (Math.hypot(dx, dy) * g) / (dtm / 1000));
      S.aim.x = Math.max(-F, Math.min(F, S.aim.x - dx * g));
      S.aim.y = Math.max(-40, Math.min(34, S.aim.y - dy * g));
    };

    root.addEventListener('pointerdown', (e) => {
      if (isAimZone(e) && this._leftPtr === null) {
        this._leftPtr = e.pointerId;
        this._leftOnPad = Boolean(e.target.closest('#dr-breath'));
        this._lastMoveT = this.S.t;
        this.S.breath.holding = this._leftOnPad || this._shiftHeld;
        this._bLast = [e.clientX, e.clientY];
        this._aimT = e.timeStamp;
        this.$('#dr-hint').style.display = 'none';
        try { (e.target.closest('#dr-breath') || view).setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.active) return;
      if (e.pointerId === this._leftPtr && this._bLast) {
        aimMove(e.clientX - this._bLast[0], e.clientY - this._bLast[1], e.timeStamp);
        this._bLast = [e.clientX, e.clientY];
      }
    });

    const padEnd = (e) => {
      if (e.pointerId === this._leftPtr) {
        this._leftPtr = null;
        this._leftOnPad = false;
        this._bLast = null;
        if (!this._shiftHeld) this.S.breath.holding = false;
      }
    };
    window.addEventListener('pointerup', padEnd);
    window.addEventListener('pointercancel', padEnd);

    // LPVO zoom cycle in Practice Run (1x -> 3x -> 6x) + mouse wheel zoom
    this.$('#dr-lpvo-zoom')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.G.record || this.S.optic !== 'lpvo') return;
      const cur = this._pracLpvoMag || 4;
      this._pracLpvoMag = cur < 2.2 ? 3 : cur < 5 ? 6 : 1;
      store.set('ht_prac_lpvo_mag', this._pracLpvoMag);
      this._syncLpvoZoomStats();
    });
    root.addEventListener('wheel', (e) => {
      if (!this.active || this.G.record || this.S.optic !== 'lpvo' || !this._liveMode()) return;
      e.preventDefault();
      const step = -e.deltaY * 0.005;
      this._pracLpvoMag = Math.max(1, Math.min(6, Number(((this._pracLpvoMag || 4) + step).toFixed(1))));
      store.set('ht_prac_lpvo_mag', this._pracLpvoMag);
      this._syncLpvoZoomStats();
    }, { passive: false });

    // Trigger slide, Engine 3.2 riding-the-reset & right-pad rifle action gestures
    trig.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (this._padMode === 'off') return;
      try { trig.setPointerCapture(e.pointerId); } catch (_) {}
      if (this._padMode !== 'trigger') {
        this._actStart = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
        return;
      }
      if (this.G.mode !== 'zero' && this.G.mode !== 'run' && this.G.mode !== 'cease') return;
      if (this.S.pending) {
        this.$('#dr-ctext b').textContent = 'Decide first: adjust, or leave the sights.';
        this.$('#dr-zbtns').animate?.([{ transform: 'scale(1.04)' }, { transform: 'scale(1)' }], 250);
        this._buzz(12);
        return;
      }
      if (this.S.ft && !this.S.ft.done) {
        this._finishFollowThrough((performance.now() - this.S.ft.t0) / 1000);
      }
      this.S.mustLift = false;
      this.S.held = null;
      trig.classList.remove('hold');
      this.$('#dr-knob').textContent = 'PRESS';
      this._tp = {
        id: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        x: e.clientX,
        y: e.clientY,
        t0: performance.now(),
        samples: [{ t: 0, y: 0, x: 0 }],
        walled: false,
        through: false,
        moved: false,
        grit: null,
        len: this._slideLen(e.clientY),
      };
      trig.classList.add('live');
    });

    trig.addEventListener('pointermove', (e) => {
      const t = (this._tp && e.pointerId === this._tp.id)
        ? this._tp
        : (this.S.held && e.pointerId === this.S.held.id)
          ? this.S.held
          : null;
      if (t) {
        t.x = e.clientX;
        t.y = e.clientY;
        t.moved = true;
      }
    });

    const tEnd = (e) => {
      if (this._actStart && (!e || e.pointerId === undefined || e.pointerId === this._actStart.id)) {
        const g = this._classify(this._actStart, { x: e?.clientX ?? this._actStart.x, y: e?.clientY ?? this._actStart.y }, performance.now() - this._actStart.t);
        this._actStart = null;
        if (this._padMode !== 'trigger') this.doStep(g);
        return;
      }
      const mine = (this._tp && (!e || e.pointerId === undefined || e.pointerId === this._tp.id))
        || (this.S.held && (!e || e.pointerId === undefined || e.pointerId === this.S.held.id));
      if (!mine && !(this.S.mustLift && !this._tp && !this.S.held)) return;
      if (this._tp && !this._tp.fromReset && Math.abs(this._tp.y - this._tp.y0) < 14 && !this.S.pending && this._padMode === 'trigger') {
        this.$('#dr-coach').className = 'mid';
        this._setCoach('Slide it down. Do not tap.', '');
      }
      this._liftTrigger();
    };
    trig.addEventListener('pointerup', tEnd);
    trig.addEventListener('pointercancel', tEnd);
    trig.addEventListener('lostpointercapture', tEnd);

    // Desktop keyboard support (Shift = breath hold, Space = smooth trigger press)
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Shift') {
        this._shiftHeld = true;
        this.S.breath.holding = true;
      }
      if ((e.code === 'Space' || e.key === ' ') && !e.repeat && (this.G.mode === 'zero' || this.G.mode === 'run') && this._padMode === 'trigger') {
        e.preventDefault();
        if (this.S.pending) return;
        this._spaceSqueeze = { t0: performance.now(), samples: [], fired: false };
        trig.classList.add('live');
      }
    });
    window.addEventListener('keyup', (e) => {
      if (!this.active) return;
      if (e.key === 'Shift') {
        this._shiftHeld = false;
        if (this._leftPtr === null) this.S.breath.holding = false;
      }
      if (e.code === 'Space' || e.key === ' ') {
        if (this._spaceSqueeze) this._spaceSqueeze = null;
        if (this.S.ft && !this.S.ft.done) this._finishFollowThrough((performance.now() - this.S.ft.t0) / 1000);
        trig.classList.remove('live', 'hold');
        this.$('#dr-knob').textContent = this.S.pending ? 'DECIDE' : 'PRESS';
        this._setKnob(0, 0);
      }
    });

    // Zero decisions & Menu/Result buttons
    this.$('#dr-zAdjust').onclick = () => this._nextGroup(true);
    this.$('#dr-zLeave').onclick = () => this._nextGroup(false);

    this.$('#dr-pRifle')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rifle]');
      if (!b) return;
      this._pracRifle = b.dataset.rifle === 'bench' ? 'bench' : 'standard';
      store.set('ht_prac_rifle', this._pracRifle);
      if (this._pracRifle === 'bench' && this.getBuildAndStats) {
        const { build } = this.getBuildAndStats();
        const optMap = { optic_reddot: 'red_dot', optic_prism4x: 'chevron_bdc', optic_lpvo: 'lpvo', optic_irons: 'irons' };
        if (build?.optic && optMap[build.optic]) {
          this._pracOptic = optMap[build.optic];
          store.set('ht_prac_optic', this._pracOptic);
        }
        if (Number.isFinite(build?.lpvoZoom)) {
          this._pracLpvoMag = build.lpvoZoom;
          store.set('ht_prac_lpvo_mag', this._pracLpvoMag);
        }
      }
      this._syncPracControls();
    });
    this.$('#dr-pDiff').onclick = (e) => {
      const b = e.target.closest('[data-hr]');
      if (!b) return;
      this._pracHr = Number(b.dataset.hr);
      store.set('ht_prac_hr', this._pracHr);
      this._syncPracControls();
    };
    this.$('#dr-pOptic').onclick = (e) => {
      const b = e.target.closest('[data-optic]');
      if (!b) return;
      this._pracOptic = b.dataset.optic;
      store.set('ht_prac_optic', this._pracOptic);
      this._syncPracControls();
    };

    this.$('#dr-pPulse').onclick = () => {
      this._pracPulse = !this._pracPulse;
      store.set('ht_prac_pulse', this._pracPulse);
      this._syncPracControls();
    };
    this.$('#dr-mTilt').onclick = async () => {
      if (!this._tiltOn) {
        let ok = true;
        try {
          if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
            ok = (await DeviceOrientationEvent.requestPermission()) === 'granted';
          }
        } catch (_) { ok = false; }
        if (!ok) {
          this.$('#dr-tiltState').textContent = 'not allowed on this device';
          return;
        }
      }
      this._tiltOn = !this._tiltOn;
      store.set('ht_tilt', this._tiltOn);
      this._tilt = null;
      this.$('#dr-tiltState').textContent = '';
      this._syncPracControls();
    };

    // Real pulse modal handlers (tools/holdtrace/js/pulse.js)
    this._pulse.onChange((p) => {
      this.$('#dr-puBpm').textContent = p.bpm ? Math.round(p.bpm) : '--';
      this.$('#dr-puSrc').textContent = p.bpm ? ({ live: 'live from camera', clip: 'from clip', tap: 'tapped' }[p.source] || '') : 'no reading yet';
      this.$('#dr-puStatus').textContent = p.status || '';
      this.$('#dr-puLive').textContent = p.live ? 'Stop camera' : 'Camera, live';
    });
    this.$('#dr-puLive').onclick = () => {
      this._unlockAudio();
      if (this._pulse.state.live) this._pulse.stopLive();
      else this._pulse.startLive();
    };
    this.$('#dr-puClip').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      this.$('#dr-puStatus').textContent = 'Reading your clip.';
      await this._pulse.analyzeClip(f, (u) => { this.$('#dr-puStatus').textContent = `Reading your clip: ${Math.round(u * 100)}%`; });
      e.target.value = '';
    };
    this.$('#dr-puTap').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this._pulse.tap();
      this._tick(700, 0.03, 0.06);
    });
    this.$('#dr-puGo').onclick = () => {
      this._realBpm = this._pulse.state.bpm ? Math.round(this._pulse.state.bpm) : null;
      this.$('#dr-pulseModal').hidden = true;
      this.startGame(false, null, true);
    };
    this.$('#dr-puBack').onclick = () => {
      if (this._pulse.state.live) this._pulse.stopLive();
      this.$('#dr-pulseModal').hidden = true;
      this.showMenu();
    };

    this.$('#dr-goRec').onclick = () => this.startGame(true);
    this.$('#dr-goPrac').onclick = () => this.startGame(false);
    this.$('#dr-dPrac').onclick = () => this.startGame(false);
    this.$('#dr-dMenu').onclick = () => this.showMenu();
    this.$('#dr-dDoors').onclick = () => { this.exit(); this.onReturnToDoors?.(); };
    this.$('#dr-mExit').onclick = () => { this.exit(); this.onReturnToDoors?.(); };
    this.$('#dr-exit-btn').onclick = () => { this.exit(); this.onReturnToDoors?.(); };

    const toggleSnd = () => {
      this._soundOn = !this._soundOn;
      this._syncSoundButtons();
      if (this._soundOn) {
        this._unlockAudio();
        this._tick(660, 0.12);
      }
    };
    this.$('#dr-snd').onclick = toggleSnd;
    this.$('#dr-mSnd').onclick = toggleSnd;

    this.$('#dr-dShare').onclick = async () => {
      const r = this.G.result;
      if (!r) return;
      const cv = this.$('#dr-dCard');
      const fname = `holdtrace-${this.G.record ? this.G.key : 'practice'}-${r.code}.png`;
      const url = this._challengeUrlFor(r.score, this.G.name);
      const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
      if (!blob) return;
      try {
        const file = new File([blob], fname, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: 'Holdtrace Daily', text: `Beat ${this.G.name}: ${r.score}`, url });
          this.$('#dr-dShare').textContent = 'Shared';
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
      const a = document.createElement('a');
      const obj = URL.createObjectURL(blob);
      a.href = obj;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(obj), 3000);
      this.$('#dr-dShare').textContent = 'Saved Picture';
    };

    this.$('#dr-dChallengeBtn').onclick = async () => {
      const r = this.G.result;
      if (!r) return;
      const url = this._challengeUrlFor(r.score, this.G.name);
      const title = `Beat ${this.G.name}: ${r.score}`;
      if (navigator.share) {
        try {
          await navigator.share({ title, text: `${title} on Holdtrace Daily`, url });
          this.$('#dr-dChallengeBtn').textContent = 'Challenge Sent';
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        this.$('#dr-dChallengeBtn').textContent = 'Link Copied';
      } catch (_) {
        this.$('#dr-dChallengeBtn').textContent = url;
      }
    };
  }

  _syncSoundButtons() {
    const on = this._soundOn;
    const b1 = this.$('#dr-snd');
    const b2 = this.$('#dr-mSnd');
    if (b1) {
      b1.setAttribute('aria-pressed', String(on));
      b1.classList.toggle('on', on);
      b1.textContent = on ? 'Sound on' : 'Sound off';
    }
    if (b2) {
      b2.setAttribute('aria-pressed', String(on));
      b2.textContent = on ? 'Sound on' : 'Sound off';
      b2.style.background = on ? '#7fd08a' : '#141811';
      b2.style.borderColor = on ? '#7fd08a' : '#343a2c';
      b2.style.color = on ? '#12140f' : '#9aa089';
    }
  }

  // ---- Lifecycle (enter / exit)
  enter() {
    if (this.active) return;
    this.active = true;
    document.body.classList.add('daily-run-active');
    this._root.classList.remove('hidden');

    window.SpeedTacPortal?.openDoor?.({ source: 'dailyRun' });
    if (typeof this.world?.openRangeDoor === 'function') {
      this.world.openRangeDoor();
    }
    if (this.scene.fog) {
      this._savedFogRef = this.scene.fog;
      this.scene.fog = null;
    }
    this._savedCamNear = this.camera.near;
    this._savedCamFar = this.camera.far;
    this.camera.near = 0.25;
    this.camera.far = 310;
    this.camera.updateProjectionMatrix();

    if (this.world?.arCycle3D?.group) {
      this._savedRigVisible = this.world.arCycle3D.group.visible;
      this.world.arCycle3D.group.visible = false;
    }
    const lr = window.__SPEEDTAC_DEBUG__?.liveRange;
    if (lr?.corridorGroup) {
      this._savedCorridorVisible = lr.corridorGroup.visible;
      lr.corridorGroup.visible = false;
    }

    this.dailyGroup.visible = true;
    this._lastWallMs = performance.now();
    this._unlockAudio();
    this.showMenu();
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    document.body.classList.remove('daily-run-active');
    this._root.classList.add('hidden');

    this._leftPtr = null;
    this._bLast = null;
    this._aimPtr = null;
    this._aimLast = null;
    this._tp = null;
    this._actStart = null;
    this._spaceSqueeze = null;
    this.S.breath.holding = false;
    this.S.mustLift = false;
    this._takeup(0);
    if (this._pulse?.state?.live) this._pulse.stopLive();
    this._setPad('off');

    this.dailyGroup.visible = false;
    this.zeroGroup.visible = false;
    this.targetsGroup.visible = false;

    if (this.world?.arCycle3D?.group) {
      this.world.arCycle3D.group.visible = this._savedRigVisible !== false;
    }
    const lr = window.__SPEEDTAC_DEBUG__?.liveRange;
    if (lr?.corridorGroup) {
      lr.corridorGroup.visible = this._savedCorridorVisible;
    }
    if (typeof this.world?.setDailyWindMph === 'function') {
      this.world.setDailyWindMph(null);
    }
    if (typeof this.world?.closeRangeDoor === 'function') {
      this.world.closeRangeDoor();
    }
    if (this._savedFogRef) {
      this.scene.fog = this._savedFogRef;
      this._savedFogRef = null;
    }
    this.camera.near = this._savedCamNear || 0.04;
    this.camera.far = this._savedCamFar || 150;
    this.camera.updateProjectionMatrix();
  }

  // ---- Helpers & State
  isZero() { return this.S.lane === 'zero'; }
  isRun() { return this.S.lane === 'run'; }
  _liveMode() { return this.G.mode === 'zero' || this.G.mode === 'run' || this.G.mode === 'cease'; }
  _shooterNow() {
    return {
      breathPattern: this.S.breathPattern,
      heartRate: this.S.bv ? this.S.bv.bpm : this.S.hr,
      beatPhase: this.S.bv ? this.S.bv.beatPhase : null,
    };
  }
  _windNow() {
    const G = this.G;
    if (!G.course?.wind || !E.dailyWindAt) return 0;
    return E.dailyWindAt(G.course.wind, (G.mode === 'run' || G.mode === 'cease') ? (this.S.t - G.t0) : this.S.t);
  }

  _syncPracControls() {
    const pRifle = this.$('#dr-pRifle');
    if (pRifle) {
      [...pRifle.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rifle === this._pracRifle)));
    }
    const rInfo = this.$('#dr-pRifleInfo');
    if (rInfo) {
      if (this._pracRifle === 'bench' && this.getBuildAndStats) {
        const { stats } = this.getBuildAndStats();
        rInfo.textContent = stats
          ? `My Bench Build: ${stats.parts.carrier.shortName} · ${stats.parts.trigger.shortName} · ${stats.parts.barrel.shortName} · ${stats.parts.buffer.shortName} Buffer`
          : 'My Bench Build equipped';
      } else {
        rInfo.textContent = 'Standard Issue: modeled baseline carbine (Mil-Spec trigger, select optic below)';
      }
    }
    [...this.$('#dr-pDiff').children].forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.hr) === this._pracHr)));
    [...this.$('#dr-pOptic').children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.optic === this._pracOptic)));
    this.$('#dr-pPulse')?.setAttribute('aria-pressed', String(this._pracPulse));
    this.$('#dr-mTilt')?.setAttribute('aria-pressed', String(this._tiltOn));
  }

  _showCall(cls, big, small) {
    const c = this.$('#dr-call');
    if (!c) return;
    c.className = 'on ' + cls;
    c.firstElementChild.textContent = big;
    c.lastElementChild.textContent = small || '';
    clearTimeout(this._callTimer);
    this._callTimer = setTimeout(() => c.classList.remove('on'), 1500);
  }

  // ---- Weapon Action Pad (Reloads, Dummy Round IA, Cease Fire Unload & Show Clear)
  _setPad(mode, list = []) {
    this._padMode = mode;
    this._steps = list.slice();
    this._stepIdx = 0;
    this._stepT0 = this.S.t;
    const trig = this.$('#dr-trig');
    if (trig) trig.classList.toggle('actmode', mode !== 'trigger' && mode !== 'off');
    if (mode === 'trigger') {
      const knob = this.$('#dr-knob');
      if (knob) knob.textContent = (this.S.zero && this.S.zero.roundsFired) ? 'PRESS' : 'SLIDE ↓';
      this._setKnob(0, 0);
    }
    this._renderAct();
  }

  _drawWeaponState(focus) {
    const cv = this.$('#dr-wpn');
    const w = this.S.weapon;
    if (!cv || !w) return;
    const g = cv.getContext('2d');
    const W = cv.width;
    const H = cv.height;
    g.clearRect(0, 0, W, H);
    const amber = '#f2c14b';
    const steel = '#5b5f58';
    const dark = '#2a2c28';
    const glow = (on) => { g.shadowColor = on ? amber : 'transparent'; g.shadowBlur = on ? 14 : 0; };

    g.fillStyle = dark;
    g.fillRect(8, 40, 64, 30);
    g.fillRect(70, 46, 26, 22);
    g.fillStyle = steel;
    g.fillRect(96, 30, 150, 24);
    g.fillRect(96, 54, 120, 26);
    g.fillRect(246, 36, 100, 10);
    g.fillStyle = dark;
    g.fillRect(250, 26, 70, 30);

    g.fillStyle = '#121310';
    g.fillRect(150, 33, 70, 18);
    const back = w.bolt === 'locked';
    glow(focus === 'bolt');
    g.fillStyle = focus === 'bolt' ? '#d7c39a' : '#9a9a90';
    g.fillRect(back ? 132 : 158, 36, 52, 12);
    glow(false);

    glow(focus === 'chamber');
    const cx = 226;
    const cy = 42;
    if (w.stoppage === 'double_feed' || w.stoppage === 'double_feed_stripped') {
      g.fillStyle = '#c9a24a';
      g.save();
      g.translate(cx, cy);
      g.rotate(-0.35);
      g.fillRect(-14, -4, 26, 7);
      g.rotate(0.6);
      g.fillRect(-14, -1, 26, 7);
      g.restore();
    } else if (w.chamber !== 'empty') {
      g.fillStyle = '#c9a24a';
      g.fillRect(cx - 14, cy - 4, 22, 8);
      g.fillStyle = w.chamber === 'dummy' ? '#e0602e' : '#b0703a';
      g.beginPath();
      g.moveTo(cx + 8, cy - 4);
      g.lineTo(cx + 16, cy);
      g.lineTo(cx + 8, cy + 4);
      g.fill();
    } else {
      g.strokeStyle = focus === 'chamber' ? amber : 'rgba(255,255,255,0.28)';
      g.lineWidth = 2;
      g.strokeRect(cx - 14, cy - 5, 30, 10);
    }
    glow(false);

    glow(focus === 'mag');
    const mx = 150;
    const my = 80;
    const low = w.magIn != null && !w.magSeated ? 10 : 0;
    if (w.magIn != null) {
      g.fillStyle = focus === 'mag' ? '#8a8f7c' : '#6c7064';
      g.beginPath();
      g.moveTo(mx, my - 6 + low);
      g.lineTo(mx + 34, my - 6 + low);
      g.lineTo(mx + 40, my + 44 + low);
      g.lineTo(mx + 6, my + 44 + low);
      g.closePath();
      g.fill();
      const r = w.mags[w.magIn].rounds;
      g.fillStyle = '#c9a24a';
      for (let i = 0; i < Math.min(10, r); i++) {
        g.fillRect(mx + 8 + (i % 2) * 6, my + 36 + low - i * 4, 14, 3);
      }
    } else {
      g.setLineDash([5, 4]);
      g.strokeStyle = focus === 'mag' ? amber : 'rgba(255,255,255,0.3)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(mx, my - 6);
      g.lineTo(mx + 34, my - 6);
      g.lineTo(mx + 40, my + 44);
      g.lineTo(mx + 6, my + 44);
      g.closePath();
      g.stroke();
      g.setLineDash([]);
    }
    glow(false);
    g.font = '700 15px "Barlow Condensed", sans-serif';
    g.fillStyle = 'rgba(241,235,219,0.78)';
    g.fillText(back ? 'BOLT BACK' : 'BOLT FWD', 104, 22);
    g.fillText(w.magIn == null ? 'NO MAG' : w.magSeated ? 'MAG SEATED' : 'NOT SEATED', 200, 128);
  }

  _renderAct() {
    const mode = this._padMode;
    if (mode === 'empty') {
      this.$('#dr-aArrow').textContent = '-';
      this.$('#dr-aLab').textContent = 'Out of ammo';
      this.$('#dr-aHow').textContent = 'wait for cease fire';
      this.$('#dr-aDots').innerHTML = '';
      this._drawWeaponState(null);
      return;
    }
    if (!this._steps.length) return;
    const META = {
      drop: ['Drop mag', 'swipe down', '↓', 'mag'],
      insert: ['Insert mag', 'swipe up', '↑', 'mag'],
      release: ['Bolt catch', 'tap', '●', 'bolt'],
      tap: ['Tap mag', 'tap', '●', 'mag'],
      rack: ['Rack', 'pull down', '⇣', 'bolt'],
      lock: ['Lock bolt', 'press & hold', '■', 'bolt'],
      strip: ['Strip mag', 'swipe down', '↓', 'mag'],
      clear: ['Clear', 'swipe down', '⇣', 'bolt'],
      show: ['Show clear', 'tap', '●', 'chamber'],
    };
    const s = this._steps[Math.min(this._stepIdx, this._steps.length - 1)];
    const [lab, how, arrow, focus] = META[s] || ['Action', '', '●', null];
    this.$('#dr-aArrow').textContent = arrow;
    this.$('#dr-aLab').textContent = lab;
    this.$('#dr-aHow').textContent = how;
    this.$('#dr-aDots').innerHTML = this._steps
      .map((_, i) => `<i class="${i < this._stepIdx ? 'done' : i === this._stepIdx ? 'now' : ''}"></i>`)
      .join('');
    this._drawWeaponState(focus);
  }

  _classify(a, b, dt) {
    const dy = b.y - a.y;
    const dx = b.x - a.x;
    if (Math.abs(dy) < 16 && Math.abs(dx) < 16) return dt > 520 ? 'hold' : 'tapg';
    if (dy > 70) return 'downlong';
    if (dy > 34) return 'down';
    if (dy < -34) return 'up';
    return 'none';
  }

  doStep(gesture) {
    const s = this._steps[this._stepIdx];
    if (!s) return false;
    const WANT = {
      drop: 'down', insert: 'up', release: 'tapg', tap: 'tapg',
      rack: 'downlong', lock: 'hold', strip: 'down', clear: 'down', show: 'tapg',
    };
    const want = WANT[s];
    const okG = gesture === want || (want === 'down' && gesture === 'downlong');
    if (!okG) {
      const act = this.$('#dr-act');
      if (act) {
        act.classList.remove('bad');
        void act.offsetWidth;
        act.classList.add('bad');
      }
      this._buzz(12);
      return false;
    }
    const r = E.weaponAct(this.S.weapon, s, { seatingLatched: this._stats.seating.latched });
    this.S.weapon = r.w;
    ({
      drop: () => this._magOutSfx(),
      strip: () => this._magOutSfx(),
      insert: () => this._magInSfx(r.w.magSeated),
      release: () => this._boltReleaseSfx(),
      tap: () => this._tapSfx(),
      rack: () => this._rackSfx(),
      lock: () => this._lockBackSfx(),
      clear: () => this._rackSfx(),
      show: () => this._safetySfx(),
    })[s]?.();
    this._buzz(s === 'release' || s === 'rack' ? 30 : 15);
    if (s === 'insert' && r.event === 'out_of_magazines') {
      this._setPad('empty');
      return true;
    }
    if (s === 'insert' && this.isRun() && r.w.magIn != null && !r.reinserted && !(this.G.course?.opening && !this.G.openDone && r.w.magIn === 0)) {
      const nextPos = this.G.course?.positions?.[r.w.magIn] || this.G.course?.position;
      if (nextPos) this._setPosition(nextPos);
    }
    if (s === 'insert' && !r.w.magSeated && !this._steps.includes('tap')) {
      this._steps.splice(this._stepIdx + 1, 0, 'tap');
      this.$('#dr-coach').className = 'mid';
      this._setCoach('It did not lock.', 'Slap it home.');
    }
    if (s === 'rack' && r.event === 'still_jammed') {
      this.$('#dr-coach').className = 'bad';
      this._setCoach('Still down.', 'Remedial action: lock bolt back, strip mag, clear, reload.');
      this._setPad('remedial', ['lock', 'strip', 'clear', 'insert', 'release']);
      return true;
    }
    this._stepIdx++;
    this._renderAct();
    if (this._stepIdx >= this._steps.length) this._finishSteps();
    this._tally();
    return true;
  }

  _finishSteps() {
    const took = this.S.t - this._stepT0;
    const mode = this._padMode;
    if (mode === 'reload') {
      this.G.reloads.push(took);
      this.G.justReloaded = true;
    }
    if (mode === 'ia' || mode === 'remedial') {
      this.G.ia.push(took);
    }
    if (this.S.body && (mode === 'reload' || mode === 'ia' || mode === 'remedial')) {
      E.bodyEvent(this.S.body, mode === 'reload' ? 'reload' : 'malfunction');
    }
    this._setPad('trigger');
    this._newTrack();
    if (mode === 'unload') {
      this._setPad('off');
      this.G.notCleared = false;
      this._showCall('hit', 'CLEAR', `shown in ${took.toFixed(1)} s`);
      this.$('#dr-coach').className = 'good';
      this._setCoach('Weapon clear.', 'Finishing your score card.');
      this.finish();
      return;
    }
    if (mode === 'reload') {
      this.$('#dr-coach').className = took < 3 ? 'good' : 'mid';
      this._setCoach(`Reloaded in ${took.toFixed(1)} s.`, 'Back on target.');
    } else if (mode === 'ia' || mode === 'remedial') {
      this.$('#dr-coach').className = took < 2.5 ? 'good' : 'mid';
      this._setCoach(`Cleared in ${took.toFixed(1)} s.`, 'Reassess and press.');
    }
  }

  _setPosition(p) {
    if (!p || this.S.position === p) return;
    this.S.position = p;
    const parts = (POS_NAME[p] || p).split(' ');
    const magN = this.S.weapon && this.S.weapon.magIn != null ? this.S.weapon.magIn + 1 : 1;
    const mult = p !== 'prone_supported'
      ? ` · ${(E.positionSwayMult(p) / E.positionSwayMult('prone_supported')).toFixed(1)}x wobble of prone`
      : ' · steadiest';
    this._showCall('pos', parts[0].toUpperCase(), `${parts.slice(1).join(' ') || 'position'} · mag ${magN}/${this.G.course?.mags?.length || 4}${mult}`);
  }

  _prevDayKey(k) {
    return new Date(Date.parse(k + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
  }
  _getRecordDays() {
    const s = new Set(store.get('ht_streak_days_v1', []));
    for (const r of store.get('ht_board_v1', [])) {
      if (r && /^\d{4}-\d{2}-\d{2}$/.test(r.key)) s.add(r.key);
    }
    return s;
  }
  _recordDayDone(dayKey) {
    const s = this._getRecordDays();
    s.add(dayKey);
    store.set('ht_streak_days_v1', [...s].sort().slice(-400));
  }
  _currentStreak(todayKey) {
    const s = this._getRecordDays();
    let cur = s.has(todayKey) ? todayKey : this._prevDayKey(todayKey);
    let n = 0;
    while (s.has(cur)) {
      n++;
      cur = this._prevDayKey(cur);
    }
    return n;
  }

  _boardHtml(el, key, meCode) {
    const rows = store.get('ht_board_v1', []).filter((r) => r.key === key).sort((a, b) => b.score - a.score).slice(0, 10);
    el.innerHTML = '';
    const h = document.createElement('h2');
    h.textContent = 'Today on this phone';
    el.appendChild(h);
    if (!rows.length) {
      const d = document.createElement('div');
      d.textContent = 'No record runs yet today.';
      el.appendChild(d);
      return;
    }
    rows.forEach((r, i) => {
      const d = document.createElement('div');
      if (r.code === meCode) d.className = 'me';
      const n = document.createElement('span');
      n.textContent = `${i + 1}.`;
      const b = document.createElement('b');
      b.textContent = r.name;
      const s = document.createElement('span');
      s.textContent = `${r.score}  (${r.hits}/40)`;
      d.append(n, b, s);
      el.appendChild(d);
    });
  }

  _challengeUrlFor(score, name) {
    const u = new URL(window.location.href);
    u.search = '';
    u.searchParams.set('beat', String(score));
    u.searchParams.set('by', name);
    return u.toString();
  }

  _banner(text, ms = 900) {
    const b = this.$('#dr-banner');
    if (!b) return;
    b.textContent = text;
    b.classList.toggle('on', Boolean(text));
    this._bannerT = text ? performance.now() + ms : 0;
  }

  _setCoach(head, sub) {
    const b = this.$('#dr-ctext b');
    const s = this.$('#dr-ctext span');
    if (b) b.textContent = head;
    if (s) s.textContent = sub;
  }

  _tally() {
    const S = this.S;
    const G = this.G;
    const n = Math.min(this.DZ.rounds_per_group, S.group.length);
    const el = this.$('#dr-tally');
    if (el) {
      if (this.isZero()) {
        el.textContent = `ZERO  ${'●'.repeat(n)}${'○'.repeat(this.DZ.rounds_per_group - n)}  group ${Math.min(S.groupNo, this.DZ.groups)}/${this.DZ.groups}  ${Math.max(0, Math.ceil(this.DZ.seconds - (S.t - G.zeroT0)))}s`;
      } else if (G.mode === 'cease') {
        const left = Math.max(0, Math.ceil(E.DAILY.clear_s - (S.t - G.unloadT0)));
        el.textContent = `UNLOAD & CLEAR  ${left}s  |  ${G.score} pts`;
      } else {
        const w = S.weapon;
        const rdsInMag = w && w.magIn != null ? w.mags[w.magIn].rounds : G.rounds;
        el.textContent = `${rdsInMag} in mag · ${G.scored.size}/40 hits · ${G.score} pts · ${Math.max(0, Math.ceil((G.course ? G.course.durationS : 0) - (S.t - G.t0)))}s`;
      }
    }

    const pips = this.$('#dr-tally-pips');
    if (pips) {
      if (!G.course || (G.mode !== 'run' && G.mode !== 'cease')) {
        pips.hidden = true;
      } else {
        pips.hidden = false;
        if (pips.childElementCount !== E.DAILY.targets) {
          pips.innerHTML = '<i></i>'.repeat(E.DAILY.targets);
        }
        const rt = S.t - G.t0;
        let k = 0;
        for (const e of G.course.events) {
          for (const t of e.targets) {
            const node = pips.children[k++];
            if (!node) continue;
            const z = G.zoneOf.get(t.id);
            const cls = z ? (z === 'edge' ? 'e' : 'c') : rt > e.downS ? 'm' : rt >= e.upS ? 'now' : '';
            if (node.className !== cls) node.className = cls;
          }
        }
      }
    }

    const magsEl = this.$('#dr-mags');
    if (magsEl) {
      const w = S.weapon;
      if (w && (G.mode === 'run' || G.mode === 'cease')) {
        magsEl.innerHTML = w.mags
          .map((m, i) => `<i class="${m.used && i !== w.magIn ? 'used' : i === w.magIn ? 'in' : ''}"></i>`)
          .join('') + `<span class="mlab">${w.magIn != null ? `MAG ${w.magIn + 1}/${w.mags.length}` : 'NO MAG'}</span>`;
      } else {
        magsEl.innerHTML = '';
      }
    }

    const windEl = this.$('#dr-wind');
    if (windEl) {
      const wm = G.course && !G.record && G.mode === 'run' ? this._windNow() : null;
      windEl.textContent = wm == null ? '' : Math.abs(wm) < 1 ? 'WIND CALM' : `WIND ${wm > 0 ? '←' : '→'} ${Math.abs(wm).toFixed(0)} MPH`;
    }
  }

  _newTrack() {
    this.S.track = E.triggerTrack(this._stats, this.S.rng);
    this.S.feel = E.triggerFeel(this._stats, this.S.track);
    const rail = this.$('#dr-rail');
    const wall = this.$('#dr-wall');
    const trig = this.$('#dr-trig');
    const travelPx = Math.max(56, (trig?.clientHeight || 186) - 72);
    if (rail) rail.style.height = `${travelPx + 18}px`;
    if (wall) {
      wall.style.display = this.S.track.wallAt ? 'block' : 'none';
      if (this.S.track.wallAt) wall.style.top = `${Math.round(30 + this.S.track.wallAt * travelPx + 42)}px`;
    }
    this._setKnob(0, 0);
  }

  _setKnob(y, xPx, squash = 0) {
    this._K.ty = y;
    this._K.tx = xPx;
    this._K.squash = squash;
  }

  _liftTrigger() {
    if (this.S.brk && this.S.brk.released == null) {
      this.S.brk.released = this.S.t;
      this._trigResetSfx();
    }
    if (this.S.ft && !this.S.ft.done) {
      this._finishFollowThrough((performance.now() - this.S.ft.t0) / 1000);
    }
    this._tp = null;
    this.S.held = null;
    this.S.mustLift = false;
    const trig = this.$('#dr-trig');
    if (trig) trig.classList.remove('live', 'hold');
    if (this._padMode === 'trigger') {
      const knob = this.$('#dr-knob');
      if (knob) knob.textContent = this.S.pending ? 'DECIDE' : 'PRESS';
    }
    this._setKnob(0, 0);
  }

  // Engine 3.2 Side-View Trigger Blade & Feel Gauge:
  // Slack -> WALL (short on 1-stage, long take-up on Match Two-Stage) -> Creep -> Red hidden break band -> Overtravel -> Green RESET
  _drawTrigger() {
    const cv = this.$('#dr-trgv');
    const trig = this.$('#dr-trig');
    const f = this.S.feel;
    if (!cv || !trig || !f || this._padMode !== 'trigger') return;
    const w = trig.clientWidth;
    const h = trig.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const y = this._K.y;
    const live = Boolean(this._tp || this._spaceSqueeze);
    const held = Boolean(this.S.held) || trig.classList.contains('hold');
    const gx = 17;
    const gt = 34;
    const gb = Math.max(gt + 76, h - 50);
    const Y = (v) => gt + (gb - gt) * v;
    const bar = (a, b, col, wd = 6) => {
      g.fillStyle = col;
      g.fillRect(gx - wd / 2, Y(a), wd, Y(b) - Y(a));
    };

    bar(0, 1, 'rgba(255,255,255,0.08)');
    bar(0, f.wallAt, 'rgba(255,255,255,0.12)');
    bar(f.wallAt, f.breakFrom, 'rgba(242,193,75,0.40)');
    bar(f.breakFrom, f.breakTo, 'rgba(255,107,85,0.64)', 10);
    g.fillStyle = '#f2c14b';
    g.fillRect(gx - 9, Y(f.wallAt) - 1, 18, 2.5);
    if (held || (this._tp && this._tp.fromReset)) {
      g.fillStyle = '#8fe39a';
      g.fillRect(gx - 9, Y(f.resetAt) - 1, 18, 2.5);
    }
    g.font = '700 8.5px "Barlow Condensed", sans-serif';
    g.textAlign = 'left';
    g.fillStyle = 'rgba(241,235,219,0.62)';
    g.fillText('WALL', gx + 10, Y(f.wallAt) + 3);
    g.fillText('BREAK', gx + 10, Y((f.breakFrom + f.breakTo) / 2) + 3);
    if (held || (this._tp && this._tp.fromReset)) {
      g.fillStyle = 'rgba(143,227,154,0.88)';
      g.fillText('RESET', gx + 10, Y(f.resetAt) + 3);
    }
    g.beginPath();
    g.arc(gx, Y(Math.min(1, y)), 5.5, 0, Math.PI * 2);
    g.fillStyle = held ? '#8fe39a' : live ? '#ffd27f' : '#e2e6ea';
    g.fill();

    // Receiver lower block, trigger guard, and swinging curved/flat trigger blade
    const gl = 58;
    const px = gl + (w - gl - 10) * 0.52;
    const py = 50;
    const ang = Math.min(y, 1) * 0.42;
    const bl = Math.max(44, gb - py - 10);
    const k = bl / 82;
    const isFlatShoe = this._stats?.parts?.shoe?.id === 'flat';

    g.fillStyle = '#2c2f2a';
    g.beginPath();
    if (g.roundRect) g.roundRect(gl - 4, 30, w - gl - 4, 20, 4);
    else g.rect(gl - 4, 30, w - gl - 4, 20);
    g.fill();

    g.strokeStyle = '#3d4039';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(gl, 50);
    g.quadraticCurveTo(gl - 2, gb + 6, gl + 16, gb + 8);
    g.lineTo(w - 22, gb + 8);
    g.quadraticCurveTo(w - 9, gb + 6, w - 10, 50);
    g.stroke();

    g.save();
    g.translate(px, py);
    g.rotate(-ang);
    g.scale(k, k);
    const gr = g.createLinearGradient(-14, 0, 10, 0);
    const c1 = held ? '#b3ebba' : live ? '#ffd27f' : '#e2e6ea';
    const c2 = held ? '#5fae6b' : live ? '#e0921f' : '#8f979e';
    gr.addColorStop(0, c1);
    gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.shadowColor = live ? 'rgba(255,190,90,0.5)' : 'transparent';
    g.shadowBlur = live ? 10 : 0;
    g.beginPath();
    if (isFlatShoe) {
      g.moveTo(-6, -2);
      g.lineTo(-9, 82);
      g.lineTo(3, 81);
      g.lineTo(6, -2);
    } else {
      g.moveTo(-8, -2);
      g.quadraticCurveTo(-20, 42, -6, 82);
      g.lineTo(5, 80);
      g.quadraticCurveTo(-6, 42, 8, -2);
    }
    g.closePath();
    g.fill();
    g.restore();

    g.fillStyle = '#1a1c18';
    g.beginPath();
    g.arc(px, py, 3.5, 0, Math.PI * 2);
    g.fill();

    const base = this.$('#dr-knob')?.textContent || 'PRESS';
    const lab = live
      ? (this._tp?.atWall ? 'WALL' : y < f.wallAt - 0.01 ? 'SLACK' : 'PRESS')
      : this.S.held
        ? (this.S.ft && this.S.ft.done ? 'EASE OUT' : 'HOLD')
        : base;
    g.textAlign = 'center';
    g.font = '800 14px "Barlow Condensed", sans-serif';
    g.fillStyle = held ? '#8fe39a' : live ? '#ffd27f' : 'rgba(241,235,219,0.88)';
    g.fillText(lab, w / 2, gb + 26);

    g.font = '600 9.5px "Barlow Condensed", sans-serif';
    g.fillStyle = 'rgba(241,235,219,0.54)';
    g.fillText(
      this.S.held ? 'ease out to green' : live ? (f.stages === 2 ? '2-stage glass wall' : '') : this._GP.on ? 'right trigger' : 'slide down anywhere',
      w / 2,
      gb + 40
    );
  }

  _drawKnob(dt) {
    const a = Math.min(1, dt * (this._tp || this.S.held || this._spaceSqueeze ? 30 : 14));
    this._K.y += (this._K.ty - this._K.y) * a;
    this._K.x += (this._K.tx - this._K.x) * a;
    this._drawTrigger();
    const trig = this.$('#dr-trig');
    const travelPx = Math.max(56, (trig?.clientHeight || 186) - 72);
    const knob = this.$('#dr-knob');
    if (knob) {
      knob.style.transform = `translate(${this._K.x.toFixed(1)}px, ${(this._K.y * travelPx).toFixed(1)}px) scaleY(${(1 - this._K.squash * 0.12).toFixed(3)})`;
    }
  }

  _wallStop() {
    return this.S.feel && this.S.feel.stages === 2 ? 0.14 : 0.07;
  }

  _slideNeed() {
    const st = 0.06 + 0.08 * (this._stats.parts.trigger.pull_rel ?? 1);
    const b = 0.97;
    return (1 - Math.sqrt(Math.max(0, 1 - 4 * st * b))) / (2 * st) + this._wallStop();
  }

  _slideLen(startY) {
    const want = this.S.track.lengthPx * 0.48;
    const room = (window.innerHeight - startY - 10) / this._slideNeed();
    return Math.max(46, Math.min(want, room));
  }

  _pressProgress(t = this._tp) {
    const f = this.S.feel || E.triggerFeel(this._stats, this.S.track);
    const wall = f.wallAt;
    const stop = this._wallStop();
    const stiff = 0.06 + 0.08 * (this._stats.parts.trigger.pull_rel ?? 1);
    const len = t.len || 1;
    let raw = t.gp ? t.raw : Math.max(0, (t.y - t.y0) / len);
    let squash = 0;
    t.atWall = false;
    const rw = (1 - Math.sqrt(Math.max(0, 1 - 4 * stiff * wall))) / (2 * stiff);
    if (raw >= rw && raw < rw + stop) {
      squash = (raw - rw) / stop;
      raw = rw;
      t.atWall = true;
      if (!t.walled) {
        t.walled = true;
        this._tick(900, 0.05);
        this._buzz(10);
      }
    } else if (raw >= rw + stop) {
      raw -= stop;
      if (!t.through) {
        t.through = true;
        this._tick(600, 0.04);
      }
    }
    const y = Math.min(1, Math.max(0, raw - stiff * raw * raw));
    // Creep: subtle sear-grit ticks between wall and break, scaled by trigger pull/stages
    if (t === this._tp && y > wall + 0.01) {
      const step = Math.floor((y - wall) / Math.max(0.02, (f.breakTo - wall) / f.creepTicks));
      if (t.grit != null && step > t.grit) {
        this._gritSfx(f.grit);
        if (navigator.vibrate) {
          try { navigator.vibrate(3); } catch (_) {}
        }
      }
      t.grit = step;
    }
    return {
      y,
      x: t.gp ? 0 : -(t.x - t.x0) / len,
      xPx: t.gp ? 0 : Math.max(-24, Math.min(24, t.x - t.x0)),
      squash,
    };
  }

  _upTargets() {
    if (this.G.mode !== 'run' || !this.G.course) return [];
    const rt = this.S.t - this.G.t0;
    const out = [];
    for (const e of this.G.course.events) {
      if (rt < e.upS + 0.08 || rt > e.downS) continue;
      for (const t of e.targets) {
        if (!this.G.down.has(t.id) && !this.G.scored.has(t.id)) out.push(t);
      }
    }
    return out;
  }

  _gpPoll(dt) {
    let gp = null;
    try {
      const list = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const x of list) {
        if (x && x.connected && x.buttons.length > 7) { gp = x; break; }
      }
    } catch (_) {}
    if (!gp) {
      if (this._GP.on) {
        this._GP.on = false;
        this._GP.pad = null;
        if (this._GP.hold && this._leftPtr === null && !this._shiftHeld) this.S.breath.holding = false;
        this._GP.hold = false;
      }
      return;
    }
    if (!this._GP.on) {
      this._GP.on = true;
      this._banner('CONTROLLER CONNECTED', 1500);
      this._unlockAudio();
    }
    this._GP.pad = gp;

    const dz = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88);
    const ax = dz(gp.axes[0] || 0);
    const ay = dz(gp.axes[1] || 0);
    if ((ax || ay) && this._liveMode()) {
      const fine = this.S.optic === 'chevron_bdc' ? 0.45 : this.S.optic === 'lpvo' ? Math.max(0.35, 1.8 / (this._stats?.activeMag || 4)) : 1;
      const sp = (v) => Math.sign(v) * (7 * Math.abs(v) + 75 * Math.abs(v) ** 3) * fine;
      const F = E.DAILY.lane_limit_moa + 40;
      const k = this.isRun() ? 1 : 0.3;
      this.S.aim.x = Math.max(-F, Math.min(F, this.S.aim.x - sp(ax) * dt * k));
      this.S.aim.y = Math.max(-40, Math.min(34, this.S.aim.y - sp(ay) * dt * k));
      this.S.aimVel = Math.max(this.S.aimVel || 0, Math.hypot(sp(ax), sp(ay)) * k);
    }

    const hold = (gp.buttons[6]?.value || 0) > 0.3 || Boolean(gp.buttons[4]?.pressed);
    if (hold !== this._GP.hold) {
      this._GP.hold = hold;
      if (this._leftPtr === null && !this._shiftHeld) this.S.breath.holding = hold;
    }

    const rt = gp.buttons[7]?.value || 0;
    const trig = this.$('#dr-trig');
    if (this._padMode === 'trigger') {
      const raw = rt * this._slideNeed() * 1.04;
      if (!this._tp && !this.S.held && !this.S.mustLift && rt > 0.04 && this._liveMode() && !this.S.pending) {
        this._tp = { id: 'gp', gp: true, raw, x0: 0, x: 0, y0: 0, y: 0, t0: performance.now(), samples: [], walled: false, through: false, moved: true, grit: null, len: 1 };
        trig?.classList.remove('hold');
        trig?.classList.add('live');
      }
      const t = (this._tp && this._tp.gp) ? this._tp : (this.S.held && this.S.held.gp) ? this.S.held : null;
      if (t) {
        if (raw !== t.raw) { t.raw = raw; t.moved = true; }
        if (rt < 0.02) this._liftTrigger();
      } else if (this.S.mustLift && !this._tp && !this.S.held && rt < 0.02 && this._GP.rt >= 0.02) {
        this._liftTrigger();
      }
    } else if (this._padMode !== 'off') {
      const edge = (i) => {
        const nowP = Boolean(gp.buttons[i]?.pressed);
        const wasP = Boolean(this._GP.btn[i]);
        this._GP.btn[i] = nowP;
        return nowP && !wasP ? 'down' : !nowP && wasP ? 'up' : null;
      };
      const d = edge(13);
      if (d === 'down') this._GP.dT = performance.now();
      if (d === 'up') this.doStep(performance.now() - (this._GP.dT || 0) > 420 ? 'downlong' : 'down');
      if (edge(12) === 'down') this.doStep('up');
      if (edge(0) === 'down') this.doStep('tapg');
      if (edge(1) === 'down') this.doStep('hold');
    }
    this._GP.rt = rt;
  }

  _syncLpvoZoomStats() {
    if (this.G.record || this.S.optic !== 'lpvo') {
      const zb = this.$('#dr-lpvo-zoom');
      if (zb) zb.hidden = true;
      return;
    }
    const baseBuild = (this._pracRifle === 'bench' && this.getBuildAndStats)
      ? (this.getBuildAndStats().build || E.DEFAULT_BUILD)
      : E.DEFAULT_BUILD;
    this._stats = E.evaluateBuildStats({
      ...baseBuild,
      optic: 'optic_lpvo',
      lpvoZoom: this._pracLpvoMag || 4,
    });
    const zb = this.$('#dr-lpvo-zoom');
    if (zb) {
      zb.hidden = !this._liveMode();
      zb.textContent = `LPVO ${(this._stats.activeMag || 4).toFixed(1).replace(/\.0$/, '')}x`;
    }
  }

  _rebuild() {
    const S = this.S;
    const isBenchPrac = !this.G.record && this._pracRifle === 'bench' && Boolean(this.getBuildAndStats);
    const benchBuild = isBenchPrac ? (this.getBuildAndStats().build || E.DEFAULT_BUILD) : null;
    const opticPartId = this.G.record
      ? 'optic_reddot'
      : S.optic === 'chevron_bdc'
        ? 'optic_prism4x'
        : S.optic === 'lpvo'
          ? 'optic_lpvo'
          : S.optic === 'irons'
            ? 'optic_irons'
            : 'optic_reddot';

    // Record run is ALWAYS 100% locked to Standard Issue (Mil-Spec trigger, 1x Red Dot)
    if (isBenchPrac && benchBuild) {
      S.trigger = benchBuild.trigger || 'trig_milspec';
      this._stats = E.evaluateBuildStats({
        ...benchBuild,
        optic: opticPartId,
        lpvoZoom: opticPartId === 'optic_lpvo' ? (this._pracLpvoMag || benchBuild.lpvoZoom || 4) : benchBuild.lpvoZoom,
      });
    } else {
      S.trigger = 'trig_milspec';
      this._stats = E.evaluateBuildStats({
        ...E.DEFAULT_BUILD,
        trigger: 'trig_milspec',
        optic: opticPartId,
        lpvoZoom: opticPartId === 'optic_lpvo' ? (this._pracLpvoMag || 4) : 4,
      });
    }

    this._lane = this.isZero()
      ? { id: 'zero', distanceYd: E.ZERO.distance_yd, plateRadiusIn: 1 }
      : { id: 'run', distanceYd: 164, plateRadiusIn: 1 };
    S.holes = [];
    S.shots = 0;
    S.hits = 0;
    S.aim = { x: 0, y: 0 };
    S.aimVel = 0;
    S.glide = null;
    S.held = null;
    S.group = [];
    S.groupNo = 1;
    S.pending = null;
    const zeroScheme = S.optic === 'chevron_bdc'
      ? 'meter_100'
      : S.optic === 'irons'
        ? E.RETICLES.irons.zero_scheme
        : 'combat_50_200';
    S.zero = E.applyBoresight(
      E.unzeroedState(this._stats, zeroScheme, 'daily' + this.G.key)
    );
    this._zeroDirty = true;
    this.$('#dr-zbtns').style.display = 'none';
    const zb = this.$('#dr-lpvo-zoom');
    if (zb) {
      zb.hidden = this.G.record || S.optic !== 'lpvo';
      if (!zb.hidden) zb.textContent = `LPVO ${(this._stats.activeMag || 4).toFixed(1).replace(/\.0$/, '')}x`;
    }
    this._tally();
    this._newTrack();
    this._resizeCanvas();
  }

  _resizeCanvas() {
    const r = this._root.getBoundingClientRect();
    const w = Math.max(1, r.width || window.innerWidth);
    const h = Math.max(1, r.height || window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this._scope.width = Math.round(w * dpr);
    this._scope.height = Math.round(h * dpr);
    this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Camera vertical FOV: during Zero, frame 25m sheet crisply on phones; during Run, use engine viewFovDeg(1x)
    const zeroFov = Math.min(E.viewFovDeg(this._stats || E.evaluateBuildStats(E.DEFAULT_BUILD)), w < 540 ? 2.6 : 4.0);
    const fov = this.isZero() ? zeroFov : E.RANGE.view_fov_1x_deg;
    this._camFov = fov;
    this._ppm = E.pixelsPerMoa(h, fov);
  }

  // ---- Game Flow (Menu -> 60s Zero -> 40-Target 3D Run -> Result Card)
  showMenu() {
    if (this._pulse?.state?.live) this._pulse.stopLive();
    this._setPad('off');
    this.S.body = null;
    this.G.mode = 'menu';
    this.zeroGroup.visible = false;
    this.targetsGroup.visible = false;
    const key = E.dailyKey();
    const used = store.get('ht_used_' + key, false);
    const st = this._currentStreak(key);
    this.$('#dr-mDate').textContent = key;
    this.$('#dr-nm').value = store.get('ht_name', '');
    const ms = this.$('#dr-mStreak');
    ms.textContent = st === 1 ? 'Streak · 1 day' : `Streak · ${st} days`;
    ms.classList.toggle('hot', st > 0);
    const mc = this.$('#dr-mChall');
    if (this.challenge) {
      mc.textContent = this.challenge.text;
      mc.hidden = false;
    } else {
      mc.hidden = true;
    }
    this._syncPracControls();
    this._syncSoundButtons();
    const goRec = this.$('#dr-goRec');
    goRec.disabled = Boolean(used);
    goRec.textContent = used ? 'Record run used today' : "Today's record run";
    this._boardHtml(this.$('#dr-mBoard'), key, null);
    const zb = this.$('#dr-lpvo-zoom');
    if (zb) zb.hidden = true;
    const ah = this.$('#dr-aim-hint');
    if (ah) ah.hidden = true;
    this.$('#dr-pulseModal').hidden = true;
    this.$('#dr-done').hidden = true;
    this.$('#dr-menu').hidden = false;
    this._banner('');
    this._tally();
  }

  startGame(record, forceKey = null, bypassPulseModal = false) {
    const G = this.G;
    const S = this.S;
    G.record = Boolean(record);
    if (!G.record && this._pracPulse && !bypassPulseModal) {
      this._pulse.reset();
      this._realBpm = null;
      this.$('#dr-menu').hidden = true;
      this.$('#dr-pulseModal').hidden = false;
      return;
    }

    G.key = forceKey || (record ? E.dailyKey() : 'practice-' + Math.random().toString(36).slice(2, 8));
    G.name = cleanName(this.$('#dr-nm').value) || 'SHOOTER';
    store.set('ht_name', G.name);

    // Record run is fixed: Hard, 115 BPM, red dot. Practice uses menu pickers + optional real pulse.
    G.diff = record
      ? E.DAILY.record_difficulty
      : (Object.values(E.DAILY.difficulty).find((d) => d.heartRate === this._pracHr) || E.dailyDifficulty()).id;
    this._useRealPulse = !record && this._pracPulse;
    S.hr = (this._useRealPulse && this._realBpm) ? this._realBpm : E.dailyDifficulty(G.diff).heartRate;
    S.optic = record ? 'red_dot' : this._pracOptic;
    S.cycleS = E.breathCycleSeconds(E.RANGE.breath_cycle_s, this._shooterNow(), this._breathRng);
    if (record) store.set('ht_used_' + G.key, true);

    G.course = E.dailyCourse(G.key);
    G.mode = 'zero';
    S.lane = 'zero';
    S.position = 'prone_supported';
    const seedNum = [...String(G.key)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
    S.body = E.createBody({ baseBpm: S.hr, position: 'prone_supported', kit: 'full_kit', seed: seedNum });
    S.bv = E.bodyView(S.body);
    S.brk = null;
    S.later = [];
    S.fx = [];
    S.heat = 0;
    S.breath = { holding: false, holdElapsed: 0, exhausted: 0, fatigueAccum: 0 };
    S.kick = { x: 0, y: 0, vx: 0, vy: 0 };
    this._tilt = null;
    this._hrShown = null;
    this._rebuild();
    let zw = E.createWeapon({ mags: [this.DZ.groups * this.DZ.rounds_per_group] });
    zw = E.weaponAct(zw, 'insert').w;
    S.weapon = E.weaponAct(zw, 'release').w;

    G.zeroT0 = S.t;
    G.score = 0;
    G.rounds = E.DAILY.rounds;
    G.shots = 0;
    G.crossLane = 0;
    G.afterCease = 0;
    G.notCleared = false;
    G.reloads = [];
    G.ia = [];
    G.log = [];
    this.zeroGroup.visible = true;
    this.targetsGroup.visible = false;
    this._redrawZeroPaperTexture();

    this.$('#dr-menu').hidden = true;
    this.$('#dr-pulseModal').hidden = true;
    this.$('#dr-done').hidden = true;
    this.$('#dr-coach').className = '';
    this.$('#dr-hint').style.display = '';
    this._aimTravel = 0;
    const ah = this.$('#dr-aim-hint');
    if (ah) ah.hidden = Boolean(store.get('ht_aimhint2', false));
    this._setPad('trigger');
    const buildTag = (!record && this._pracRifle === 'bench')
      ? ` (${this._stats.parts.trigger.shortName} · ${this._stats.parts.optic.shortName})`
      : '';
    this._setCoach(
      `Zero${buildTag}. Fire ${this.DZ.rounds_per_group} at the diamond.`,
      S.optic === 'chevron_bdc'
        ? 'Put the lit tip of the post, under the chevron, on the diamond.'
        : S.optic === 'irons'
          ? 'Put the top of the front post at the center of the diamond.'
          : 'Drag anywhere to aim. Slide trigger on right.'
    );
    this._tally();
  }

  startRun() {
    if (this.G.mode !== 'zero') return;
    const G = this.G;
    const S = this.S;
    S.pending = null;
    this.$('#dr-zbtns').style.display = 'none';
    this.$('#dr-trig').classList.remove('hold', 'live');

    G.mode = 'run';
    S.lane = 'run';
    const op = G.course.opening;
    const firstPos = op ? op.position : (G.course.positions?.[0] || G.course.position);
    S.position = firstPos;
    G.openDone = !op;
    this._lane = { id: 'run', distanceYd: 164, plateRadiusIn: 1 };
    S.holes = [];
    S.aim = { x: 0, y: 0 };
    S.aimVel = 0;
    S.group = [];
    this._tilt = null;
    G.t0 = S.t;
    G.rounds = E.DAILY.rounds;
    G.shots = 0;
    G.hits = [];
    G.zoneOf = new Map();
    G.scored = new Set();
    G.down = new Map();
    G.score = 0;
    G.lastEv = -1;
    G.lastShotT = S.t;
    G.crossLane = 0;
    G.afterCease = 0;
    G.notCleared = false;
    G.reloads = [];
    G.ia = [];
    G.log = [];
    G.justReloaded = false;

    let w = E.createWeapon({ mags: G.course.mags, dummy: G.course.dummy });
    w = E.weaponAct(w, 'insert').w;
    S.weapon = E.weaponAct(w, 'release').w;

    // Update center-circle radii on all 3D targets for this run's difficulty
    for (const node of this._emplNodes.values()) {
      const rNow = node.zDist * Math.tan(E.dailyCenterRadiusMoa(node.em, G.diff) * MOA_TO_RAD);
      const scaleR = rNow / Math.max(1e-5, node.baseCenterR);
      node.centerDisc.scale.setScalar(scaleR);
      node.centerDisc.visible = false;
      node.pivot.rotation.set(Math.PI * 0.52, 0, 0);
      node.pivot.visible = false;
    }
    this.zeroGroup.visible = false;
    this.targetsGroup.visible = true;

    this._resizeCanvas();
    this._setPad('trigger');
    this._newTrack();
    this.$('#dr-hint').style.display = 'none';
    this.$('#dr-coach').className = '';
    if (op) {
      this._showCall('pos', 'STANDING', 'opening shot 50 m, then drop');
      this._setCoach('Opening shot standing unsupported.', 'First target at 50 m, then drop to prone.');
    } else {
      this._setCoach('Targets coming up.', 'Left pad: hold breath & drag aim. Right: slide trigger.');
    }
    this._tally();
  }

  _startCeaseFire() {
    if (this.G.mode !== 'run') return;
    this.G.mode = 'cease';
    this.G.unloadT0 = this.S.t;
    this.G.notCleared = false;
    this._banner('CEASE FIRE', 1100);
    const list = E.WEAPON.unload_show_clear.filter((s) => !(s === 'drop' && this.S.weapon && this.S.weapon.magIn == null));
    this._setPad('unload', list);
    this.$('#dr-coach').className = 'mid';
    this._setCoach('Unload and show clear.', `Mag out, lock bolt back, show clear. ${E.DAILY.clear_s} seconds.`);
    this._tally();
  }

  // ---- Shot Resolution & Zeroing
  _pStop() {
    if (this.G.record) return 0;
    return 1 / Math.max(50, this._stats?.mrbs || 400);
  }

  _tiltRecenter() {
    this._tilt = this._tiltSample ? E.motionAimRecenter(null, this._tiltSample) : null;
  }

  _tiltStep(dt) {
    if (!this._tiltOn || !this._tiltSample) return;
    if (this.G.mode !== 'zero' && this.G.mode !== 'run') return;
    if (!this._tilt) {
      this._tiltRecenter();
      return;
    }
    let dx = this._tiltSample.xDeg - this._tilt.refX;
    dx = ((dx + 540) % 360) - 180;
    const before = { x: this._tilt.xMoa, y: this._tilt.yMoa };
    this._tilt = E.motionAimStep(this._tilt, { xDeg: this._tilt.refX + dx, yDeg: this._tiltSample.yDeg }, dt, { position: this.S.position });
    const F = E.DAILY.lane_limit_moa + 40;
    this.S.aim.x = Math.max(-F, Math.min(F, this.S.aim.x + (this._tilt.xMoa - before.x)));
    this.S.aim.y = Math.max(-40, Math.min(34, this.S.aim.y + (this._tilt.yMoa - before.y)));
    this.S.aimVel = Math.max(this.S.aimVel || 0, Math.hypot(this._tilt.xMoa - before.x, this._tilt.yMoa - before.y) / Math.max(1e-3, dt));
  }

  _sightOffset() {
    const sw = E.computeSwayAndBreathMoa(this.S.t, this._stats, {
      ...this.S.breath,
      breathPhase: this.S.phase,
      body: this.S.bv,
      motionAim: this._tiltOn && Boolean(this._tiltSample),
      position: this.S.position,
      shooter: this._shooterNow(),
    });
    return {
      x: this.S.aim.x + sw.swayXMoa + this.S.kick.x,
      y: this.S.aim.y + sw.swayYMoa + this.S.kick.y,
    };
  }

  _runShot(at) {
    const rt = this.S.t - this.G.t0;
    const ev = this.G.mode === 'run' ? this.G.course.events.find((e) => rt >= e.upS && rt <= e.downS) : null;
    let best = null;
    let bd = 1e9;
    if (ev) {
      for (const t of ev.targets) {
        if (this.G.scored.has(t.id)) continue;
        const d = Math.hypot((at.x - t.xMoa) / t.halfWidthMoa, (at.y - t.yMoa) / t.halfHeightMoa);
        if (d < bd) {
          bd = d;
          best = t;
        }
      }
    }
    return best
      ? { tgt: best, ev, rt, real: true }
      : { tgt: { id: -1, distanceM: 150, distanceYd: 164, xMoa: at.x, yMoa: at.y, halfWidthMoa: -1, halfHeightMoa: -1 }, ev: null, rt, real: false };
  }

  _runScore(run, shot) {
    this.G.shots++;
    this.G.rounds = Math.max(0, this.G.rounds - 1);
    this.G.lastShotT = this.S.t;
    const out = E.isOutsideLimits(run.tgt.xMoa + shot.impactXMoa);
    const after = this.G.mode === 'cease';
    if (out && this.G.mode === 'run') {
      this.G.crossLane++;
      run.cross = true;
    }
    if (after) {
      this.G.afterCease++;
      run.after = true;
    }
    if (!out && !after && run.real && shot.hit) {
      run.zone = E.dailyZone(run.tgt, shot.impactXMoa, shot.impactYMoa, this.G.diff);
      this.G.zoneOf.set(run.tgt.id, run.zone);
      this.G.scored.add(run.tgt.id);
      this.G.hits.push({ targetId: run.tgt.id, tSec: run.rt, zone: run.zone });
    }
    this.G.score = E.scoreDailyRun(this.G.course, this.G.hits, this.G.shots, {
      crossLane: this.G.crossLane,
      afterCeaseFire: this.G.afterCease,
    }).score;
  }

  _missDir(shot, tgt) {
    const dy = shot.impactYMoa;
    const dx = shot.impactXMoa;
    const v = Math.abs(dy) > tgt.halfHeightMoa * 0.5 ? (dy < 0 ? 'low' : 'high') : '';
    const hz = Math.abs(dx) > tgt.halfWidthMoa * 0.5 ? (dx > 0 ? 'left' : 'right') : '';
    return [v, hz].filter(Boolean).join(' ') || 'just off';
  }

  _windLine(shot) {
    const wx = shot.parts?.windX || 0;
    if (Math.abs(wx) < 1) return '';
    return `Wind pushed it ${Math.abs(wx).toFixed(1)} MOA ${wx > 0 ? 'left' : 'right'}. Hold ${wx > 0 ? 'right' : 'left'}.`;
  }

  _fire(samples) {
    const S = this.S;
    const G = this.G;
    if (this._padMode !== 'trigger') return;
    const heldTp = this._tp;
    const feel = S.feel || E.triggerFeel(this._stats, S.track);
    const press = E.evaluatePress(samples, feel.judgeTrack, { fromReset: Boolean(this._tp && this._tp.fromReset) });
    const trig = this.$('#dr-trig');
    if (trig) trig.classList.remove('live');
    this._tp = null;
    S.held = null;
    S.mustLift = true;
    const ah = this.$('#dr-aim-hint');
    if (ah && !ah.hidden) ah.hidden = true;

    const pull = E.pullTrigger(S.weapon, { rng: S.rng, pStop: this._pStop() });
    S.weapon = pull.w;
    if (pull.event !== 'fired') {
      if (trig) trig.classList.add('hold');
      const knob = this.$('#dr-knob');
      if (knob) knob.textContent = pull.event === 'click' ? 'CLICK' : 'DEAD';
      this._setKnob(Math.min(1, S.track.breakAt + 0.1), 0);
      if (pull.event === 'click') this._clickSfx();
      this._buzz(8);
      if (E.weaponStatus(S.weapon).boltLocked) {
        this.$('#dr-coach').className = 'mid';
        this._setCoach('Bolt is locked back.', 'Reload: drop, insert, release.');
        S.later.push({
          at: S.t + 0.25,
          fn: () => { if (G.mode === 'run') this._setPad('reload', E.WEAPON.emergency_reload.slice()); },
        });
      } else {
        this.$('#dr-coach').className = 'bad';
        this._setCoach(pull.event === 'click' ? 'Click.' : 'Dead trigger.', 'Immediate action: tap, rack.');
        S.later.push({
          at: S.t + 0.20,
          fn: () => { if (G.mode === 'run') this._setPad('ia', E.WEAPON.immediate_action.slice()); },
        });
      }
      S.later.sort((a, b) => a.at - b.at);
      this._tally();
      this._newTrack();
      return;
    }

    const at = this._sightOffset();
    const bs = E.breathState(S.phase);
    const zeroShift = E.zeroShiftMoa(S.zero, this._stats);
    const run = (this.isRun() || G.mode === 'cease') ? this._runShot(at) : null;
    if (run) this._lane = { id: 'run', distanceYd: run.tgt.distanceYd, plateRadiusIn: 1 };
    const windMph = G.course ? this._windNow() : 0;

    const shot = run
      ? E.resolveQualShot({
          stats: this._stats,
          target: run.tgt,
          aimOffsetXMoa: at.x - run.tgt.xMoa,
          aimOffsetYMoa: at.y - run.tgt.yMoa,
          barrelHeat: S.heat,
          rng: S.rng,
          zeroShift,
          shooter: this._shooterNow(),
          press,
          windMph,
        })
      : E.resolveShot({
          stats: this._stats,
          lane: this._lane,
          aimOffsetXMoa: at.x,
          aimOffsetYMoa: at.y,
          barrelHeat: S.heat,
          rng: S.rng,
          press,
          zeroShift,
          windMph,
        });

    if (run) this._runScore(run, shot);
    S.heat = E.addShotHeat(S.heat);
    this._spawn3DBrass(this._stats.cycle.ejectionClock);

    const why = E.explainShot(shot, press);
    S.brk = { t: S.t, shot, press, why, inPause: bs.inPause, released: null };
    S.held = heldTp ? { ...heldTp, reset: false, moved: false } : null;
    const peak = 5 + this._stats.recoilIndex * 4;
    S.kick.vy += peak * 19;
    S.kick.vx += (S.rng() - 0.35) * peak * 7;
    S.flash = 1;
    S.ft = { t0: performance.now(), done: false };

    if (trig) trig.classList.add('hold');
    const knob = this.$('#dr-knob');
    if (knob) knob.textContent = 'HOLD';
    this._setKnob(Math.min(1, S.track.breakAt + 0.1), 0);
    this._buzz(40);

    const tof = shot.tofSec;
    const distM = run ? run.tgt.distanceM : Math.round(this._lane.distanceYd / 1.0936);
    const ringAt = tof + distM / 343.0;
    this._bang(!this.isZero() && Boolean(run && run.real && shot.hit && !run.cross && !run.after), ringAt, distM);

    if (this.isZero()) {
      S.zero = { ...S.zero, roundsFired: S.zero.roundsFired + 1 };
    }

    if (run && run.real && G.mode === 'run') {
      const brkT = S.t;
      const tg = run.tgt;
      const bvn = S.bv || {};
      const entry = {
        n: G.log.length,
        distanceM: tg.distanceM,
        type: tg.type,
        position: S.position,
        hit: Boolean(shot.hit && !run.cross && !run.after),
        zone: run.zone || null,
        dxMoa: shot.impactXMoa,
        dyMoa: shot.impactYMoa,
        halfWMoa: tg.halfWidthMoa,
        halfHMoa: tg.halfHeightMoa,
        tape: null,
        inPause: bs.inPause,
        pressCall: press.call,
        windXMoa: shot.parts?.windX || 0,
        bpm: bvn.bpm || S.hr,
        holdS: bvn.holdS || 0,
        comfortS: bvn.holdComfortS || 0,
        reactS: run.ev ? run.rt - run.ev.upS : null,
        afterReload: Boolean(G.justReloaded),
        cause: why.cause,
      };
      G.justReloaded = false;
      G.log.push(entry);
      S.later.push({
        at: S.t + E.TAPE.follow_s + 0.05,
        fn: () => {
          const smp = S.buf
            .filter((q) => q.t >= brkT - 1.4)
            .map((q) => ({ t: q.t, x: q.x - tg.xMoa, y: q.y - tg.yMoa }));
          entry.tape = E.analyzeTape({
            samples: smp,
            breakT: brkT,
            releaseT: S.brk && S.brk.t === brkT ? S.brk.released : null,
            pressPushMoa: { x: shot.parts.pressX, y: shot.parts.pressY },
            inPause: bs.inPause,
            ringMoa: Math.min(tg.halfWidthMoa, tg.halfHeightMoa),
          });
        },
      });
    }

    S.later.push({
      at: S.t + tof - 1e-4,
      fn: () => {
        if (run) {
          this._runLand(run, shot, why);
        } else if (this.isZero() && G.mode === 'zero') {
          S.group.push({ impactXMoa: shot.impactXMoa, impactYMoa: shot.impactYMoa });
          S.holes.push({ x: shot.impactXMoa, y: shot.impactYMoa, hit: true, g: S.groupNo });
          this._zeroDirty = true;
          if (S.group.length >= this.DZ.rounds_per_group) {
            this._readGroup();
          } else {
            this.$('#dr-coach').className = bs.inPause ? 'good' : 'mid';
            this._setCoach(
              `Round ${S.group.length} of ${this.DZ.rounds_per_group}.`,
              bs.inPause ? 'Broke in the pause.' : 'Wait for the breath pause.'
            );
          }
          this._redrawZeroPaperTexture();
        }
        this._tally();
      },
    });

    if (pull.after === 'bolt_locked' && G.mode === 'run') {
      S.later.push({
        at: S.t + 0.45,
        fn: () => {
          if (G.mode !== 'run') return;
          const st = E.weaponStatus(S.weapon);
          this.$('#dr-coach').className = 'mid';
          if (st.spareMags > 0) {
            this._setCoach('Bolt locked back.', 'Reload: drop, insert, release.');
            this._setPad('reload', E.WEAPON.emergency_reload.slice());
          } else {
            this._setCoach('Bolt locked back.', 'Last round fired.');
            this._setPad('empty');
          }
        },
      });
    }

    S.later.sort((a, b) => a.at - b.at);
    this._tally();
    this._newTrack();
  }

  _runLand(run, shot, why) {
    const x = run.tgt.xMoa + shot.impactXMoa;
    const y = run.tgt.yMoa + shot.impactYMoa;
    const hit = run.real && shot.hit && !run.cross && !run.after;

    if (hit) {
      this._spawn3DDirt(x, y, run.tgt.distanceM, true);
    } else {
      const missHigh = run.real && shot.impactYMoa > run.tgt.halfHeightMoa;
      const missLow = !run.real || shot.impactYMoa < -run.tgt.halfHeightMoa;
      const bi = E.bermImpact({ xMoa: x, yMoa: y, muzzleVelFps: this._stats.muzzleVelFps });
      if (missHigh || !run.real) {
        this.S.later.push({
          at: this.S.t + Math.max(0.06, bi.tofSec - shot.tofSec),
          fn: () => { this._spawn3DDirt(bi.xMoa, bi.yMoa, bi.distanceM, false); },
        });
        this.S.later.sort((a, b) => a.at - b.at);
      } else {
        const groundY = missLow && run.real ? Math.min(y, run.tgt.yMoa - run.tgt.halfHeightMoa + 0.3) : bi.yMoa;
        this._spawn3DDirt(x, groundY, missLow ? run.tgt.distanceM : bi.distanceM, false);
      }
    }

    if (run.cross) {
      this._showCall('pen', 'CROSS-LANE', `minus ${E.DAILY.penalties.cross_lane}`);
      this.$('#dr-coach').className = 'bad';
      this._setCoach(`Lane ${E.DAILY.lane_number}, check your fire.`, `Outside lane limits. Minus ${E.DAILY.penalties.cross_lane}.`);
      return;
    }
    if (run.after) {
      this._showCall('pen', 'CEASE FIRE', `minus ${E.DAILY.penalties.after_cease_fire}`);
      this.$('#dr-coach').className = 'bad';
      this._setCoach('Round after cease fire.', `Minus ${E.DAILY.penalties.after_cease_fire}. Cease fire means stop.`);
      return;
    }

    if (this.G.mode !== 'run') return;
    if (!run.real) {
      this._showCall('miss', 'NO TARGET', 'round wasted');
    } else if (hit) {
      this._showCall(run.zone === 'edge' ? 'edge' : 'hit', run.zone === 'edge' ? 'EDGE' : 'HIT', `${run.tgt.distanceM} m · ${run.zone === 'edge' ? 'half points' : 'center'}`);
    } else {
      this._showCall('miss', 'MISS', `${run.tgt.distanceM} m · ${this._missDir(shot, run.tgt)}`);
    }

    const coach = this.$('#dr-coach');
    if (hit) {
      this.G.down.set(run.tgt.id, this.S.t);
      this._buzz(15);
      const all = run.ev.targets.every((t) => this.G.scored.has(t.id));
      const dir = Math.abs(shot.impactYMoa) >= Math.abs(shot.impactXMoa)
        ? (shot.impactYMoa < 0 ? 'low' : 'high')
        : (shot.impactXMoa > 0 ? 'left' : 'right');
      coach.className = run.zone === 'edge' ? 'mid' : 'good';
      this._setCoach(
        run.zone === 'edge' ? `Edge, ${dir}. ${run.tgt.distanceM} m.` : `Center. ${run.tgt.distanceM} m.`,
        all && run.ev.size > 1
          ? `${run.ev.size === 3 ? 'Triple' : 'Pair'} cleared, ${run.ev.multiplier}x.`
          : run.zone === 'edge'
            ? `Half points.${this.S.optic === 'red_dot' && shot.impactYMoa < 0 && run.tgt.distanceM >= 250 ? ' Hold higher out here.' : ''} ${this._windLine(shot)}`.trim()
            : ''
      );
      if (all && run.ev.size > 1) this._banner(`${run.ev.size === 3 ? 'TRIPLE' : 'PAIR'} CLEARED`, 800);
    } else {
      coach.className = 'bad';
      this._setCoach(run.real ? `Miss. ${run.tgt.distanceM} m.` : 'No target up. Round wasted.', run.real ? (this._windLine(shot) || why.line) : '');
    }
  }

  _readGroup() {
    const a = E.analyzeZeroGroup(this.S.group, this.S.zero, this._stats);
    const c = E.coachGroup(a, this.S.group);
    this.S.pending = { a, c };
    this._zeroDirty = true;
    this.$('#dr-coach').className = c.call === 'zeroed' ? 'good' : c.call === 'adjust_sights' ? 'mid' : 'bad';
    const sub = a.readable
      ? `Group ${a.groupMoa} MOA. Center ${Math.abs(a.offXMoa)} MOA ${a.offXMoa > 0 ? 'left' : 'right'}, ${Math.abs(a.offYMoa)} MOA ${a.offYMoa > 0 ? 'high' : 'low'}.`
      : c.detail;
    this._setCoach(c.line, sub);
    this.$('#dr-zbtns').style.display = 'flex';
    this.$('#dr-knob').textContent = 'DECIDE';
    this.$('#dr-zAdjust').classList.toggle('rec', c.touchSights);
    this.$('#dr-zLeave').classList.toggle('rec', !c.touchSights && c.call !== 'zeroed');
    this.$('#dr-zAdjust').textContent = a.readable
      ? `Adjust: ${Math.abs(a.recommend.clicksX)} ${a.recommend.clicksX >= 0 ? 'L' : 'R'}, ${Math.abs(a.recommend.clicksY)} ${a.recommend.clicksY >= 0 ? 'up' : 'down'}`
      : 'Adjust';
    this.$('#dr-zLeave').textContent = 'Leave the sights';
    if (this.S.groupNo >= this.DZ.groups) {
      this.$('#dr-zAdjust').textContent += ', go';
      this.$('#dr-zLeave').textContent = 'Leave them, go';
    }
    this._redrawZeroPaperTexture();
  }

  _nextGroup(adjust) {
    const { a, c } = this.S.pending;
    this.S.pending = null;
    this.$('#dr-zbtns').style.display = 'none';
    this.$('#dr-knob').textContent = 'PRESS';
    if (adjust && a.readable) {
      this.S.zero = E.applyClicks(this.S.zero, a.recommend.clicksX, a.recommend.clicksY);
    }
    if (this.S.groupNo >= this.DZ.groups) {
      this.startRun();
      return;
    }
    this.S.group = [];
    this.S.groupNo++;
    this.S.aim = { x: 0, y: 0 };
    this._zeroDirty = true;
    this._redrawZeroPaperTexture();
    this.$('#dr-coach').className = '';
    this._setCoach(
      adjust ? (c.touchSights ? `Sights moved. Fire ${this.DZ.rounds_per_group} more.` : 'Sights moved on a loose group. Watch this one.') : `Sights left alone. ${this.DZ.rounds_per_group} more.`,
      ''
    );
    this._tally();
  }

  _finishFollowThrough(held) {
    this.S.ft.done = true;
    const f = E.evaluateFollowThrough(held);
    if (!f.ok) {
      this.S.kick.vy *= f.recoveryMult;
      this.S.kick.vx *= f.recoveryMult;
      this.S.kick.vy += 40;
    }
  }

  // ---- Finish & Picture Result Card (Phase 5)
  _drawResultCard(r, code) {
    const cv = this.$('#dr-dCard');
    const g = cv.getContext('2d');
    const W = cv.width;
    const H = cv.height;
    g.clearRect(0, 0, W, H);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1c2117');
    bg.addColorStop(1, '#12150f');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#3a4131';
    g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, W - 3, H - 3);
    g.fillStyle = '#f0a93b';
    g.fillRect(0, 0, W, 6);

    const opticTag = { chevron_bdc: '4X', lpvo: 'LPVO', irons: 'IRONS', red_dot: 'DOT' }[this.S.optic] || 'DOT';
    const rifleTag = (!this.G.record && this._pracRifle === 'bench') ? ' · BENCH BUILD' : '';
    const dateLabel = this.G.record
      ? this.G.key
      : `${E.dailyKey()} · PRACTICE (${this.S.hr} BPM · ${opticTag}${rifleTag})`;
    g.fillStyle = '#f0a93b';
    g.font = '700 36px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText('HOLDTRACE', 40, 56);
    const brandW = g.measureText('HOLDTRACE').width;
    g.fillStyle = '#9aa089';
    g.font = '600 20px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText((this.G.record ? '3D DAILY RECORD RUN · ' : '3D ') + dateLabel, 40 + brandW + 14, 54);
    g.textAlign = 'right';
    g.fillStyle = '#e9e6d8';
    g.font = '700 26px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText(this.G.name, W - 40, 55);
    g.textAlign = 'left';

    g.fillStyle = '#e9e6d8';
    g.font = '700 132px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText(String(r.score), 38, 194);
    const sw = g.measureText(String(r.score)).width;
    g.fillStyle = '#7fd08a';
    g.font = '700 42px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText(`${r.hits}/${r.of} HITS`, 56 + sw, 144);
    g.fillStyle = '#9aa089';
    g.font = '600 22px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText(`${r.centerHits} center · ${r.edgeHits} edge · ${r.pairsCleared} pairs · ${r.triplesCleared} triples`, 56 + sw, 182);

    const st = this._currentStreak(E.dailyKey());
    if (st > 0) {
      g.textAlign = 'right';
      g.fillStyle = '#7fd08a';
      g.font = '600 22px "Barlow Condensed", "Arial Narrow", sans-serif';
      g.fillText(`${st}-DAY STREAK`, W - 40, 104);
      g.textAlign = 'left';
    }

    g.fillStyle = '#9aa089';
    g.font = '600 17px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText('COURSE ORDER · 40 TARGETS · GREEN CENTER · AMBER EDGE · RED MISS · MODELED', 40, 248);

    const marks = [];
    for (const ev of this.G.course.events) {
      for (const t of ev.targets) {
        marks.push({
          hit: this.G.scored.has(t.id),
          edge: this.G.zoneOf.get(t.id) === 'edge',
          ev: ev.index,
          size: ev.size,
        });
      }
    }
    const x0 = 40;
    const totalW = W - 80;
    const step = totalW / 40;
    const barW = Math.max(8, step - 5);
    const yTop = 266;
    const hHit = 68;
    const hMiss = 26;
    marks.forEach((m, i) => {
      const mx = x0 + i * step;
      g.fillStyle = '#23281e';
      g.fillRect(mx, yTop, barW, hHit);
      if (m.hit) {
        g.fillStyle = m.edge ? '#f0a93b' : '#7fd08a';
        g.fillRect(mx, m.edge ? yTop + hHit * 0.45 : yTop, barW, m.edge ? hHit * 0.55 : hHit);
      } else {
        g.fillStyle = '#ef6a5b';
        g.fillRect(mx, yTop + hHit - hMiss, barW, hMiss);
      }
      if (i > 0 && marks[i - 1].ev === m.ev) {
        g.fillStyle = 'rgba(240,169,59,0.55)';
        g.fillRect(mx - 4, yTop + hHit + 6, barW + 4, 3);
      } else if (m.size > 1) {
        g.fillStyle = 'rgba(240,169,59,0.55)';
        g.fillRect(mx, yTop + hHit + 6, barW, 3);
      }
    });

    g.fillStyle = '#9aa089';
    g.font = '500 17px "Barlow", sans-serif';
    const penNote = r.penalty ? `   |   SAFETY -${r.penalty}${r.notCleared ? ' (NOT CLEARED)' : ''}` : '';
    g.fillText(r.byDistance.map((d) => `${d.distanceM}m ${d.hits}/${d.targets}`).join('   ') + penNote, 40, 376);

    if (this.challenge) {
      const won = r.score > this.challenge.score;
      const tied = r.score === this.challenge.score;
      g.fillStyle = won ? 'rgba(127,208,138,0.14)' : 'rgba(240,169,59,0.13)';
      g.strokeStyle = won ? '#7fd08a' : '#f0a93b';
      g.lineWidth = 2;
      g.fillRect(40, 398, W - 80, 50);
      g.strokeRect(40, 398, W - 80, 50);
      g.fillStyle = won ? '#7fd08a' : '#f0a93b';
      g.font = '700 25px "Barlow Condensed", "Arial Narrow", sans-serif';
      g.fillText(this.challenge.text + (won ? '  ·  BEATEN' : tied ? '  ·  TIED' : ''), 56, 432);
    }

    g.strokeStyle = '#2d3326';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(40, 474);
    g.lineTo(W - 40, 474);
    g.stroke();

    g.fillStyle = '#9aa089';
    g.font = '600 20px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText('RUN CODE', 40, 520);
    const rcW = g.measureText('RUN CODE').width;
    g.fillStyle = '#f0a93b';
    g.font = '700 36px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText(code, 40 + rcW + 14, 522);
    g.textAlign = 'right';
    g.fillStyle = '#9aa089';
    g.font = '600 20px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText(`Beat ${this.G.name}: ${r.score}`, W - 40, 520);
    g.textAlign = 'left';
  }

  finish() {
    if (this.G.mode !== 'run' && this.G.mode !== 'cease') return;
    this.G.mode = 'done';
    if (this._pulse?.state?.live) this._pulse.stopLive();
    this._setPad('off');
    this._banner('');
    this._leftPtr = null;
    this._aimPtr = null;
    this._tp = null;
    this._actStart = null;
    this.S.breath.holding = false;

    const r = E.scoreDailyRun(this.G.course, this.G.hits, this.G.shots, {
      crossLane: this.G.crossLane,
      afterCeaseFire: this.G.afterCease,
      notCleared: this.G.notCleared,
    });
    const code = E.runCode(this.G.key, this.G.name, r.score, r.hits);
    this.G.result = {
      ...r,
      code,
      marks: this.G.course.events.flatMap((e) => e.targets.map((t) => (this.G.scored.has(t.id) ? 1 : 0))),
    };
    if (this.G.record) {
      this._recordDayDone(this.G.key);
      const b = store.get('ht_board_v1', []);
      b.push({ key: this.G.key, name: this.G.name, score: r.score, hits: r.hits, code });
      store.set('ht_board_v1', b.slice(-80));
    }

    this._drawResultCard(r, code);
    const coachEl = this.$('#dr-dCoach');
    if (coachEl) {
      const ex = this.S.zero ? this.S.zero.errorXMoa + this.S.zero.clicksX * this.S.zero.clickMoa : 0;
      const ey = this.S.zero ? this.S.zero.errorYMoa + this.S.zero.clicksY * this.S.zero.clickMoa : 0;
      this.G.coach = renderCoach(coachEl, {
        E,
        log: this.G.log || [],
        ctx: {
          baseBpm: this._realBpm || this.S.hr,
          zeroErrXMoa: ex,
          zeroErrYMoa: ey,
          hand: 'right',
          optic: this.S.optic,
          difficulty: this.G.diff,
        },
        result: r,
        cap: () => Promise.resolve(null),
        name: this.G.name,
      });
    }
    this.$('#dr-dShare').textContent = 'Save / Share Picture';
    this.$('#dr-dChallengeBtn').textContent = `Beat ${this.G.name}: ${r.score} Link`;
    this._boardHtml(this.$('#dr-dBoard'), E.dailyKey(), this.G.record ? code : null);
    this.$('#dr-done').hidden = false;
  }

  // ---- Sight Picture Drawing (Phase 3)
  _pulseTickAmount() {
    const norm = (this.S.pulseBeat || E.pulseState(this._shooterNow(), this.S.t)).beat01;
    return norm * (0.45 + 0.55 * Math.min(1, Math.max(0, (this.S.hr - 70) / 45)));
  }

  _drawPauseRing(g, rx, ry, baseR) {
    const bs = E.breathState(this.S.phase);
    const gasp = this.S.breath.exhausted > 0.01;
    const r = baseR + 3.6 + bs.lungFill * 15;
    g.save();
    g.lineWidth = bs.inPause && !gasp ? 1.9 : 1.25;
    g.strokeStyle = gasp ? 'rgba(239,106,91,0.68)' : bs.inPause ? 'rgba(127,208,138,0.88)' : 'rgba(233,230,216,0.34)';
    g.beginPath();
    g.arc(rx, ry, r, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  _drawRedDot(g, w, h, cx, cy, rx, ry, ppm) {
    const HR = Math.min(w, h) * 0.4;
    const hx = cx + (rx - cx) * 0.85;
    const hy = cy + (ry - cy) * 0.85;

    const big = Math.max(w, h) * 2.4;
    g.lineWidth = big;
    g.strokeStyle = 'rgba(9,11,8,0.34)';
    g.beginPath();
    g.arc(hx, hy, HR + big / 2, 0, Math.PI * 2);
    g.stroke();

    g.fillStyle = 'rgba(120,175,195,0.06)';
    g.beginPath();
    g.arc(hx, hy, HR, 0, Math.PI * 2);
    g.fill();

    // Lower-1/3 front sight post & protective ears inside the glass
    g.save();
    g.beginPath();
    g.arc(hx, hy, HR, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = 'rgba(14,15,13,0.52)';
    g.beginPath();
    g.moveTo(hx - HR * 0.3, hy + HR);
    g.lineTo(hx - HR * 0.16, hy + HR * 0.72);
    g.lineTo(hx - HR * 0.15, hy + HR * 0.5);
    g.lineTo(hx - HR * 0.1, hy + HR * 0.5);
    g.lineTo(hx - HR * 0.085, hy + HR * 0.7);
    g.lineTo(hx - HR * 0.022, hy + HR * 0.7);
    g.lineTo(hx - HR * 0.018, hy + HR * 0.52);
    g.lineTo(hx + HR * 0.018, hy + HR * 0.52);
    g.lineTo(hx + HR * 0.022, hy + HR * 0.7);
    g.lineTo(hx + HR * 0.085, hy + HR * 0.7);
    g.lineTo(hx + HR * 0.1, hy + HR * 0.5);
    g.lineTo(hx + HR * 0.15, hy + HR * 0.5);
    g.lineTo(hx + HR * 0.16, hy + HR * 0.72);
    g.lineTo(hx + HR * 0.3, hy + HR);
    g.closePath();
    g.fill();
    g.restore();

    g.lineWidth = HR * 0.16;
    g.strokeStyle = '#0a0b09';
    g.beginPath();
    g.arc(hx, hy, HR * 1.08, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 1.5;
    g.strokeStyle = '#41453d';
    g.beginPath();
    g.arc(hx, hy, HR, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#0a0b09';
    g.fillRect(hx - HR * 0.28, hy + HR * 1.15, HR * 0.56, h);
    g.fillRect(hx - HR * 0.5, hy + HR * 1.5, HR, h);

    const pt = this._pulseTickAmount();
    const spec = E.reticleSpec(this._stats);
    const baseR = Math.max(1.8, ((spec.dotMoa || 2.0) / 2) * ppm);
    const dotR = baseR * (1 + pt * 0.42);
    const ryTick = ry - pt * 1.3;
    this._drawPauseRing(g, rx, ryTick, baseR);

    const halo = g.createRadialGradient(rx, ryTick, dotR * 0.7, rx, ryTick, dotR * (1.75 + pt * 0.5));
    halo.addColorStop(0, `rgba(255,60,40,${(0.42 + pt * 0.36).toFixed(2)})`);
    halo.addColorStop(1, 'rgba(255,60,40,0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(rx, ryTick, dotR * (1.75 + pt * 0.5), 0, Math.PI * 2);
    g.fill();

    g.fillStyle = pt > 0.25 ? '#ff5947' : '#ff3323';
    g.beginPath();
    g.arc(rx, ryTick, dotR, 0, Math.PI * 2);
    g.fill();
  }

  _drawChevronOptic(g, w, h, cx, cy, rx, ry, ppm, bothEyesOpen, tubeR = 0, settle = 1) {
    const R = E.RETICLES.chevron_bdc;
    const HR = bothEyesOpen ? tubeR : Math.min(w, h) * 0.43;
    const hx = bothEyesOpen ? rx : cx + (rx - cx) * 0.3;
    const hy = bothEyesOpen ? ry : cy + (ry - cy) * 0.3;

    if (!bothEyesOpen) {
      const big = Math.max(w, h) * 2.4;
      g.lineWidth = big;
      g.strokeStyle = '#050605';
      g.beginPath();
      g.arc(hx, hy, HR + big / 2, 0, Math.PI * 2);
      g.stroke();
    }

    // Both-eyes-open ghost of nearby 1x targets overlaid inside the 4x tube while swinging
    if (bothEyesOpen && this.G.course) {
      const rt = this.S.t - this.G.t0;
      const ev = this.G.course.events.find((e) => rt >= e.upS && rt <= e.downS);
      if (ev) {
        g.save();
        g.beginPath();
        g.arc(hx, hy, HR - 1, 0, Math.PI * 2);
        g.clip();
        g.globalAlpha = 0.16 + 0.48 * (1 - settle);
        const { sightY, eyeZ } = this._eyeOrigin();
        for (const t of ev.targets) {
          if (this.G.down.has(t.id)) continue;
          const zD = zDistForMeters(t.distanceM);
          const wx = zD * Math.tan(t.xMoa * MOA_TO_RAD);
          const wy = sightY + zD * Math.tan(t.yMoa * MOA_TO_RAD);
          const ptScr = this._projectWorldToScreen(wx, wy, eyeZ + zD, w, h);
          const p1x = this._ppm;
          const hw = t.halfWidthMoa * p1x;
          const hh = t.halfHeightMoa * p1x;
          g.fillStyle = 'rgba(31,47,34,0.75)';
          g.fillRect(ptScr.x - hw, ptScr.y - hh, hw * 2, hh * 2);
        }
        g.restore();
      }
    }

    const kx = this.S.kick.x + this.S.nudge;
    const ky = this.S.kick.y;
    const sh = Math.min(1, Math.hypot(kx, ky) / 6 + (bothEyesOpen ? (1 - settle) * 0.28 : 0));
    if (sh > 0.02) {
      const sg = g.createRadialGradient(hx + kx * 9, hy - ky * 9, HR * (1 - 0.55 * sh), hx, hy, HR * 1.02);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(1, 'rgba(0,0,0,0.92)');
      g.fillStyle = sg;
      g.beginPath();
      g.arc(hx, hy, HR, 0, Math.PI * 2);
      g.fill();
    }

    g.lineWidth = bothEyesOpen ? Math.max(8, HR * 0.10) : 3;
    g.strokeStyle = 'rgba(8,9,7,0.94)';
    g.beginPath();
    g.arc(hx, hy, HR + (bothEyesOpen ? HR * 0.04 : 0), 0, Math.PI * 2);
    g.stroke();

    g.save();
    g.beginPath();
    g.arc(hx, hy, HR - 1, 0, Math.PI * 2);
    g.clip();

    const pt = this._pulseTickAmount();
    const ryTick = ry - pt * 1.3;
    this._drawPauseRing(g, rx, ryTick, Math.max(3, 0.7 * ppm));

    const P = (x, y) => [rx + x * ppm, ryTick + y * ppm];
    const base = R.chevron_base_moa / 2;
    const leg = R.chevron_leg_moa;
    const in200 = R.marks[1].drop;
    const bot = R.marks[2].drop - 0.5;
    const poly = [[0, 0], [base, bot], [base - leg * 1.25, bot], [0, in200], [-(base - leg * 1.25), bot], [-base, bot]];

    g.shadowColor = `rgba(255,60,40,${(0.7 + pt * 0.3).toFixed(2)})`;
    g.shadowBlur = 6 + pt * 5;
    g.fillStyle = pt > 0.25 ? '#ff5c48' : '#ff3a26';
    g.beginPath();
    poly.forEach(([x, y], i) => {
      const [X, Y] = P(x, y);
      if (i) g.lineTo(X, Y);
      else g.moveTo(X, Y);
    });
    g.closePath();
    g.fill();
    g.shadowBlur = 0;

    g.strokeStyle = '#0c0d0b';
    g.fillStyle = '#0c0d0b';
    g.lineWidth = Math.max(1.2, 0.18 * ppm);
    const last = R.marks[R.marks.length - 1];
    g.beginPath();
    g.moveTo(...P(0, R.marks[2].drop));
    g.lineTo(...P(0, last.drop + 4));
    g.stroke();

    // Lit tip of the 300 m post (25 m zero aim point, centered under chevron level with its base)
    {
      const tw = Math.max(1.6, 0.26 * ppm);
      g.save();
      g.shadowColor = 'rgba(255,60,40,0.8)';
      g.shadowBlur = 5;
      g.fillStyle = '#ff3a26';
      const [tx, ty] = P(0, R.marks[2].drop);
      const [, by] = P(0, R.marks[2].drop + 1.6);
      g.beginPath();
      g.moveTo(tx, ty - tw * 0.4);
      g.lineTo(tx + tw / 2, ty + tw * 0.6);
      g.lineTo(tx + tw / 2, by);
      g.lineTo(tx - tw / 2, by);
      g.lineTo(tx - tw / 2, ty + tw * 0.6);
      g.closePath();
      g.fill();
      g.restore();
    }

    g.font = `600 ${Math.max(9, ppm * 1.1)}px "Barlow Condensed", sans-serif`;
    for (const m of R.marks) {
      if (m.width > 0) {
        g.beginPath();
        g.moveTo(...P(-m.width / 2, m.drop));
        g.lineTo(...P(m.width / 2, m.drop));
        g.stroke();
        if ((m.m / 100) % 2 === 0) {
          const [X, Y] = P(m.width / 2 + 0.6, m.drop);
          g.fillText(String(m.m / 100), X, Y + 4);
        }
      }
    }
    g.restore();
  }

  _projectWorldToScreen(wx, wy, wz, w, h) {
    this._tmpVec.set(wx, wy, wz).project(this.camera);
    return {
      x: (this._tmpVec.x * 0.5 + 0.5) * w,
      y: (-this._tmpVec.y * 0.5 + 0.5) * h,
    };
  }

  _drawIronsOptic(g, w, h, cx, cy, rx, ry, ppm) {
    const pt = this._pulseTickAmount();
    const ryT = ry - pt * 1.3;
    const R = Math.min(w, h) * 0.30;
    const ax = cx + (rx - cx) * 0.55;
    const ay = cy + (ry - cy) * 0.55;

    const big = Math.max(w, h) * 2.2;
    const rg = g.createRadialGradient(ax, ay, R * 0.82, ax, ay, R * 1.5);
    rg.addColorStop(0, 'rgba(12,13,11,0)');
    rg.addColorStop(0.35, 'rgba(12,13,11,0.82)');
    rg.addColorStop(1, 'rgba(12,13,11,0.96)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(ax, ay, R * 1.5, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = big;
    g.strokeStyle = 'rgba(12,13,11,0.96)';
    g.beginPath();
    g.arc(ax, ay, R * 1.5 + big / 2, 0, Math.PI * 2);
    g.stroke();

    const pw = Math.max(3.2, E.RETICLES.irons.post_width_moa * ppm * 0.5);
    const wingGap = pw * 3.2;
    g.fillStyle = '#0e0f0d';
    g.beginPath();
    g.moveTo(rx - pw / 2, ryT);
    g.lineTo(rx + pw / 2, ryT);
    g.lineTo(rx + pw * 0.7, h);
    g.lineTo(rx - pw * 0.7, h);
    g.closePath();
    g.fill();
    for (const sg of [-1, 1]) {
      g.beginPath();
      g.moveTo(rx + sg * wingGap, ryT + pw * 1.2);
      g.lineTo(rx + sg * (wingGap + pw * 0.9), ryT + pw * 1.4);
      g.lineTo(rx + sg * (wingGap + pw * 2.6), h);
      g.lineTo(rx + sg * (wingGap - pw * 0.2), h);
      g.closePath();
      g.fill();
    }
    this._drawPauseRing(g, rx, ryT - 2, 2.5);
  }

  _drawLpvoOptic(g, w, h, cx, cy, rx, ry, ppm, bothEyesOpen, tubeR = 0, settle = 1) {
    const spec = E.reticleSpec(this._stats);
    const HR = bothEyesOpen ? tubeR : Math.min(w, h) * 0.43;
    const hx = bothEyesOpen ? rx : cx + (rx - cx) * 0.3;
    const hy = bothEyesOpen ? ry : cy + (ry - cy) * 0.3;

    if (!bothEyesOpen) {
      const big = Math.max(w, h) * 2.4;
      g.lineWidth = big;
      g.strokeStyle = '#050605';
      g.beginPath();
      g.arc(hx, hy, HR + big / 2, 0, Math.PI * 2);
      g.stroke();
    }

    const kx = this.S.kick.x + this.S.nudge;
    const ky = this.S.kick.y;
    const sh = Math.min(1, Math.hypot(kx, ky) / 6 + (bothEyesOpen ? (1 - settle) * 0.22 : 0));
    if (sh > 0.02) {
      const sg = g.createRadialGradient(hx + kx * 8, hy - ky * 8, HR * (1 - 0.50 * sh), hx, hy, HR * 1.02);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(1, 'rgba(0,0,0,0.90)');
      g.fillStyle = sg;
      g.beginPath();
      g.arc(hx, hy, HR, 0, Math.PI * 2);
      g.fill();
    }

    g.lineWidth = bothEyesOpen ? Math.max(8, HR * 0.09) : 3;
    g.strokeStyle = 'rgba(18,16,14,0.95)';
    g.beginPath();
    g.arc(hx, hy, HR + (bothEyesOpen ? HR * 0.04 : 0), 0, Math.PI * 2);
    g.stroke();

    g.save();
    g.beginPath();
    g.arc(hx, hy, HR - 1, 0, Math.PI * 2);
    g.clip();

    const pt = this._pulseTickAmount();
    const ryTick = ry - pt * 1.3;
    this._drawPauseRing(g, rx, ryTick, Math.max(3, 0.8 * ppm));

    const px = (moa) => moa * ppm;
    const hsR = Math.max(5, px(spec.horseshoeRadiusMoa || 4.8));
    const outerGap = Math.max(hsR * 1.35, px(6.2));
    const reach = px((spec.hashEveryMoa || 2) * (spec.hashCount || 10));

    g.strokeStyle = 'rgba(12,15,20,0.92)';
    g.lineWidth = Math.max(1.1, px(0.16));
    g.beginPath();
    g.moveTo(rx - reach, ryTick); g.lineTo(rx - outerGap, ryTick);
    g.moveTo(rx + outerGap, ryTick); g.lineTo(rx + reach, ryTick);
    g.moveTo(rx, ryTick + outerGap); g.lineTo(rx, ryTick + reach * 1.15);
    g.stroke();

    g.strokeStyle = '#ff2a1f';
    g.lineWidth = Math.max(2.0, px(0.60));
    g.beginPath();
    g.arc(rx, ryTick, hsR, Math.PI * 0.76, Math.PI * 0.24, false);
    g.stroke();

    const dotR = Math.max(1.8, px((spec.dotMoa || 0.65) / 2));
    g.fillStyle = '#ff2a1f';
    g.beginPath();
    g.arc(rx, ryTick, dotR, 0, Math.PI * 2);
    g.fill();

    g.font = '700 10px "Barlow Condensed", sans-serif';
    g.textBaseline = 'middle';
    for (const m of (spec.marks || [])) {
      const my = ryTick + px(m.belowAimMoa);
      const half = Math.max(5, px(1.3));
      g.strokeStyle = '#ef4444';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(rx - half, my);
      g.lineTo(rx + half, my);
      g.stroke();
      g.fillStyle = '#fca5a5';
      g.textAlign = 'left';
      g.fillText(String(m.distanceYd), rx + half + 4, my);
    }
    g.restore();
  }

  _drawOverlay(w, h, rx, ry, settle) {
    const g = this._ctx;
    g.clearRect(0, 0, w, h);
    if (this.G.mode !== 'zero' && this.G.mode !== 'run') return;

    g.save();
    if (this.S.flash > 0) {
      g.translate((Math.random() - 0.5) * 7 * this.S.flash, (Math.random() - 0.5) * 7 * this.S.flash);
    }

    const scx = w / 2;
    const scy = h / 2;
    if (this.isRun() && this.S.optic === 'chevron_bdc') {
      const HR = Math.min(w, h) * 0.27;
      const mag = E.RETICLES.chevron_bdc.magnification;
      this._drawChevronOptic(g, w, h, scx, scy, rx, ry, this._ppm * mag, true, HR, settle);
    } else if (this.S.optic === 'chevron_bdc') {
      this._drawChevronOptic(g, w, h, scx, scy, rx, ry, this._ppm * E.RETICLES.chevron_bdc.magnification, false);
    } else if (this.S.optic === 'lpvo') {
      const mag = Math.max(1, this._stats?.activeMag || 4);
      const bothOpen = this.isRun() && mag > 1.15;
      const HR = Math.min(w, h) * 0.29;
      this._drawLpvoOptic(g, w, h, scx, scy, rx, ry, this._ppm * (this.isRun() ? mag : 1), bothOpen, HR, settle);
    } else if (this.S.optic === 'irons') {
      this._drawIronsOptic(g, w, h, scx, scy, rx, ry, this._ppm);
    } else {
      this._drawRedDot(g, w, h, scx, scy, rx, ry, this._ppm);
    }

    // Only 1x optics show edge pointers if a target sits completely outside the screen; 4x chevron NEVER shows pointer arrows!
    if (this.isRun() && this.S.optic !== 'chevron_bdc' && !(this.S.optic === 'lpvo' && (this._stats?.activeMag || 4) > 1.5) && this.G.course) {
      const rt = this.S.t - this.G.t0;
      const ev = this.G.course.events.find((e) => rt >= e.upS && rt <= e.downS);
      if (ev) {
        const { sightY, eyeZ } = this._eyeOrigin();
        const padX = 8;
        for (const t of ev.targets) {
          if (this.G.down.has(t.id)) continue;
          const zD = zDistForMeters(t.distanceM);
          const wx = zD * Math.tan(t.xMoa * MOA_TO_RAD);
          const wy = sightY + zD * Math.tan(t.yMoa * MOA_TO_RAD);
          const pt = this._projectWorldToScreen(wx, wy, eyeZ + zD, w, h);
          const hw = t.halfWidthMoa * this._ppm;
          if (pt.x < padX - hw * 0.3 || pt.x > w - padX + hw * 0.3) {
            const L = pt.x < w / 2;
            const ay = Math.max(70, Math.min(h - 230, pt.y));
            g.fillStyle = '#f0a93b';
            g.beginPath();
            g.moveTo(L ? padX : w - padX, ay);
            g.lineTo(L ? padX + 20 : w - padX - 20, ay - 12);
            g.lineTo(L ? padX + 20 : w - padX - 20, ay + 12);
            g.closePath();
            g.fill();
          }
        }
      }
    }

    g.restore();
    // Tunnel vision darkening vignette when holding breath past steady window
    if (this.S.bv && this.S.bv.vision > 0.01 && (this.G.mode === 'zero' || this.G.mode === 'run')) {
      const v = this.S.bv.vision;
      const r0 = Math.min(w, h) * (0.62 - 0.32 * v);
      const vg = g.createRadialGradient(w / 2, h * 0.45, r0, w / 2, h * 0.45, Math.max(w, h) * 0.8);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(0,0,0,${(0.85 * v).toFixed(3)})`);
      g.fillStyle = vg;
      g.fillRect(0, 0, w, h);
    }
    if (this.S.flash > 0) {
      g.fillStyle = `rgba(255,244,214,${(0.28 * this.S.flash).toFixed(3)})`;
      g.fillRect(0, 0, w, h);
    }
  }

  // ---- Main Update & Render
  update(dt) {
    if (!this.active) return false;
    const now = performance.now();
    const sdt = Math.min(0.05, dt || (this._lastWallMs ? (now - this._lastWallMs) / 1000 : 0.016));
    this._lastWallMs = now;
    const S = this.S;
    const G = this.G;
    S.t += sdt;

    if (this._bannerT && now > this._bannerT) this._banner('');

    // Flick-to-target glide & 0.18s auto-breath-hold when dragging directly on the range
    const b = S.breath;
    if (S.glide) {
      const u = Math.min(1, (S.t - S.glide.t0) / S.glide.dur);
      const e2 = 1 - (1 - u) ** 3;
      S.aim.x = S.glide.fx + (S.glide.tx - S.glide.fx) * e2;
      S.aim.y = S.glide.fy + (S.glide.ty - S.glide.fy) * e2;
      S.aimVel = Math.max(S.aimVel || 0, 120 * (1 - u));
      if (u >= 1) S.glide = null;
    }
    if (this._leftPtr !== null && !this._leftOnPad && !this._shiftHeld) {
      b.holding = !S.glide && (S.t - this._lastMoveT > 0.18);
    }

    // Body model (heart rate, lungs, breath debt, tremor & tunnel vision)
    if (!S.body) {
      S.body = E.createBody({ baseBpm: S.hr, position: S.position || 'prone_supported', kit: 'full_kit', seed: 4242 });
    }
    const activeLine = G.mode === 'zero' || G.mode === 'run';
    E.bodyStep(S.body, sdt, {
      holding: b.holding && activeLine,
      position: S.position || 'prone_supported',
      measuredBpm: this._useRealPulse ? this._pulse.liveBpm() : null,
    });
    const bv = S.bv = E.bodyView(S.body);
    const canHold = bv.holding;
    b.exhausted = bv.gasp;
    b.holdElapsed = bv.holdS;
    S.phase = bv.breathPhase;
    this._tiltStep(sdt);

    S.nudge += ((this._tp ? Math.max(-1, Math.min(1, (this._tp.cx || 0) / E.PRESS.full_drift)) * (this._stats?.triggerDisturbanceMoa || 0.8) * 0.5 : 0) - S.nudge) * Math.min(1, sdt * 18);
    const bs = E.breathState(S.phase);

    const pb = E.pulseState(this._shooterNow(), S.t);
    S.pulseBeat = pb;
    if ((G.mode === 'zero' || G.mode === 'run') && pb.beatIndex !== S.beatIdx && pb.beat01 > 0.5) {
      S.beatIdx = pb.beatIndex;
      this._heartbeat(bv.bpm, canHold);
    }

    // Recoil spring recovery
    const k = S.kick;
    const subSteps = 4;
    const hStep = sdt / subSteps;
    for (let i = 0; i < subSteps; i++) {
      k.vx += (-150 * k.x - 15 * k.vx) * hStep;
      k.vy += (-150 * k.y - 15 * k.vy) * hStep;
      k.x += k.vx * hStep;
      k.y += k.vy * hStep;
    }
    S.flash = Math.max(0, S.flash - sdt * 9);
    S.heat = E.decayBarrelHeat(S.heat, sdt);

    // Record sight trace & fire scheduled events (TOF impacts, berm dirt, tape analysis, reloads)
    if (this._stats) {
      const pNoKick = this._sightOffset();
      S.buf.push({ t: S.t, x: pNoKick.x - S.kick.x, y: pNoKick.y - S.kick.y });
      while (S.buf.length && S.buf[0].t < S.t - E.TAPE.window_s) S.buf.shift();
    }
    while (S.later.length && S.later[0].at <= S.t) S.later.shift().fn();

    // Update breath, air comfort bar & live heart rate HUD
    const bBtn = this.$('#dr-breath');
    bBtn.classList.toggle('on', canHold);
    bBtn.classList.toggle('gasp', b.exhausted > 0.01);
    bBtn.classList.toggle('pause', bs.inPause && b.exhausted <= 0.01);
    this.$('#dr-lung').style.height = `${Math.round(bs.lungFill * 100)}%`;
    const airEl = this.$('#dr-air');
    if (airEl) {
      const left = Math.max(0, 1 - bv.debt);
      airEl.style.height = `${Math.round(left * 100)}%`;
      airEl.className = bv.debt > 0.55 ? 'low' : bv.debt > 0.25 ? 'mid' : '';
    }
    const hrEl = this.$('#dr-hr');
    if (hrEl) {
      const up = bv.bpm - S.hr;
      hrEl.textContent = `${Math.round(bv.bpm)} BPM${bv.measured ? ' LIVE' : this._realBpm ? ' YOU' : ''}`;
      hrEl.className = up > 12 ? 'hi' : up > 5 ? 'up' : '';
    }
    this.$('#dr-bLabel').textContent = b.exhausted > 0.01
      ? 'Out of air'
      : canHold
        ? (bs.inPause || bs.lungFill < 0.3 ? (bv.holdLeftS > 0 ? 'Holding' : 'Shaking') : bs.inhaling ? 'Lungs full' : 'Half breath')
        : bs.inPause
          ? 'Pause'
          : bs.inhaling
            ? 'Breathe in'
            : 'Breathe out';
    this.$('#dr-bSub').textContent = canHold
      ? (bv.holdLeftS > 0 ? `${bv.holdLeftS.toFixed(1)} s steady` : 'shaking: breathe')
      : bs.inPause
        ? 'press now'
        : 'drag anywhere to aim';

    // Trigger slide / Space squeeze / Engine 3.2 Riding the Reset / Gamepad RT
    if (this._spaceSqueeze && !this._spaceSqueeze.fired && S.track && this._padMode === 'trigger') {
      const elSec = (now - this._spaceSqueeze.t0) / 1000;
      const yProg = Math.min(1, elSec / Math.max(0.55, E.PRESS.good_press_s * 1.1));
      this._spaceSqueeze.samples.push({ t: elSec, y: yProg, x: 0 });
      this._setKnob(yProg, 0, 0);
      if (yProg >= S.track.breakAt) {
        this._spaceSqueeze.fired = true;
        this._fire(this._spaceSqueeze.samples);
      }
    } else if (this._tp && S.track && this._padMode === 'trigger') {
      const p = this._pressProgress(this._tp);
      // A press from the reset starts its clock when the finger presses rearward again, not while resting at reset
      if (this._tp.fromReset && p.y <= (this._tp.minY ?? p.y) + 0.008) {
        this._tp.minY = Math.min(this._tp.minY ?? p.y, p.y);
        this._tp.samples = [];
        this._tp.t0 = now;
      }
      if (this._tp.moved || !this._tp.samples.length) {
        this._tp.samples.push({ t: (now - this._tp.t0) / 1000, y: p.y, x: p.x });
        this._tp.moved = false;
      }
      this._tp.cx = p.x;
      this._setKnob(p.y, p.xPx, p.squash);
      this._takeup(Math.abs(p.y - (this._tp.ly ?? p.y)) / Math.max(1e-3, sdt));
      this._tp.ly = p.y;
      if (p.y >= S.track.breakAt) {
        this._fire(this._tp.samples);
      }
    } else {
      this._takeup(0);
    }

    // Riding the reset: hold through recoil, ease forward to the green RESET click, press again on the shorter clock
    if (S.held && S.feel && this._padMode === 'trigger') {
      const p = this._pressProgress(S.held);
      this._setKnob(Math.min(S.feel.overtravelTo, Math.max(p.y, 0)), p.xPx, 0);
      if (!S.held.reset && S.held.moved && p.y <= S.feel.resetAt) {
        S.held.reset = true;
        this._trigResetSfx();
        this._buzz(12);
        if (S.brk && S.brk.released == null) S.brk.released = S.t;
        if (S.ft && !S.ft.done) this._finishFollowThrough((now - S.ft.t0) / 1000);
        if (this._liveMode() && !S.pending) {
          this._tp = { ...S.held, t0: now, samples: [], minY: null, fromReset: true, walled: true, through: true, moved: true, grit: null, ly: null };
          S.held = null;
          S.mustLift = false;
          const trig = this.$('#dr-trig');
          trig?.classList.remove('hold');
          trig?.classList.add('live');
        }
      }
    } else if (S.held) {
      S.held = null;
    }

    this._gpPoll(sdt);
    this._drawKnob(sdt);
    if (S.ft && !S.ft.done && (now - S.ft.t0) / 1000 >= E.PRESS.follow_through_s) {
      this._finishFollowThrough(E.PRESS.follow_through_s);
      if (this._padMode === 'trigger') this.$('#dr-knob').textContent = 'RESET';
    }

    // Course timing & target pop-up animations
    if (G.mode === 'zero') {
      this._tally();
      if (S.t - G.zeroT0 >= this.DZ.seconds) {
        this.startRun();
        this._setCoach('Time. Zero is what it is.', 'Targets coming up.');
      }
    } else if (G.mode === 'run') {
      const rt = S.t - G.t0;
      const c = G.course;
      if (!G.openDone && c.opening) {
        const e0 = c.events[c.opening.eventIndex];
        if (rt > e0.downS || e0.targets.every((t) => G.scored.has(t.id))) {
          G.openDone = true;
          const delay = G.scored.has(e0.targets[0].id) ? 0.5 : 0;
          S.later.push({
            at: S.t + delay,
            fn: () => { if (G.mode === 'run') this._setPosition(c.positions[0]); },
          });
          S.later.sort((a, b) => a.at - b.at);
        }
      }
      this._tally();
      if (rt < E.DAILY.lead_in_s) this._banner(String(Math.ceil(E.DAILY.lead_in_s - rt)), 300);
      const ev = c.events.find((e) => rt >= e.upS && rt <= e.downS);
      if (ev && ev.index !== G.lastEv) {
        G.lastEv = ev.index;
        this._tick(1300, 0.04);
        this._banner(ev.size === 3 ? 'TRIPLE 2x' : ev.size === 2 ? 'PAIR 1.5x' : '', 900);
      }
      this._updatePopUpTargets3D(rt);
      const outOf = this._padMode === 'empty' || (S.weapon && E.weaponStatus(S.weapon).outOfAmmo);
      if (rt > c.durationS + 1 || (outOf && S.t - G.lastShotT > 1.3)) {
        this._startCeaseFire();
      }
    } else if (G.mode === 'cease') {
      this._tally();
      this._updatePopUpTargets3D(S.t - G.t0);
      if (this._padMode === 'unload' && (S.t - G.unloadT0) >= E.DAILY.clear_s) {
        G.notCleared = true;
        this._showCall('pen', 'NOT CLEARED', `minus ${E.DAILY.penalties.not_cleared}`);
        this.$('#dr-coach').className = 'bad';
        this._setCoach('Not cleared.', `Minus ${E.DAILY.penalties.not_cleared}. Always unload and show clear.`);
        this._setPad('off');
        S.later.push({ at: S.t + 0.65, fn: () => this.finish() });
        S.later.sort((a, b) => a.at - b.at);
      }
    }

    // Animate 3D dust puffs & brass
    this._update3DFx(sdt);

    if (typeof this.world?.setDailyWindMph === 'function') {
      const wMph = (E.dailyWindAt && G.course?.wind)
        ? E.dailyWindAt(G.course.wind, (G.mode === 'run' || G.mode === 'cease') ? (S.t - G.t0) : S.t)
        : 3.5;
      this.world.setDailyWindMph(wMph);
    }

    // Update 3D camera: view follows the rifle so the optic reticle / 4x tube stays centered on screen
    this._resizeCanvas();
    const { sightY, eyeZ } = this._eyeOrigin();
    this.camera.position.set(0, sightY, eyeZ);
    this.camera.up.set(0, 1, 0);

    const w = this._root.clientWidth || window.innerWidth;
    const h = this._root.clientHeight || window.innerHeight;
    const scx = w / 2;
    const followRange = this.isRun() || G.mode === 'cease';
    const camYawMoa = followRange ? S.aim.x : 0;
    const camPitchMoa = followRange ? S.aim.y : 0;
    this._camYawRad = camYawMoa * MOA_TO_RAD;
    this._camPitchRad = camPitchMoa * MOA_TO_RAD;

    if (Math.abs(this.camera.fov - this._camFov) > 0.02) {
      this.camera.fov = this._camFov;
      this.camera.updateProjectionMatrix();
    }
    const lookDist = 100;
    this.camera.lookAt(
      lookDist * Math.tan(this._camYawRad),
      sightY + lookDist * Math.tan(this._camPitchRad),
      eyeZ + lookDist
    );
    this.camera.updateMatrixWorld(true);

    // Compute exact screen aim point (rx, ry) and 4x settle
    let rx = scx;
    let ry = h / 2;
    if (this._stats && (G.mode === 'zero' || G.mode === 'run')) {
      const s = this._sightOffset();
      const aimX = s.x + S.nudge;
      const aimY = s.y;
      const scr = this._projectWorldToScreen(
        100 * Math.tan(aimX * MOA_TO_RAD),
        sightY + 100 * Math.tan(aimY * MOA_TO_RAD),
        eyeZ + 100,
        w,
        h
      );
      rx = scr.x;
      ry = scr.y;
    }
    S.aimVel = (S.aimVel || 0) * 0.86;
    const settle = 1 - Math.max(0, Math.min(1, (S.aimVel - 18) / 70));
    this._frameAim = { rx, ry, settle, w, h };

    return true;
  }

  render() {
    if (!this.active || !this.renderer) return;
    const w = this._root.clientWidth || window.innerWidth;
    const h = this._root.clientHeight || window.innerHeight;
    const { rx, ry, settle } = this._frameAim || { rx: w / 2, ry: h / 2, settle: 1 };

    // 1. Render main 1x 3D range
    this.renderer.autoClear = true;
    this.renderer.render(this.scene, this.camera);

    // 2. If 4x chevron or magnified LPVO both-eyes-open during Run, render zoomed view into _scopeRT and composite inside tube circle
    const tubeMag = this.S.optic === 'chevron_bdc'
      ? E.RETICLES.chevron_bdc.magnification
      : (this.S.optic === 'lpvo' ? Math.max(1, this._stats?.activeMag || 4) : 1);
    if (this.isRun() && tubeMag > 1.15 && this._stats) {
      const { sightY, eyeZ } = this._eyeOrigin();
      const s = this._sightOffset();
      const aimX = s.x + this.S.nudge;
      const aimY = s.y;
      const HR = Math.min(w, h) * (this.S.optic === 'lpvo' ? 0.29 : 0.27);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const wantSz = Math.max(128, Math.round(HR * 2 * dpr));
      if (this._scopeRT.width !== wantSz || this._scopeRT.height !== wantSz) {
        this._scopeRT.setSize(wantSz, wantSz);
      }

      const halfHeightMoa = HR / (this._ppm * tubeMag);
      const tubeFovDeg = (2 * Math.atan(halfHeightMoa * Math.tan(MOA_TO_RAD))) * (180 / Math.PI);
      this._cam4x.fov = tubeFovDeg;
      this._cam4x.aspect = 1.0;
      this._cam4x.updateProjectionMatrix();
      this._cam4x.position.set(0, sightY, eyeZ);
      this._cam4x.up.set(0, 1, 0);
      this._cam4x.lookAt(
        100 * Math.tan(aimX * MOA_TO_RAD),
        sightY + 100 * Math.tan(aimY * MOA_TO_RAD),
        eyeZ + 100
      );
      this._cam4x.updateMatrixWorld(true);

      this.renderer.setRenderTarget(this._scopeRT);
      this.renderer.clear();
      this.renderer.render(this.scene, this._cam4x);
      this.renderer.setRenderTarget(null);

      this._scopeOrtho.right = w;
      this._scopeOrtho.top = h;
      this._scopeOrtho.updateProjectionMatrix();
      this._scopeMesh.position.set(rx, h - ry, 0);
      this._scopeMesh.scale.set(HR, HR, 1);
      this._scopeMat.opacity = 0.25 + 0.75 * settle;

      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this._scopeScene, this._scopeOrtho);
      this.renderer.autoClear = true;
    }

    // 3. Draw 2D reticle, pause ring, pulse tick, bezel on top
    this._drawOverlay(w, h, rx, ry, settle);
  }

  _updatePopUpTargets3D(rt) {
    const twitchS = 0.08;
    const activeSet = new Map();
    if (this.G.course) {
      for (const e of this.G.course.events) {
        if (rt < e.upS || rt > e.downS + 0.35) continue;
        for (const t of e.targets) {
          activeSet.set(t.id, { t, e });
        }
      }
    }

    for (const node of this._emplNodes.values()) {
      node.pivot.rotation.set(Math.PI * 0.52, 0, 0);
      node.pivot.visible = false;
      node.centerDisc.visible = false;
      node.silMat.emissiveIntensity = 0.28;
    }

    for (const { t, e } of activeSet.values()) {
      const node = this._emplNodes.get(t.emplacement);
      if (!node) continue;
      const dn = this.G.down.get(t.id);
      const dtHit = dn != null ? this.S.t - dn : -1;
      let k = Math.min(1, (rt - e.upS) / 0.14);
      if (dn != null) {
        if (dtHit > twitchS) k *= Math.max(0, 1 - (dtHit - twitchS) / 0.16);
      } else if (rt > e.downS) {
        k *= Math.max(0, 1 - (rt - e.downS) / 0.25);
      }
      if (k <= 0.01) continue;

      const tw = (dn != null && dtHit <= twitchS) ? Math.sin(dtHit * 115) * (1 - dtHit / twitchS) : 0;
      node.pivot.visible = true;
      node.pivot.rotation.x = (1 - k) * (Math.PI * 0.52);
      node.pivot.rotation.z = tw * 0.08;
      node.silMat.emissiveIntensity = (dn != null && dtHit < twitchS) ? 0.58 : 0.28;
      node.centerDisc.visible = dn == null && k > 0.96;
    }
  }

  _update3DFx(sdt) {
    for (let i = this._dustPuffs.length - 1; i >= 0; i--) {
      const dp = this._dustPuffs[i];
      dp.age += sdt;
      if (dp.age >= dp.life) {
        this.fxGroup.remove(dp.mesh);
        dp.mesh.material?.dispose?.();
        this._dustPuffs.splice(i, 1);
        continue;
      }
      const u = dp.age / dp.life;
      dp.mesh.position.x += dp.vx * sdt;
      dp.mesh.position.y += dp.vy * (1 - u * 0.65) * sdt;
      dp.mesh.position.z += dp.vz * sdt;
      dp.mesh.scale.setScalar(dp.baseScale * (1 + u * 2.1));
      dp.mesh.material.opacity = dp.baseOpacity * Math.sin(Math.min(1, u * 5) * Math.PI * 0.5) * Math.pow(1 - u, 1.5);
    }

    for (let i = this._brassCases.length - 1; i >= 0; i--) {
      const bc = this._brassCases[i];
      bc.age += sdt;
      if (bc.age >= bc.life) {
        this.fxGroup.remove(bc.mesh);
        this._brassCases.splice(i, 1);
        continue;
      }
      bc.vel.y -= 9.8 * sdt;
      bc.mesh.position.addScaledVector(bc.vel, sdt);
      bc.mesh.rotation.x += bc.spin.x * sdt;
      bc.mesh.rotation.y += bc.spin.y * sdt;
      bc.mesh.rotation.z += bc.spin.z * sdt;
    }
  }

  // Test hook helpers for automated Playwright robots (read-only info & direct UI actions)
  info() {
    const { rx, ry } = this._frameAim || { rx: 0, ry: 0 };
    const w = this.S.weapon;
    const st = w ? E.weaponStatus(w) : null;
    return {
      mode: this.G.mode,
      pad: this._padMode,
      steps: this._steps.slice(this._stepIdx),
      notCleared: this.G.notCleared,
      crossLane: this.G.crossLane,
      afterCease: this.G.afterCease,
      position: this.S.position,
      bodyBpm: this.S.bv ? this.S.bv.bpm : this.S.hr,
      bv: this.S.bv ? {
        bpm: this.S.bv.bpm,
        debt: this.S.bv.debt,
        holdLeftS: this.S.bv.holdLeftS,
        gasp: this.S.bv.gasp,
        vision: this.S.bv.vision,
      } : null,
      weapon: w ? {
        magIn: w.magIn,
        magSeated: w.magSeated,
        chamber: w.chamber,
        bolt: w.bolt,
        spareMags: st?.spareMags ?? 0,
        roundsInMag: st?.roundsInMag ?? 0,
      } : null,
      zeroAimOffset: this.S.zero ? E.zeroAimOffsetMoa(this.S.zero) : { x: 0, y: 0 },
      ppm: this._ppm,
      needPx: Math.ceil(this._slideNeed() * this.S.track.lengthPx * 0.48),
      inPause: E.breathState(this.S.phase).inPause,
      aim: { ...this.S.aim },
      rx,
      ry,
      fov: this._camFov,
      score: this.G.score,
      hits: this.G.hits.length,
      shotsInRun: this.G.shots,
      feel: this.S.feel ? { wallAt: this.S.feel.wallAt, resetAt: this.S.feel.resetAt, stages: this.S.feel.stages, grit: this.S.feel.grit } : null,
      pracRifle: this._pracRifle,
      optic: this.S.optic,
      coachHasTape: Boolean(this.$('#dr-dCoach .tapeCv')),
    };
  }
}
