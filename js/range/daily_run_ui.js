// Speed-Tac 3D Showcase — Holdtrace Daily Run Controller
// Reuses the Outdoor Range camera, corridor & audio; every hit, zone, score,
// sway, breath, zero, press and berm impact is decided by js/engine/.

import * as THREE from '../../vendor/three.module.js';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import * as E from '../engine/index.js';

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

    // Practice preferences
    let phr = Number(store.get('ht_prac_hr', 95)) || 95;
    if (![70, 95, 115].includes(phr)) phr = 95;
    this._pracHr = phr;
    this._pracOptic = store.get('ht_prac_optic', 'red_dot') === 'chevron_bdc' ? 'chevron_bdc' : 'red_dot';

    // Controls state
    this._tp = null;
    this._K = { y: 0, x: 0, ty: 0, tx: 0, squash: 0 };
    this._leftPtr = null;
    this._bLast = null;
    this._aimPtr = null;
    this._aimLast = null;
    this._aimT = 0;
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
      ['clink', '../../assets/audio/foley/brass_eject_clink.mp3'],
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

  _buzz(ms) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms);
      else this._root?.querySelector('#dr-hxl')?.click();
    } catch (_) {}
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
      #dr-hint {
        position: absolute;
        left: 12px;
        top: 58px;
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
        top: 66px;
        text-align: center;
        font-size: 32px;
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
        padding: 0 12px 0 44px;
        text-align: left;
        pointer-events: auto;
        touch-action: none;
        -webkit-touch-callout: none;
      }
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
        width: 116px;
        border-radius: 14px;
        border: 1px solid #343a2c;
        background: rgba(28, 32, 24, 0.90);
        position: relative;
        touch-action: none;
        pointer-events: auto;
        -webkit-touch-callout: none;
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
        letter-spacing: 0.12em;
        color: #9aa089;
      }
      #dr-rail {
        position: absolute;
        left: 50%;
        top: 30px;
        width: 6px;
        margin-left: -3px;
        border-radius: 3px;
        background: #343a2c;
      }
      #dr-wall {
        position: absolute;
        left: 50%;
        width: 34px;
        height: 3px;
        margin-left: -17px;
        background: #f0a93b;
        display: none;
      }
      #dr-knob {
        will-change: transform;
        position: absolute;
        left: 50%;
        top: 30px;
        width: 76px;
        height: 52px;
        margin: -10px 0 0 -38px;
        border-radius: 12px;
        background: linear-gradient(#d8dde3, #8e969e);
        box-shadow: 0 3px 0 #50575e;
        display: grid;
        place-items: center;
        color: #2a2f33;
        font-size: 12px;
        font-weight: 900;
        letter-spacing: 0.08em;
      }
      #dr-trig.live #dr-knob { background: linear-gradient(#f6c46f, #d98f1e); box-shadow: 0 2px 0 #7a4f0c; }
      #dr-trig.hold #dr-knob { background: linear-gradient(#a9e3b1, #5fae6b); box-shadow: 0 1px 0 #2f6a3a; }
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
        <div id="dr-hint">Left half: hold breath &amp; drag aim · Right: slide trigger</div>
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
            <span id="dr-bLabel">Breathing in</span>
            <small id="dr-bSub">hold to stop</small>
          </button>
          <div id="dr-trig" role="slider" aria-label="Trigger slide">
            <div id="dr-rail"></div>
            <div id="dr-wall"></div>
            <div id="dr-knob">PRESS</div>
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
          <ol class="dr-how">
            <li id="dr-rule-zero"><b>Zero.</b> ${(() => { const dz = E.DAILY.zero; const w = ['', 'one', 'two', 'three', 'four', 'five', 'six'][dz.groups] || String(dz.groups); return `${dz.seconds} seconds, ${w} ${dz.groups === 1 ? 'group' : 'groups'} of ${dz.rounds_per_group}`; })()} at the 25 m paper. After each group: adjust the sights or leave them.</li>
            <li><b>Run.</b> ${E.DAILY.targets} 3D pop-up targets, ${E.DAILY.rounds} rounds, 50 to 300 m. They rise, twitch on hits, and drop.</li>
            <li><b>Pairs pay 1.5x, triples 2x</b>, only if you drop every one of them. Faster hits score more.</li>
            <li><b>Center circle pays full, edge pays half.</b> Breathing moves the sight: press in the pause. Hold high at 250 and 300 m.</li>
            <li><b>Left half</b> holds your breath and drags aim. <b>Right thumb</b> slides the trigger. Do not tap it.</li>
          </ol>
          <label>Name on the board<input id="dr-nm" maxlength="16" autocomplete="off" autocapitalize="characters" placeholder="YOUR NAME"></label>
          <button class="dr-big" id="dr-goRec">Today's record run</button>
          <div class="dr-pracBox">
            <div class="dr-pracRow"><i>Practice difficulty (heart rate)</i>
              <div class="dr-chips" id="dr-pDiff">
                <button class="dr-chip" data-hr="70" aria-pressed="false">Easy · 70</button>
                <button class="dr-chip" data-hr="95" aria-pressed="true">Medium · 95</button>
                <button class="dr-chip" data-hr="115" aria-pressed="false">Hard · 115</button>
              </div>
            </div>
            <div class="dr-pracRow"><i>Practice optic</i>
              <div class="dr-chips" id="dr-pOptic">
                <button class="dr-chip" data-optic="red_dot" aria-pressed="true">Red dot</button>
                <button class="dr-chip" data-optic="chevron_bdc" aria-pressed="false">4x chevron</button>
              </div>
            </div>
            <button class="dr-big ghost" id="dr-goPrac">Practice run</button>
          </div>
          <div class="dr-board" id="dr-mBoard"></div>
          <p class="dr-fine">Everyone gets the same modeled rifle, red dot, ${E.dailyDifficulty(E.DAILY.record_difficulty).heartRate} BPM heart rate, sight error and ${E.DAILY.targets} targets on the record run. One record run a day on this phone, honor system. MODELED simulation and game, not official or Army-approved.</p>
          <div class="dr-row">
            <button class="dr-chip" id="dr-mSnd" aria-pressed="true" style="flex:1;color:#12140f;background:#7fd08a;border-color:#7fd08a;">Sound on</button>
            <button class="dr-chip" id="dr-mExit" style="flex:1;">Back to Doors</button>
          </div>
        </div>
      </div>

      <div class="dr-ov" id="dr-done" hidden>
        <div class="dr-card">
          <div id="dr-dCardWrap"><canvas id="dr-dCard" width="840" height="560" aria-label="Holdtrace Daily Run result card"></canvas></div>
          <button class="dr-big" id="dr-dShare">Save / Share Picture</button>
          <button class="dr-big ghost" id="dr-dChallengeBtn">Beat My Score Link</button>
          <div class="dr-row">
            <button class="dr-big ghost" id="dr-dPrac">Practice</button>
            <button class="dr-big ghost" id="dr-dMenu">Menu</button>
            <button class="dr-big ghost" id="dr-dDoors">Doors</button>
          </div>
          <div class="dr-board" id="dr-dBoard"></div>
          <p class="dr-fine">To claim a record score, screen record the run and show this card with the code at the end. MODELED simulation, not official training.</p>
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

    // Left half breath-hold + drag-aim; right view drag-aim (copied from tools/holdtrace/index.html)
    const isLeftPadZone = (e) => {
      if (this.G.mode !== 'zero' && this.G.mode !== 'run') return false;
      if (e.target.closest('#dr-trig, #dr-zbtns, #dr-top, button, input')) return false;
      if (e.target.closest('#dr-breath')) return true;
      const ar = root.getBoundingClientRect();
      return e.clientX <= ar.left + ar.width * 0.5;
    };

    const aimMove = (dx, dy, ts) => {
      const S = this.S;
      if (!this.isRun()) {
        S.aim.x -= (dx / this._ppm) * 0.45;
        S.aim.y -= (dy / this._ppm) * 0.45;
        return;
      }
      const dtm = Math.max(4, Math.min(60, ts - this._aimT));
      this._aimT = ts;
      const v = Math.hypot(dx, dy) / dtm;
      const flickMoa = Math.min(3.2, Math.pow(Math.max(0, v - 0.07), 1.2) * 6.9);
      const fine = S.optic === 'chevron_bdc' ? E.RETICLES.chevron_bdc.magnification * 0.6 : 1;
      const g = 0.6 / (this._ppm * fine) + flickMoa;
      const F = E.DAILY.field_half_width_moa + 30;
      S.aimVel = Math.max(S.aimVel || 0, (Math.hypot(dx, dy) * g) / (dtm / 1000));
      S.aim.x = Math.max(-F, Math.min(F, S.aim.x - dx * g));
      S.aim.y = Math.max(-30, Math.min(34, S.aim.y - dy * g));
    };

    view.addEventListener('pointerdown', (e) => {
      if (this.G.mode !== 'zero' && this.G.mode !== 'run') return;
      if (e.target.closest('#dr-top, #dr-zbtns')) return;
      if (isLeftPadZone(e) && this._leftPtr === null) {
        this._leftPtr = e.pointerId;
        this.S.breath.holding = true;
        this._bLast = [e.clientX, e.clientY];
        this._aimT = e.timeStamp;
        this.$('#dr-hint').style.display = 'none';
        try { (e.target.closest('#dr-breath') || view).setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }
      if (!e.target.closest('#dr-trig') && this._aimPtr === null) {
        this._aimPtr = e.pointerId;
        this._aimLast = [e.clientX, e.clientY];
        this._aimT = e.timeStamp;
        this.$('#dr-hint').style.display = 'none';
        try { view.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.active) return;
      if (e.pointerId === this._leftPtr && this._bLast) {
        aimMove(e.clientX - this._bLast[0], e.clientY - this._bLast[1], e.timeStamp);
        this._bLast = [e.clientX, e.clientY];
      } else if (e.pointerId === this._aimPtr && this._aimLast) {
        aimMove(e.clientX - this._aimLast[0], e.clientY - this._aimLast[1], e.timeStamp);
        this._aimLast = [e.clientX, e.clientY];
      }
    });

    const padEnd = (e) => {
      if (e.pointerId === this._leftPtr) {
        this._leftPtr = null;
        this._bLast = null;
        if (!this._shiftHeld) this.S.breath.holding = false;
      }
      if (e.pointerId === this._aimPtr) {
        this._aimPtr = null;
        this._aimLast = null;
      }
    };
    window.addEventListener('pointerup', padEnd);
    window.addEventListener('pointercancel', padEnd);

    // Trigger slide (copied from tools/holdtrace/index.html)
    trig.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (this.G.mode !== 'zero' && this.G.mode !== 'run') return;
      if (this.isRun() && this.G.rounds <= 0) {
        this._setCoach('Out of rounds.', '');
        return;
      }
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
        len: this._slideLen(e.clientY),
      };
      try { trig.setPointerCapture(e.pointerId); } catch (_) {}
      trig.classList.add('live');
    });

    trig.addEventListener('pointermove', (e) => {
      if (this._tp && e.pointerId === this._tp.id) {
        this._tp.x = e.clientX;
        this._tp.y = e.clientY;
        this._tp.moved = true;
      }
    });

    const tEnd = (e) => {
      if (!this._tp && !this.S.mustLift) return;
      if (this.S.brk && this.S.brk.released == null) this.S.brk.released = this.S.t;
      if (this._tp && Math.abs(this._tp.y - this._tp.y0) < 14 && !this.S.pending) {
        this.$('#dr-coach').className = 'mid';
        this._setCoach('Slide it down. Do not tap.', '');
      }
      if (this.S.ft && !this.S.ft.done) {
        this._finishFollowThrough((performance.now() - this.S.ft.t0) / 1000);
      }
      if (this._tp && (!e || e.pointerId === undefined || e.pointerId === this._tp.id)) {
        this._tp = null;
      }
      this.S.mustLift = false;
      trig.classList.remove('live', 'hold');
      this.$('#dr-knob').textContent = this.S.pending ? 'DECIDE' : 'PRESS';
      this._setKnob(0, 0);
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
      if ((e.code === 'Space' || e.key === ' ') && !e.repeat && (this.G.mode === 'zero' || this.G.mode === 'run')) {
        e.preventDefault();
        if (this.S.pending || (this.isRun() && this.G.rounds <= 0)) return;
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
    this._spaceSqueeze = null;
    this.S.breath.holding = false;
    this.S.mustLift = false;
    this._takeup(0);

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
  _shooterNow() { return { breathPattern: this.S.breathPattern, heartRate: this.S.hr }; }

  _syncPracControls() {
    [...this.$('#dr-pDiff').children].forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.hr) === this._pracHr)));
    [...this.$('#dr-pOptic').children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.optic === this._pracOptic)));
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
    if (!el) return;
    el.textContent = this.isZero()
      ? `ZERO  ${'●'.repeat(n)}${'○'.repeat(this.DZ.rounds_per_group - n)}  group ${Math.min(S.groupNo, this.DZ.groups)}/${this.DZ.groups}  ${Math.max(0, Math.ceil(this.DZ.seconds - (S.t - G.zeroT0)))}s`
      : `${G.rounds} rds   ${G.score} pts   ${Math.max(0, Math.ceil((G.course ? G.course.durationS : 0) - (S.t - G.t0)))}s`;
  }

  _newTrack() {
    this.S.track = E.triggerTrack(this._stats, this.S.rng);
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

  _drawKnob(dt) {
    const a = Math.min(1, dt * (this._tp || this._spaceSqueeze ? 26 : 14));
    this._K.y += (this._K.ty - this._K.y) * a;
    this._K.x += (this._K.tx - this._K.x) * a;
    const trig = this.$('#dr-trig');
    const travelPx = Math.max(56, (trig?.clientHeight || 186) - 72);
    const knob = this.$('#dr-knob');
    if (knob) {
      knob.style.transform = `translate(${this._K.x.toFixed(1)}px, ${(this._K.y * travelPx).toFixed(1)}px) scaleY(${(1 - this._K.squash * 0.12).toFixed(3)})`;
    }
  }

  _slideNeed() {
    const st = 0.06 + 0.08 * (this._stats.parts.trigger.pull_rel ?? 1);
    const b = 0.97;
    return (1 - Math.sqrt(Math.max(0, 1 - 4 * st * b))) / (2 * st) + (this.S.track.wallAt != null ? 0.14 : 0);
  }

  _slideLen(startY) {
    const want = this.S.track.lengthPx * 0.48;
    const room = (window.innerHeight - startY - 10) / this._slideNeed();
    return Math.max(46, Math.min(want, room));
  }

  _pressProgress(tp = this._tp) {
    const wall = this.S.track.wallAt;
    const stop = 0.14;
    const stiff = 0.06 + 0.08 * (this._stats.parts.trigger.pull_rel ?? 1);
    const len = tp.len;
    let raw = Math.max(0, (tp.y - tp.y0) / len);
    let squash = 0;
    if (wall != null) {
      const rw = (1 - Math.sqrt(Math.max(0, 1 - 4 * stiff * wall))) / (2 * stiff);
      if (raw >= rw && raw < rw + stop) {
        squash = (raw - rw) / stop;
        raw = rw;
        if (!tp.walled) {
          tp.walled = true;
          this._tick(900, 0.05);
          this._buzz(10);
        }
      } else if (raw >= rw + stop) {
        raw -= stop;
        if (!tp.through) {
          tp.through = true;
          this._tick(600, 0.04);
        }
      }
    }
    const y = raw - stiff * raw * raw;
    return {
      y: Math.min(1, Math.max(0, y)),
      x: -(tp.x - tp.x0) / len,
      xPx: Math.max(-24, Math.min(24, tp.x - tp.x0)),
      squash,
    };
  }

  _rebuild() {
    const S = this.S;
    this._stats = E.evaluateBuildStats({
      ...E.DEFAULT_BUILD,
      trigger: S.trigger,
      optic: S.optic === 'chevron_bdc' ? 'optic_prism4x' : 'optic_reddot',
    });
    this._lane = this.isZero()
      ? { id: 'zero', distanceYd: E.ZERO.distance_yd, plateRadiusIn: 1 }
      : { id: 'run', distanceYd: 164, plateRadiusIn: 1 };
    S.holes = [];
    S.shots = 0;
    S.hits = 0;
    S.aim = { x: 0, y: 0 };
    S.aimVel = 0;
    S.group = [];
    S.groupNo = 1;
    S.pending = null;
    S.zero = E.applyBoresight(
      E.unzeroedState(this._stats, S.optic === 'chevron_bdc' ? 'meter_100' : 'combat_50_200', 'daily' + this.G.key)
    );
    this._zeroDirty = true;
    this.$('#dr-zbtns').style.display = 'none';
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
    this.$('#dr-done').hidden = true;
    this.$('#dr-menu').hidden = false;
    this._banner('');
  }

  startGame(record, forceKey = null) {
    const G = this.G;
    const S = this.S;
    G.record = Boolean(record);
    G.key = forceKey || (record ? E.dailyKey() : 'practice-' + Math.random().toString(36).slice(2, 8));
    G.name = cleanName(this.$('#dr-nm').value) || 'SHOOTER';
    store.set('ht_name', G.name);

    // Record run is fixed: Hard, 115 BPM, red dot, course.position. Practice uses menu pickers.
    G.diff = record
      ? E.DAILY.record_difficulty
      : (Object.values(E.DAILY.difficulty).find((d) => d.heartRate === this._pracHr) || E.dailyDifficulty()).id;
    S.hr = E.dailyDifficulty(G.diff).heartRate;
    S.optic = record ? 'red_dot' : this._pracOptic;
    S.cycleS = E.breathCycleSeconds(E.RANGE.breath_cycle_s, this._shooterNow(), this._breathRng);
    if (record) store.set('ht_used_' + G.key, true);

    G.course = E.dailyCourse(G.key);
    G.mode = 'zero';
    S.lane = 'zero';
    S.position = 'prone_supported';
    S.brk = null;
    S.later = [];
    S.fx = [];
    S.heat = 0;
    S.breath = { holding: false, holdElapsed: 0, exhausted: 0, fatigueAccum: 0 };
    S.kick = { x: 0, y: 0, vx: 0, vy: 0 };
    this._rebuild();

    G.zeroT0 = S.t;
    G.score = 0;
    G.rounds = E.DAILY.rounds;
    this.zeroGroup.visible = true;
    this.targetsGroup.visible = false;
    this._redrawZeroPaperTexture();

    this.$('#dr-menu').hidden = true;
    this.$('#dr-done').hidden = true;
    this.$('#dr-coach').className = '';
    this.$('#dr-knob').textContent = 'PRESS';
    this.$('#dr-hint').style.display = '';
    this._setCoach('Zero. Fire 3 at the diamond.', 'Hold left half & drag aim. Slide trigger on right.');
  }

  startRun() {
    if (this.G.mode !== 'zero') return;
    const G = this.G;
    const S = this.S;
    S.pending = null;
    this.$('#dr-zbtns').style.display = 'none';
    this.$('#dr-knob').textContent = 'PRESS';
    this.$('#dr-trig').classList.remove('hold', 'live');

    G.mode = 'run';
    S.lane = 'run';
    S.position = G.course.position;
    this._lane = { id: 'run', distanceYd: 164, plateRadiusIn: 1 };
    S.holes = [];
    S.aim = { x: 0, y: 0 };
    S.aimVel = 0;
    S.group = [];
    G.t0 = S.t;
    G.rounds = E.DAILY.rounds;
    G.hits = [];
    G.zoneOf = new Map();
    G.scored = new Set();
    G.down = new Map();
    G.score = 0;
    G.lastEv = -1;
    G.lastShotT = S.t;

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
    this._newTrack();
    this.$('#dr-coach').className = '';
    this._setCoach('Targets coming up.', 'Left half: hold breath & drag aim. Right: slide trigger.');
  }

  // ---- Shot Resolution & Zeroing
  _sightOffset() {
    const sw = E.computeSwayAndBreathMoa(this.S.t, this._stats, {
      ...this.S.breath,
      breathPhase: this.S.phase,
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
    const ev = this.G.course.events.find((e) => rt >= e.upS && rt <= e.downS);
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
    this.G.rounds--;
    this.G.lastShotT = this.S.t;
    if (run.real && shot.hit) {
      run.zone = E.dailyZone(run.tgt, shot.impactXMoa, shot.impactYMoa, this.G.diff);
      this.G.zoneOf.set(run.tgt.id, run.zone);
      this.G.scored.add(run.tgt.id);
      this.G.hits.push({ targetId: run.tgt.id, tSec: run.rt, zone: run.zone });
      this.G.score = E.scoreDailyRun(this.G.course, this.G.hits).score;
    }
  }

  _fire(samples) {
    const S = this.S;
    const press = E.evaluatePress(samples, S.track);
    const at = this._sightOffset();
    const zeroShift = E.zeroShiftMoa(S.zero, this._stats);
    const run = this.isRun() ? this._runShot(at) : null;
    if (run) this._lane = { id: 'run', distanceYd: run.tgt.distanceYd, plateRadiusIn: 1 };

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
        });

    if (run) this._runScore(run, shot);
    S.heat = E.addShotHeat(S.heat);
    this._spawn3DBrass(this._stats.cycle.ejectionClock);

    const why = E.explainShot(shot, press);
    S.brk = { t: S.t, shot, press, why, released: null };
    const peak = 5 + this._stats.recoilIndex * 4;
    S.kick.vy += peak * 19;
    S.kick.vx += (S.rng() - 0.35) * peak * 7;
    S.flash = 1;
    S.mustLift = true;
    S.ft = { t0: performance.now(), done: false };

    const trig = this.$('#dr-trig');
    trig.classList.remove('live');
    trig.classList.add('hold');
    this.$('#dr-knob').textContent = 'HOLD';
    this._tp = null;
    this._setKnob(Math.min(1, S.track.breakAt + 0.1), 0);
    this._buzz(40);

    const tof = shot.tofSec;
    const distM = run ? run.tgt.distanceM : Math.round(this._lane.distanceYd / 1.0936);
    const ringAt = tof + distM / 343.0;
    this._bang(!this.isZero() && Boolean(run && run.real && shot.hit), ringAt, distM);

    if (this.isZero()) {
      S.zero = { ...S.zero, roundsFired: S.zero.roundsFired + 1 };
    }

    S.later.push({
      at: S.t + tof - 1e-4,
      fn: () => {
        if (run) {
          this._runLand(run, shot, why);
        } else if (this.isZero()) {
          S.group.push({ impactXMoa: shot.impactXMoa, impactYMoa: shot.impactYMoa });
          S.holes.push({ x: shot.impactXMoa, y: shot.impactYMoa, hit: true, g: S.groupNo });
          this._zeroDirty = true;
          if (S.group.length >= this.DZ.rounds_per_group) this._readGroup();
          this._redrawZeroPaperTexture();
        }
        this._tally();
      },
    });
    S.later.sort((a, b) => a.at - b.at);
    this._tally();
    this._newTrack();
  }

  _runLand(run, shot, why) {
    const x = run.tgt.xMoa + shot.impactXMoa;
    const y = run.tgt.yMoa + shot.impactYMoa;
    const hit = run.real && shot.hit;

    if (hit) {
      this._spawn3DDirt(x, y, run.tgt.distanceM, true);
    } else {
      const missHigh = run.real && shot.impactYMoa > run.tgt.halfHeightMoa;
      const missLow = !run.real || shot.impactYMoa < -run.tgt.halfHeightMoa;
      if (missHigh) {
        const bi = E.bermImpact({ xMoa: x, yMoa: y, muzzleVelFps: this._stats.muzzleVelFps });
        this.S.later.push({
          at: this.S.t + Math.max(0.06, bi.tofSec - shot.tofSec),
          fn: () => { this._spawn3DDirt(bi.xMoa, bi.yMoa, bi.distanceM, false); },
        });
        this.S.later.sort((a, b) => a.at - b.at);
      } else {
        const bi = E.bermImpact({ xMoa: x, yMoa: y, muzzleVelFps: this._stats.muzzleVelFps });
        const groundY = missLow && run.real ? Math.min(y, run.tgt.yMoa - run.tgt.halfHeightMoa + 0.3) : bi.yMoa;
        this._spawn3DDirt(x, groundY, missLow ? run.tgt.distanceM : bi.distanceM, false);
      }
    }

    if (this.G.mode !== 'run') return;
    const coach = this.$('#dr-coach');
    if (hit) {
      this.G.down.set(run.tgt.id, this.S.t);
      this._buzz(15);
      const all = run.ev.targets.every((t) => this.G.scored.has(t.id));
      coach.className = run.zone === 'edge' ? 'mid' : 'good';
      this._setCoach(
        run.zone === 'edge'
          ? `Edge, ${Math.abs(shot.impactYMoa) >= Math.abs(shot.impactXMoa) ? (shot.impactYMoa < 0 ? 'low' : 'high') : (shot.impactXMoa > 0 ? 'left' : 'right')}. ${run.tgt.distanceM} m. Half points.${shot.impactYMoa < 0 && run.tgt.distanceM >= 250 ? ' Hold higher out here.' : ''}`
          : `Center. ${run.tgt.distanceM} m.`,
        all && run.ev.size > 1 ? `${run.ev.size === 3 ? 'Triple' : 'Pair'} cleared, ${run.ev.multiplier}x.` : ''
      );
      if (all && run.ev.size > 1) this._banner(`${run.ev.size === 3 ? 'TRIPLE' : 'PAIR'} CLEARED`, 800);
    } else {
      coach.className = 'bad';
      this._setCoach(run.real ? `Miss. ${run.tgt.distanceM} m.` : 'No target up. Round wasted.', run.real ? why.line : '');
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
      adjust ? (c.touchSights ? 'Sights moved. Fire 3 more.' : 'Sights moved on a loose group. Watch this one.') : 'Sights left alone. 3 more.',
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

    const dateLabel = this.G.record
      ? this.G.key
      : `${E.dailyKey()} · PRACTICE (${this.S.hr} BPM · ${this.S.optic === 'chevron_bdc' ? '4X' : 'DOT'})`;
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
    g.fillText(r.byDistance.map((d) => `${d.distanceM}m ${d.hits}/${d.targets}`).join('   '), 40, 376);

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
    if (this.G.mode !== 'run') return;
    this.G.mode = 'done';
    this._banner('');
    this._leftPtr = null;
    this._aimPtr = null;
    this._tp = null;
    this.S.breath.holding = false;

    const r = E.scoreDailyRun(this.G.course, this.G.hits, E.DAILY.rounds - this.G.rounds);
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
    } else {
      this._drawRedDot(g, w, h, scx, scy, rx, ry, this._ppm);
    }

    // Only 1x Red Dot shows edge pointers if a target sits completely outside the screen; 4x NEVER shows pointer arrows!
    if (this.isRun() && this.S.optic !== 'chevron_bdc' && this.G.course) {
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

    // Breath & stamina
    const b = S.breath;
    const canHold = b.holding && b.exhausted <= 0.01;
    if (canHold) {
      b.holdElapsed += sdt;
      if (b.holdElapsed > E.RANGE.breath_hold_steady_s + 2.6) {
        b.exhausted = 2.2;
        b.holdElapsed = 0;
      }
    } else {
      b.holdElapsed = 0;
      if (b.exhausted > 0) b.exhausted = Math.max(0, b.exhausted - sdt);
    }
    const wasPhase = S.phase;
    S.phase = E.breathPhaseStep(S.phase, sdt * (b.exhausted > 0.01 ? 1.8 : 1), canHold, S.cycleS);
    if (S.phase < wasPhase) {
      S.cycleS = E.breathCycleSeconds(E.RANGE.breath_cycle_s, this._shooterNow(), this._breathRng);
    }

    S.nudge += ((this._tp ? Math.max(-1, Math.min(1, (this._tp.cx || 0) / E.PRESS.full_drift)) * (this._stats?.triggerDisturbanceMoa || 0.8) * 0.5 : 0) - S.nudge) * Math.min(1, sdt * 18);
    const bs = E.breathState(S.phase);

    const pb = E.pulseState(this._shooterNow(), S.t);
    S.pulseBeat = pb;
    if ((G.mode === 'zero' || G.mode === 'run') && pb.beatIndex !== S.beatIdx && pb.beat01 > 0.5) {
      S.beatIdx = pb.beatIndex;
      this._heartbeat(S.hr, canHold);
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

    // Record sight trace & fire scheduled events (TOF impacts, berm dirt)
    if (this._stats) {
      const pNoKick = this._sightOffset();
      S.buf.push({ t: S.t, x: pNoKick.x - S.kick.x, y: pNoKick.y - S.kick.y });
      while (S.buf.length && S.buf[0].t < S.t - E.TAPE.window_s) S.buf.shift();
    }
    while (S.later.length && S.later[0].at <= S.t) S.later.shift().fn();

    // Update breath UI
    const bBtn = this.$('#dr-breath');
    bBtn.classList.toggle('on', canHold);
    bBtn.classList.toggle('gasp', b.exhausted > 0.01);
    bBtn.classList.toggle('pause', bs.inPause && b.exhausted <= 0.01);
    this.$('#dr-lung').style.height = `${Math.round(bs.lungFill * 100)}%`;
    this.$('#dr-bLabel').textContent = b.exhausted > 0.01
      ? 'Out of air'
      : canHold
        ? (bs.inPause ? 'Holding at the pause' : 'Holding, lungs full')
        : bs.inPause
          ? 'Pause: press now'
          : bs.inhaling
            ? 'Breathing in'
            : 'Breathing out';
    this.$('#dr-bSub').textContent = canHold
      ? `${Math.max(0, E.RANGE.breath_hold_steady_s - b.holdElapsed).toFixed(1)} s steady`
      : this.isRun()
        ? 'hold and drag to aim'
        : 'hold to stop';

    // Trigger slide / Space squeeze progress
    if (this._spaceSqueeze && !this._spaceSqueeze.fired && S.track) {
      const elSec = (now - this._spaceSqueeze.t0) / 1000;
      const yProg = Math.min(1, elSec / Math.max(0.55, E.PRESS.good_press_s * 1.1));
      this._spaceSqueeze.samples.push({ t: elSec, y: yProg, x: 0 });
      this._setKnob(yProg, 0, 0);
      if (yProg >= S.track.breakAt) {
        this._spaceSqueeze.fired = true;
        this._fire(this._spaceSqueeze.samples);
      }
    } else if (this._tp && S.track) {
      const p = this._pressProgress(this._tp);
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
    this._drawKnob(sdt);
    if (S.ft && !S.ft.done && (now - S.ft.t0) / 1000 >= E.PRESS.follow_through_s) {
      this._finishFollowThrough(E.PRESS.follow_through_s);
      this.$('#dr-knob').textContent = 'RESET';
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
      this._tally();
      if (rt < E.DAILY.lead_in_s) this._banner(String(Math.ceil(E.DAILY.lead_in_s - rt)), 300);
      const ev = c.events.find((e) => rt >= e.upS && rt <= e.downS);
      if (ev && ev.index !== G.lastEv) {
        G.lastEv = ev.index;
        this._tick(1300, 0.04);
        this._banner(ev.size === 3 ? 'TRIPLE 2x' : ev.size === 2 ? 'PAIR 1.5x' : '', 900);
      }
      this._updatePopUpTargets3D(rt);
      if (rt > c.durationS + 1 || (G.rounds <= 0 && S.t - G.lastShotT > 1.3)) {
        this.finish();
      }
    }

    // Animate 3D dust puffs & brass
    this._update3DFx(sdt);

    if (typeof this.world?.setDailyWindMph === 'function') {
      const wMph = (E.dailyWindAt && G.course?.wind)
        ? E.dailyWindAt(G.course.wind, G.mode === 'run' ? (S.t - G.t0) : S.t)
        : 3.5;
      this.world.setDailyWindMph(wMph);
    }

    // Update 3D camera
    this._resizeCanvas();
    const { sightY, eyeZ } = this._eyeOrigin();
    this.camera.position.set(0, sightY, eyeZ);
    this.camera.up.set(0, 1, 0);

    const w = this._root.clientWidth || window.innerWidth;
    const h = this._root.clientHeight || window.innerHeight;
    const scx = w / 2;
    const follow = this.isRun()
      ? Math.max(0, 1 - (scx / this._ppm) / (E.DAILY.field_half_width_moa + 30))
      : 0;
    const camYawMoa = this.isRun() ? S.aim.x * follow : 0;
    this._camYawRad = camYawMoa * MOA_TO_RAD;
    this._camPitchRad = 0;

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

    // 2. If 4x chevron both-eyes-open during Run, render 4x zoomed view into _scopeRT and composite inside tube circle
    if (this.isRun() && this.S.optic === 'chevron_bdc' && this._stats) {
      const { sightY, eyeZ } = this._eyeOrigin();
      const s = this._sightOffset();
      const aimX = s.x + this.S.nudge;
      const aimY = s.y;
      const HR = Math.min(w, h) * 0.27;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const wantSz = Math.max(128, Math.round(HR * 2 * dpr));
      if (this._scopeRT.width !== wantSz || this._scopeRT.height !== wantSz) {
        this._scopeRT.setSize(wantSz, wantSz);
      }

      // Vertical FOV of the square 4x tube matches 2*HR pixels at 4*ppm!
      const halfHeightMoa = HR / (this._ppm * E.RETICLES.chevron_bdc.magnification);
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
    return {
      ppm: this._ppm,
      needPx: Math.ceil(this._slideNeed() * this.S.track.lengthPx * 0.48),
      inPause: E.breathState(this.S.phase).inPause,
      aim: { ...this.S.aim },
      rx,
      ry,
      fov: this._camFov,
      shotsInRun: this.S.shots,
    };
  }
}
