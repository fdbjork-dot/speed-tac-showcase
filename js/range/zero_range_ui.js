// Zero Range UI (Table IV style: boresight, 25 m / 100 m group and zero, tactile 0.5 MOA turrets, confirm at 300 m).
// Owns the 25 m / 100 m paper target, live tactile scope turret pod, setup card, and "walk downrange" group card.
// All zero math lives in js/engine/zero.js. This file draws and wires buttons only.
import * as THREE from '../../vendor/three.module.js';
import {
  ZERO,
  ZERO_SCHEMES,
  perfectZero,
  unzeroedState,
  applyBoresight,
  applyClicks,
  zeroShiftMoa,
  zeroErrorMoa,
  analyzeZeroGroup,
  coachGroup,
  scoreZero,
  moaToInches,
  moaToInchesAtZero,
} from '../engine/index.js';

const MOA_TO_RAD = (Math.PI / 180) / 60;
const STORE_KEY = 'speedtac.zero.v1';
const Z_DIST_25M = 21.0;  // scene units from eye to 25 m paper; size is set by true angle
const Z_DIST_100M = 54.0; // scene units from eye to 100 m paper; size is set by true angle

const SHARPIE_COLORS = [
  { name: 'Red',    hex: '#dc2626', fill: 'rgba(220,38,38,0.12)' },
  { name: 'Blue',   hex: '#2563eb', fill: 'rgba(37,99,235,0.12)' },
  { name: 'Green',  hex: '#16a34a', fill: 'rgba(22,163,74,0.12)' },
  { name: 'Purple', hex: '#9333ea', fill: 'rgba(147,51,234,0.12)' },
  { name: 'Orange', hex: '#ea580c', fill: 'rgba(234,88,12,0.12)' },
];

function drawZeroSilhouette(g, cx, cy, ppm, distMode = '25m') {
  g.save();
  if (distMode === '100m') {
    // Crisp 100m High-Visibility Precision MOA Diamond Bullseye (2 MOA orange diamond + 1 MOA white X-ring)
    const rOuter = ppm * 2.0;
    const rInner = ppm * 0.85;
    g.fillStyle = '#1e293b';
    g.beginPath();
    g.moveTo(cx, cy - rOuter * 1.35);
    g.lineTo(cx + rOuter * 1.35, cy);
    g.lineTo(cx, cy + rOuter * 1.35);
    g.lineTo(cx - rOuter * 1.35, cy);
    g.closePath();
    g.fill();

    g.fillStyle = '#ea580c';
    g.beginPath();
    g.moveTo(cx, cy - rInner * 1.25);
    g.lineTo(cx + rInner * 1.25, cy);
    g.lineTo(cx, cy + rInner * 1.25);
    g.lineTo(cx - rInner * 1.25, cy);
    g.closePath();
    g.fill();

    g.strokeStyle = '#f8fafc';
    g.lineWidth = Math.max(1.4, ppm * 0.12);
    g.beginPath();
    g.moveTo(cx - ppm * 1.8, cy); g.lineTo(cx + ppm * 1.8, cy);
    g.moveTo(cx, cy - ppm * 1.8); g.lineTo(cx, cy + ppm * 1.8);
    g.stroke();
    g.restore();
    return;
  }

  // Scaled M4/M16A2-style 25m -> 300m head-and-shoulders aiming silhouette (~6.2 MOA W x 10.2 MOA H)
  const sw = ppm * 3.1;
  const sh = ppm * 5.2;
  g.fillStyle = '#252c23';
  g.beginPath();
  g.moveTo(cx - sw, cy + sh * 0.88);
  g.lineTo(cx + sw, cy + sh * 0.88);
  g.lineTo(cx + sw * 0.94, cy + sh * 0.14);
  g.quadraticCurveTo(cx + sw * 0.72, cy - sh * 0.18, cx + sw * 0.44, cy - sh * 0.24);
  g.lineTo(cx + sw * 0.40, cy - sh * 0.70);
  g.quadraticCurveTo(cx + sw * 0.24, cy - sh * 0.96, cx, cy - sh * 0.96);
  g.quadraticCurveTo(cx - sw * 0.24, cy - sh * 0.96, cx - sw * 0.40, cy - sh * 0.70);
  g.lineTo(cx - sw * 0.44, cy - sh * 0.24);
  g.quadraticCurveTo(cx - sw * 0.72, cy - sh * 0.18, cx - sw * 0.94, cy + sh * 0.14);
  g.closePath();
  g.fill();

  // Crisp white center-of-mass crosshairs inside silhouette
  g.strokeStyle = 'rgba(244, 241, 232, 0.92)';
  g.lineWidth = Math.max(1.4, ppm * 0.14);
  const cr = ppm * 1.15;
  g.beginPath();
  g.moveTo(cx - cr, cy); g.lineTo(cx + cr, cy);
  g.moveTo(cx, cy - cr); g.lineTo(cx, cy + cr);
  g.stroke();
  g.restore();
}

function findExtremeSpreadPair(pts) {
  if (!pts || pts.length < 2) return null;
  let bestD = -1;
  let pair = null;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d > bestD) {
        bestD = d;
        pair = { a: pts[i], b: pts[j], moa: d };
      }
    }
  }
  return pair;
}

export class ZeroRangeUI {
  constructor(lr) {
    this.lr = lr;
    this.active = false;
    this.zeroDistanceMode = '25m';    // '25m' | '100m'
    this.turretPodVisible = false;    // toggled on in Free Shoot or auto-shown in Precision Zero
    this.manualTurretUnlock = false;
    this.zeros = this._load();        // optic id -> zero state the player built
    this.pending = { x: 0, y: 0 };    // clicks dialed on the card, not yet applied
    this._attempt = 0;
    this._totalTurretClicksSession = 0;
    this._groupHistory = [];          // colored Sharpie group walk history for current zero session
    this._paperCanvas = null;
    this._paperTex = null;
    this._buildPaperTarget();
    this._mountModal();
    this._mountLiveTurretPod();
  }

  _playGerberTurretClick(dir = 'up', clickMoa = 0.5) {
    if (this.lr?.audio?.playTurretClick) {
      this.lr.audio.playTurretClick(dir, clickMoa);
      return;
    }
    try {
      navigator.vibrate?.(6);
      const ctx = this.lr?.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const gain = ctx.createGain();
      o1.type = 'triangle';
      o2.type = 'square';
      o1.frequency.setValueAtTime(3120, now);
      o1.frequency.exponentialRampToValueAtTime(2180, now + 0.018);
      o2.frequency.setValueAtTime(4850, now);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
      o1.connect(gain); o2.connect(gain); gain.connect(ctx.destination);
      o1.start(now); o2.start(now);
      o1.stop(now + 0.024); o2.stop(now + 0.024);
    } catch (_) {}
  }

  _playTowerPaChime(mode = 'cold') {
    try {
      const ctx = this.lr?.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const notes = mode === 'cold' ? [740, 554] : [554, 740];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + idx * 0.14);
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1150, now);
        bp.Q.value = 2.4;
        g.gain.setValueAtTime(0.09, now + idx * 0.14);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.16);
        osc.connect(bp); bp.connect(g); g.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.17);
      });
    } catch (_) {}
  }

  // ---- state -------------------------------------------------------------
  _load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (_) { return {}; }
  }
  _save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.zeros)); } catch (_) { /* storage is optional */ }
  }
  zeroFor(stats) {
    return this.zeros[stats.parts.optic.id] || perfectZero(stats);
  }
  _set(stats, zero) {
    this.zeros[stats.parts.optic.id] = zero;
    this._save();
  }
  shiftFor(stats) {
    return zeroShiftMoa(this.zeroFor(stats), stats);
  }
  // Vertical shift of the zero SCHEME alone, so the reticle hold marks match the zero in use.
  idealShiftY(stats) {
    const z = this.zeroFor(stats);
    return zeroShiftMoa({ ...z, errorXMoa: 0, errorYMoa: 0, clicksX: 0, clicksY: 0 }, stats).y;
  }
  statusText(stats) {
    const z = this.zeroFor(stats);
    const name = ZERO_SCHEMES[z.scheme].shortName;
    if (z.factory) return `Factory ${name}`;
    return z.confirmed ? `Your ${name} · ${scoreZero(z)}/100` : `NOT ZEROED (${name})`;
  }

  _currentZeroDistYd() {
    return this.zeroDistanceMode === '100m' ? 100 : ZERO.distance_yd;
  }

  _moaToInCurrent(moa) {
    return this.zeroDistanceMode === '100m' ? moaToInches(moa, 100) : moaToInchesAtZero(moa);
  }

  // ---- 3D paper target ----------------------------------------------------
  _redraw3DPaperTexture(shots = []) {
    if (!this._paperCanvas) {
      this._paperCanvas = document.createElement('canvas');
      this._paperCanvas.width = 512;
      this._paperCanvas.height = 660;
    }
    const c = this._paperCanvas;
    const g = c.getContext('2d');
    g.fillStyle = '#f4f1e8';
    g.fillRect(0, 0, c.width, c.height);
    const ppm = c.width / (ZERO.paper_half_width_moa * 2);
    for (let i = -22; i <= 22; i++) {
      const x = c.width / 2 + i * ppm;
      const y = c.height / 2 + i * ppm;
      g.strokeStyle = i % 5 === 0 ? 'rgba(30,30,30,0.44)' : 'rgba(40,40,40,0.20)';
      g.lineWidth = i % 5 === 0 ? 1.7 : 1.0;
      if (x >= 0 && x <= c.width) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); }
      if (y >= 0 && y <= c.height) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); }
    }
    drawZeroSilhouette(g, c.width / 2, c.height / 2, ppm, this.zeroDistanceMode);

    // Header banner printed on top margin of 3D M4 zero target
    g.fillStyle = '#1e293b';
    g.font = '800 13px ui-monospace, Menlo, monospace';
    g.textAlign = 'center';
    g.fillText(
      this.zeroDistanceMode === '100m' ? '100M PRECISION MOA TARGET (1 SQ = 1.05")' : '25M M4 ZERO TARGET (1 SQ = 1 MOA)',
      c.width / 2,
      20
    );

    // Stamp live bullet holes + Extreme Spread caliper right onto the 3D sheet!
    if (shots && shots.length > 0) {
      // Note: paper mesh has rotation.y = Math.PI, so canvas +X maps to world +X (shooter's left)
      const X = (moa) => c.width / 2 + moa * ppm;
      const Y = (moa) => c.height / 2 - moa * ppm;
      const pts = shots.map((s) => ({ x: s.impactXMoa ?? s.x ?? 0, y: s.impactYMoa ?? s.y ?? 0 }));
      const es = findExtremeSpreadPair(pts);
      if (es) {
        g.save();
        g.strokeStyle = '#dc2626';
        g.lineWidth = 2.2;
        g.setLineDash([5, 3]);
        g.beginPath();
        g.moveTo(X(es.a.x), Y(es.a.y));
        g.lineTo(X(es.b.x), Y(es.b.y));
        g.stroke();
        g.setLineDash([]);
        g.restore();
      }
      for (const p of pts) {
        g.fillStyle = '#09090b';
        g.beginPath();
        g.arc(X(p.x), Y(p.y), Math.max(4.0, 0.44 * ppm), 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#fde047';
        g.lineWidth = 1.4;
        g.stroke();
      }
    }

    if (!this._paperTex) {
      this._paperTex = new THREE.CanvasTexture(c);
      this._paperTex.colorSpace = THREE.SRGBColorSpace;
    } else {
      this._paperTex.needsUpdate = true;
    }
    return this._paperTex;
  }

  _buildPaperTarget() {
    const lr = this.lr;
    const ar = lr.world?.arCycle3D;
    const eyeZ = (ar?.boltFaceZ ?? 7.65) - 3.36;
    const sightY = (ar?.boreY ?? 2.40) + 0.96;
    this._eyeZ = eyeZ;
    this._baseEyeZ = eyeZ;
    this._curEyeZ = eyeZ;
    this._sightY = sightY;
    this._curSightY = sightY;

    const grp = new THREE.Group();
    grp.name = 'ZeroRange_25m_Target';
    grp.visible = false;

    const halfW = Z_DIST_25M * Math.tan(ZERO.paper_half_width_moa * MOA_TO_RAD);
    const halfH = Z_DIST_25M * Math.tan(ZERO.paper_half_height_moa * MOA_TO_RAD);

    const backer = new THREE.Mesh(
      new THREE.PlaneGeometry(halfW * 3.2, halfH * 3.0),
      new THREE.MeshBasicMaterial({ color: 0x8a6a45, side: THREE.DoubleSide })
    );
    backer.position.set(0, 0, 0.04);

    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(halfW * 2, halfH * 2),
      new THREE.MeshBasicMaterial({
        map: this._redraw3DPaperTexture([]),
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    paper.position.set(0, 0, 0);
    paper.rotation.y = Math.PI; // face the shooter

    const post = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 0.25, sightY, halfW * 0.25),
      new THREE.MeshBasicMaterial({ color: 0x5b4630 })
    );
    post.position.set(0, -sightY * 0.5 - halfH, 0.08);

    const standInner = new THREE.Group();
    standInner.position.set(0, sightY, eyeZ + Z_DIST_25M);
    standInner.add(backer, paper, post);
    grp.add(standInner);

    lr.corridorGroup?.add(grp);
    this.group = grp;
    this._standInner = standInner;
    this._baseHalfW25 = halfW;

    this.node = {
      def: { id: 'zero25m', distanceYd: ZERO.distance_yd, plateRadiusIn: 4.0, zDistFromEye: Z_DIST_25M, label: '25 M ZERO' },
      yawRad: 0,
      worldRadius: halfW * 0.12,
      worldPos: new THREE.Vector3(0, sightY, eyeZ + Z_DIST_25M),
      swingAngle: 0,
      swingVel: 0,
      platePivot: new THREE.Group(),
    };
  }

  setZeroDistanceMode(mode = '25m') {
    const next = mode === '100m' ? '100m' : '25m';
    this.zeroDistanceMode = next;
    const zDist = next === '100m' ? Z_DIST_100M : Z_DIST_25M;
    const scaleRatio = zDist / Z_DIST_25M;
    const baseZ = this._baseEyeZ ?? this._eyeZ;
    const curEyeZ = this._curEyeZ ?? this._eyeZ;
    const curSightY = this._curSightY ?? this._sightY;
    const targetWorldZ = Math.max(curEyeZ + 10.0, baseZ + (next === '100m' ? Z_DIST_100M : 34.2));
    const dz = Math.max(8.0, targetWorldZ - curEyeZ);
    const dynScale = dz / Z_DIST_25M;
    if (this._standInner) {
      this._standInner.position.set(0, curSightY, targetWorldZ);
      this._standInner.scale.setScalar(dynScale);
    }
    this.node.def = {
      id: next === '100m' ? 'zero100m' : 'zero25m',
      distanceYd: next === '100m' ? 100 : ZERO.distance_yd,
      plateRadiusIn: next === '100m' ? 8.0 : 4.0,
      zDistFromEye: dz,
      label: next === '100m' ? '100 M ZERO' : '25 M ZERO',
    };
    this.node.currentZDist = dz;
    this.node.worldRadius = this._baseHalfW25 * 0.12 * dynScale;
    this.node.worldPos.set(0, curSightY, targetWorldZ);
    this._redraw3DPaperTexture(this.lr?.shots || []);
    if (this.active) {
      this.lr?.startNewString?.();
      this.lr?._showShotBanner?.(
        next === '100m'
          ? '<b>100m Precision Paper</b> · 1 sq = 1.05" (1 MOA) · Dial 0.5 MOA turrets to center group'
          : '<b>25m M4 Zero Sheet</b> · Prone supported · Breathe out, pause, slide trigger smoothly',
        true,
        'mid'
      );
    }
    this.syncLiveTurretPod();
  }

  stampLivePaper(shots) {
    if (!this.active) return;
    this._redraw3DPaperTexture(shots);
    this.syncLiveTurretPod();
  }

  syncPostureSightline(curEyeZ, curSightY) {
    this._curEyeZ = curEyeZ;
    this._curSightY = curSightY;
    if (!this.active || !this._standInner) return;
    const baseZ = this._baseEyeZ ?? this._eyeZ;
    const targetWorldZ = Math.max(curEyeZ + 10.0, baseZ + (this.zeroDistanceMode === '100m' ? Z_DIST_100M : 34.2));
    const dz = Math.max(8.0, targetWorldZ - curEyeZ);
    const dynScale = dz / Z_DIST_25M;
    this._standInner.position.set(0, curSightY, targetWorldZ);
    this._standInner.scale.setScalar(dynScale);
    if (this.node?.def) this.node.def.zDistFromEye = dz;
    this.node.currentZDist = dz;
    this.node.worldRadius = this._baseHalfW25 * 0.12 * dynScale;
    this.node.worldPos.set(0, curSightY, targetWorldZ);
  }

  fireBenchRestGroup(count = ZERO.rounds_per_group) {
    const lr = this.lr;
    if (!lr || !this.active) return false;
    lr.userYawRad = 0;
    lr.userPitchRad = 0;
    for (let i = 0; i < count; i++) {
      lr.recoilPitchRad = 0;
      lr.recoilYawRad = 0;
      lr.recoilBackZ = 0;
      lr.breathPhase = 0.72;
      lr.rangeElapsed += 0.85;
      lr.fireShot({
        label: 'MODELED',
        broke: true,
        breakT: 0.92,
        durationS: 0.92,
        quality: 94,
        magMult: 0.45,
        biasX: 0,
        biasY: 0,
        evenness: 0.96,
        driftX: 0,
        call: 'clean',
        line: 'Clean bench-rest press.',
      });
    }
    this.showGroupCard();
    return true;
  }

  // ---- Tactile Live Scope Turret Dial Pod (#zr-live-turret-pod) -----------
  _mountLiveTurretPod() {
    const hud = this.lr?.hudEl;
    if (!hud) return;
    const pod = document.createElement('div');
    pod.id = 'zr-live-turret-pod';
    pod.className = 'zr-live-pod hidden';
    pod.setAttribute('aria-label', 'Tactile scope turret dial');
    pod.innerHTML = `
      <div class="zr-pod-hdr">
        <span id="zr-pod-title">SCOPE TURRETS · 0.5 MOA/CLK</span>
        <div class="zr-pod-dist-pills" id="zr-pod-dist-bar">
          <button type="button" class="zr-mini-pill active" data-zr-dist="25m">25m</button>
          <button type="button" class="zr-mini-pill" data-zr-dist="100m">100m</button>
          <button type="button" class="zr-mini-pill gold" data-zr-dist="300m">300m</button>
        </div>
      </div>
      <div class="zr-pod-body">
        <canvas id="zr-turret-drum-canvas" width="68" height="68" aria-hidden="true"></canvas>
        <div class="zr-pod-dpad">
          <button type="button" class="zr-tbtn" data-lr-turret="up" title="Dial Elevation UP (+0.5 MOA)">▲ UP</button>
          <div class="zr-pod-midrow">
            <button type="button" class="zr-tbtn" data-lr-turret="left" title="Dial Windage LEFT (+0.5 MOA)">◀ L</button>
            <button type="button" class="zr-tbtn" data-lr-turret="right" title="Dial Windage RIGHT (-0.5 MOA)">R ▶</button>
          </div>
          <button type="button" class="zr-tbtn" data-lr-turret="down" title="Dial Elevation DOWN (-0.5 MOA)">▼ DN</button>
        </div>
      </div>
      <div class="zr-pod-readout" id="zr-pod-readout">ELEV 0.0' (0) · WIND 0.0' (0)</div>
      <div class="zr-pod-es" id="zr-pod-es">GROUP ES: --" (-- MOA)</div>
      <button type="button" class="zr-btn primary" id="zr-pod-quick-group" style="width:100%;margin-top:6px;min-height:44px;font-size:11px;display:none;">⚡ Fire 5-Rd Bench Group</button>
    `;
    for (const ev of ['pointerdown', 'pointerup', 'click']) {
      pod.addEventListener(ev, (e) => e.stopPropagation());
    }
    hud.appendChild(pod);
    this.livePodEl = pod;

    pod.querySelector('#zr-pod-quick-group')?.addEventListener('click', () => {
      this.fireBenchRestGroup(ZERO.rounds_per_group);
    });

    pod.querySelectorAll('[data-lr-turret]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.clickLiveTurret(btn.dataset.lrTurret, 1);
      });
    });
    pod.querySelectorAll('[data-zr-dist]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = btn.dataset.zrDist;
        if (d === '300m') {
          this.leave();
          this.lr?.setRangeMode?.('free_chrono');
          this.lr?.selectTargetLane?.(2, true);
          this.lr?.startNewString?.();
          this.lr?._showShotBanner?.('<b>300m Zero Confirm</b> · Ring the 300m IPSC silhouette with your dialed zero!', true, 'good');
          return;
        }
        if (!this.active) {
          this.openDirect(d);
        } else {
          this.setZeroDistanceMode(d);
        }
      });
    });
  }

  clickLiveTurret(dir = 'up', steps = 1) {
    const lr = this.lr;
    if (!lr) return null;
    const { stats } = lr.getBuildAndStats();
    let z = this.zeroFor(stats);
    const n = Math.max(1, Math.round(Number(steps) || 1));
    let dx = 0;
    let dy = 0;
    if (dir === 'up') dy = n;
    else if (dir === 'down') dy = -n;
    else if (dir === 'left') dx = n;
    else if (dir === 'right') dx = -n;
    if (dx === 0 && dy === 0) return z;

    z = { ...applyClicks(z, dx, dy), factory: false };
    this._set(stats, z);
    this._totalTurretClicksSession += Math.abs(dx) + Math.abs(dy);
    this._playGerberTurretClick(dir, z.clickMoa);
    lr._reticleKey = '';
    lr._syncHudLabels?.();
    this.syncLiveTurretPod();

    const stepMoa = (n * z.clickMoa).toFixed(2).replace(/\.00$/, '.0');
    const dirLabel = dir.toUpperCase();
    const totElev = (z.clicksY * z.clickMoa).toFixed(1);
    const totWind = (z.clicksX * z.clickMoa).toFixed(1);
    lr._showShotBanner?.(
      `<b>TURRET CLICK: ${dirLabel} ${n}</b> (${stepMoa} MOA) · Dialed: ELEV ${z.clicksY >= 0 ? '+' : ''}${totElev}' / WIND ${z.clicksX >= 0 ? 'L' : 'R'}${Math.abs(Number(totWind)).toFixed(1)}'`,
      true,
      'good'
    );
    return z;
  }

  _drawKnurledDrum(cv, clicksX, clicksY, clickMoa) {
    if (!cv) return;
    const g = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.43;
    g.clearRect(0, 0, w, h);

    // Anodized turret cap ring
    const grad = g.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
    grad.addColorStop(0, '#334155');
    grad.addColorStop(0.7, '#141b26');
    grad.addColorStop(1, '#090d14');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(244, 196, 90, 0.65)';
    g.lineWidth = 1.6;
    g.stroke();

    // Rotating knurled MOA hash ticks driven by clicksY + clicksX
    const rotRad = ((clicksY + clicksX) * 12 * Math.PI) / 180;
    g.save();
    g.translate(cx, cy);
    g.rotate(rotRad);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const major = i % 4 === 0;
      g.strokeStyle = major ? '#f4c45a' : 'rgba(203, 213, 225, 0.42)';
      g.lineWidth = major ? 1.8 : 1.0;
      g.beginPath();
      g.moveTo(Math.cos(a) * (r - (major ? 8 : 5)), Math.sin(a) * (r - (major ? 8 : 5)));
      g.lineTo(Math.cos(a) * (r - 1.5), Math.sin(a) * (r - 1.5));
      g.stroke();
    }
    g.restore();

    // Fixed index witness triangle at 12 o'clock
    g.fillStyle = '#38d6f5';
    g.beginPath();
    g.moveTo(cx, cy - r - 1);
    g.lineTo(cx - 4, cy - r - 6);
    g.lineTo(cx + 4, cy - r - 6);
    g.closePath();
    g.fill();

    // Center MOA readout
    g.fillStyle = '#fef08a';
    g.font = '900 10px ui-monospace, Menlo, monospace';
    g.textAlign = 'center';
    const elevMoa = clicksY * clickMoa;
    g.fillText(`${elevMoa >= 0 ? '+' : ''}${elevMoa.toFixed(1)}'`, cx, cy + 1);
    g.fillStyle = '#94a3b8';
    g.font = '700 7.5px ui-monospace, Menlo, monospace';
    g.fillText(`${clickMoa} MOA`, cx, cy + 11);
  }

  syncLiveTurretPod() {
    if (!this.livePodEl || !this.lr) return;
    const show = Boolean(this.lr.active && (this.active || this.turretPodVisible));
    this.livePodEl.classList.toggle('hidden', !show);
    if (!show) return;

    const { stats } = this.lr.getBuildAndStats();
    const z = this.zeroFor(stats);
    const titleEl = this.livePodEl.querySelector('#zr-pod-title');
    if (titleEl) titleEl.textContent = `TURRETS · ${z.clickMoa} MOA/CLK`;

    const distBar = this.livePodEl.querySelector('#zr-pod-dist-bar');
    if (distBar) {
      distBar.style.display = this.active ? 'inline-flex' : 'none';
      distBar.querySelectorAll('[data-zr-dist]').forEach((b) => {
        b.classList.toggle('active', b.dataset.zrDist === this.zeroDistanceMode);
      });
    }
    const quickGrpBtn = this.livePodEl.querySelector('#zr-pod-quick-group');
    if (quickGrpBtn) {
      quickGrpBtn.style.display = this.active ? 'inline-flex' : 'none';
    }

    const elevMoa = z.clicksY * z.clickMoa;
    const windMoa = z.clicksX * z.clickMoa;
    const rdEl = this.livePodEl.querySelector('#zr-pod-readout');
    if (rdEl) {
      const eTxt = elevMoa === 0 ? 'ELEV 0.0\'' : `${elevMoa > 0 ? 'UP' : 'DN'} ${Math.abs(elevMoa).toFixed(1)}' (${Math.abs(z.clicksY)})`;
      const wTxt = windMoa === 0 ? 'WIND 0.0\'' : `${windMoa > 0 ? 'L' : 'R'} ${Math.abs(windMoa).toFixed(1)}' (${Math.abs(z.clicksX)})`;
      rdEl.textContent = `${eTxt} · ${wTxt}`;
    }

    const esEl = this.livePodEl.querySelector('#zr-pod-es');
    if (esEl) {
      const shots = this.lr.shots || [];
      if (shots.length >= 2) {
        const pts = shots.map((s) => ({ x: s.impactXMoa, y: s.impactYMoa }));
        const es = findExtremeSpreadPair(pts);
        const esMoa = es ? es.moa : 0;
        const esIn = this.active
          ? this._moaToInCurrent(esMoa)
          : moaToInches(esMoa, shots[shots.length - 1]?.distanceYd || 100);
        esEl.textContent = `GROUP ES: ${esIn.toFixed(2)}" (${esMoa.toFixed(2)} MOA · ${shots.length} rds)`;
        esEl.style.color = esMoa <= 3.5 ? '#86efac' : '#fde68a';
      } else {
        esEl.textContent = this.active
          ? `FIRE 5-RD GROUP @ ${this.zeroDistanceMode.toUpperCase()}`
          : 'DIAL ELEV / WIND HOLD ANYTIME';
        esEl.style.color = '#94a3b8';
      }
    }

    this._drawKnurledDrum(
      this.livePodEl.querySelector('#zr-turret-drum-canvas'),
      z.clicksX,
      z.clicksY,
      z.clickMoa
    );
  }

  getTelemetry(stats) {
    const z = this.zeroFor(stats);
    return {
      active: Boolean(this.active),
      distanceMode: this.zeroDistanceMode,
      clickMoa: z.clickMoa,
      clicksX: z.clicksX,
      clicksY: z.clicksY,
      elevMoa: Number((z.clicksY * z.clickMoa).toFixed(2)),
      windMoa: Number((z.clicksX * z.clickMoa).toFixed(2)),
      totalSessionTurretClicks: this._totalTurretClicksSession,
      confirmed: Boolean(z.confirmed),
      factory: Boolean(z.factory),
      zeroErrorMoa: Number(zeroErrorMoa(z).toFixed(2)),
      groupsFired: z.groupsFired,
      roundsFired: z.roundsFired,
    };
  }

  // ---- mode switching -----------------------------------------------------
  open() {
    const { stats } = this.lr.getBuildAndStats();
    const z = this.zeroFor(stats);
    if (z.factory || z.confirmed) this._showSetupCard(stats, z);
    else this._enterRange();
  }

  // Direct 1-tap entry used by the 5-mode Precision Zero tab: boresights if factory so player is on the line immediately!
  openDirect(distMode = '25m') {
    const { stats } = this.lr.getBuildAndStats();
    let z = this.zeroFor(stats);
    if (z.factory) {
      this._attempt += 1;
      this._groupHistory = [];
      z = applyBoresight(unzeroedState(stats, 'battlesight_300', `direct${this._attempt}-${Date.now() % 100000}`));
      this._set(stats, z);
    }
    this.zeroDistanceMode = distMode === '100m' ? '100m' : '25m';
    this._enterRange();
  }

  _enterRange() {
    const lr = this.lr;
    this.active = true;
    this.pending = { x: 0, y: 0 };
    this.setZeroDistanceMode(this.zeroDistanceMode);
    this.group.visible = true;
    for (const n of lr.targetNodes) n.group.visible = false;
    if (lr.duelingTreeGroup) lr.duelingTreeGroup.visible = false;
    if (lr.texasStarGroup) lr.texasStarGroup.visible = false;
    lr.userYawRad = 0; lr.userPitchRad = 0;
    lr.hudEl?.querySelectorAll('[data-lr-lane]').forEach((b) => b.classList.remove('active'));
    lr.hudEl?.querySelector('#lr-btn-zero')?.classList.add('active');
    this.modal.classList.add('hidden');
    lr._reticleKey = '';
    lr.barrelHeat = 0;
    this._redraw3DPaperTexture([]);
    lr.startNewString();
    this.syncLiveTurretPod();
    this._playTowerPaChime('hot');
    lr._showShotBanner?.(
      `<b>Precision Zero (${this.zeroDistanceMode})</b> · Breathe out, pause, squeeze trigger · Dial 0.5 MOA turrets`,
      true,
      'mid'
    );
  }

  leave() {
    if (!this.active) return;
    this.active = false;
    this.group.visible = false;
    for (const n of this.lr.targetNodes) n.group.visible = true;
    this.lr.hudEl?.querySelector('#lr-btn-zero')?.classList.remove('active');
    this.modal.classList.add('hidden');
    this.lr._reticleKey = '';
    this.syncLiveTurretPod();
  }

  // ---- cards --------------------------------------------------------------
  _mountModal() {
    const m = document.createElement('div');
    m.id = 'zero-range-modal';
    m.className = 'hidden';
    m.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(3,5,10,0.72);';
    const st = document.createElement('style');
    st.textContent = `
      #zero-range-modal.hidden { display: none !important; }
      .zr-card { width: min(880px, calc(100vw - 16px)); max-height: calc(100dvh - 16px); overflow-y: auto; -webkit-overflow-scrolling: touch; background: rgba(9,13,21,0.97);
        border: 1px solid rgba(217,164,65,0.5); border-radius: 14px; padding: 14px 16px; color: #e2e8f0; font-family: var(--sans, system-ui); box-sizing: border-box; }
      .zr-eyebrow { font-family: var(--mono, monospace); font-size: 10.5px; font-weight: 800; color: #f4c45a; letter-spacing: .04em; }
      .zr-row { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 8px; align-items: flex-start; }
      .zr-col { flex: 1 1 260px; min-width: 0; }
      .zr-btn { background: rgba(13,19,30,.92); color: #e2e8f0; border: 1px solid rgba(255,255,255,.20); border-radius: 9px; min-height: 44px; min-width: 44px; padding: 8px 13px; font-weight: 800; font-size: 12.5px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
      .zr-btn:hover { border-color: #f4c45a; }
      .zr-btn:disabled { opacity: 0.38; cursor: not-allowed; border-color: rgba(255,255,255,0.12); }
      .zr-btn.primary { background: linear-gradient(180deg,#f4c45a,#d9a441); color: #111; border-color: #f4c45a; }
      .zr-btn.sel { border-color: #38d6f5; color: #7dd3fc; }
      .zr-kv { font-family: var(--mono, monospace); font-size: 11.5px; line-height: 1.55; }
      .zr-kv b { color: #f4c45a; }
      .zr-dial { display: flex; align-items: center; gap: 8px; margin-top: 6px; font-family: var(--mono, monospace); font-size: 12px; }
      .zr-dial span.v { min-width: 126px; text-align: center; font-weight: 800; color: #7dd3fc; }
      .zr-note { font-size: 12px; color: #cbd5e1; margin-top: 6px; line-height: 1.45; }
      .zr-details { margin-top: 8px; border-top: 1px solid rgba(255,255,255,0.10); padding-top: 6px; }
      .zr-details summary { font-family: var(--mono, monospace); font-size: 11px; font-weight: 800; color: #94a3b8; cursor: pointer; min-height: 36px; display: flex; align-items: center; }
      #zr-target { width: 332px; max-width: 100%; height: auto; aspect-ratio: 1 / 1; border-radius: 8px; display: block; border: 1px solid rgba(255,255,255,0.18); }

      /* Live Tactile Scope Turret Pod on Firing Line */
      .zr-live-pod {
        position: absolute;
        right: 10px;
        top: 104px;
        width: 234px;
        background: rgba(8, 13, 23, 0.90);
        border: 1px solid rgba(244, 196, 90, 0.48);
        border-radius: 13px;
        padding: 8px 9px;
        backdrop-filter: blur(10px);
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.62);
        pointer-events: auto;
        z-index: 8;
        box-sizing: border-box;
      }
      .zr-live-pod.hidden { display: none !important; }
      .zr-pod-hdr {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        flex-wrap: wrap;
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        font-weight: 900;
        color: #f4c45a;
        letter-spacing: 0.04em;
      }
      .zr-pod-dist-pills { display: inline-flex; gap: 3px; }
      .zr-mini-pill {
        min-height: 44px;
        min-width: 44px;
        padding: 0 8px;
        border-radius: 7px;
        border: 1px solid rgba(255,255,255,0.2);
        background: rgba(15, 23, 38, 0.9);
        color: #cbd5e1;
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        font-weight: 800;
        cursor: pointer;
      }
      .zr-mini-pill.active { border-color: #38d6f5; color: #7dd3fc; background: rgba(56,214,245,0.18); }
      .zr-mini-pill.gold { border-color: rgba(244,196,90,0.55); color: #fef08a; }
      .zr-pod-body {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 6px;
      }
      .zr-pod-dpad {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        flex: 1;
      }
      .zr-pod-midrow { display: flex; gap: 4px; width: 100%; justify-content: center; }
      .zr-tbtn {
        min-height: 44px;
        min-width: 58px;
        padding: 0 8px;
        border-radius: 8px;
        border: 1px solid rgba(244, 196, 90, 0.42);
        background: rgba(17, 25, 40, 0.95);
        color: #f8fafc;
        font-family: var(--mono, monospace);
        font-size: 10.5px;
        font-weight: 900;
        cursor: pointer;
      }
      .zr-tbtn:hover { border-color: #f4c45a; background: rgba(244, 196, 90, 0.18); color: #fef08a; }
      .zr-tbtn:active { transform: scale(0.95); }
      .zr-pod-readout {
        margin-top: 6px;
        font-family: var(--mono, monospace);
        font-size: 10px;
        font-weight: 800;
        color: #7dd3fc;
        text-align: center;
      }
      .zr-pod-es {
        margin-top: 2px;
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        font-weight: 800;
        color: #86efac;
        text-align: center;
      }

      @media (max-width: 760px) {
        .zr-card { padding: 11px 12px; }
        .zr-row { gap: 8px; margin-top: 6px; }
        #zr-target { width: min(208px, calc(100vw - 44px)); margin: 0 auto; }
        .zr-kv { font-size: 11px; line-height: 1.4; }
        .zr-note { font-size: 11.5px; margin-top: 4px; }
        .zr-live-pod {
          top: 98px;
          right: 6px;
          width: 186px;
          padding: 6px;
        }
        #zr-turret-drum-canvas { display: none; }
        .zr-mini-pill { min-height: 44px; min-width: 44px; }
      }
    `;
    document.head.appendChild(st);
    document.body.appendChild(m);
    this.modal = m;
  }

  _showSetupCard(stats, current) {
    let scheme = current.factory ? 'battlesight_300' : current.scheme;
    let distChoice = this.zeroDistanceMode;
    const draw = () => {
      this.modal.innerHTML = `
        <div class="zr-card" role="dialog" aria-label="Zero Range setup">
          <div class="zr-eyebrow">PRECISION ZERO · ${ZERO.round_budget} ROUNDS · <span style="color:#94a3b8">MODELED</span></div>
          <h3 style="font-size:19px;font-weight:900;margin:4px 0 2px;">Zero your ${stats.parts.optic.shortName}</h3>
          <div class="zr-note">Boresight to get on paper, fire 5-round groups from prone supported, and dial tactile <b>${stats.parts.optic.click_moa} MOA / click</b> turrets onto the mark.</div>
          <div class="zr-row">
            <div class="zr-col">
              <div class="zr-eyebrow">1 · ZERO SCHEME &amp; PAPER DISTANCE</div>
              <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;">
                ${Object.values(ZERO_SCHEMES).map((s) => `<button class="zr-btn ${s.id === scheme ? 'sel' : ''}" data-zr-scheme="${s.id}">${s.name}</button>`).join('')}
              </div>
              <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;">
                <button class="zr-btn ${distChoice === '25m' ? 'sel' : ''}" data-zr-paperdist="25m">25m M4 Zero Sheet</button>
                <button class="zr-btn ${distChoice === '100m' ? 'sel' : ''}" data-zr-paperdist="100m">100m MOA Grid</button>
              </div>
              <div class="zr-note">${scheme === 'battlesight_300'
                ? 'Hold center at 300; prints slightly high in between.'
                : 'On at 50 and near 200; hold over at 300.'}</div>
            </div>
            <div class="zr-col">
              <div class="zr-eyebrow">2 · START</div>
              <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;">
                <button class="zr-btn primary" data-zr-start="quick_group">⚡ Boresight &amp; Fire 5-Rd Group</button>
                <button class="zr-btn" data-zr-start="bore">Boresight &amp; shoot</button>
                <button class="zr-btn" data-zr-start="skip">Skip boresight</button>
              </div>
              ${current.factory ? '' : `<div class="zr-note">Saved: ${this.statusText(stats)}.</div>`}
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;">
            <span style="font-family:var(--mono,monospace);font-size:10.5px;color:#38d6f5;">🎖️ 40-Target Qualification &amp; 300m Steel use this zero next</span>
            <button class="zr-btn" data-zr-cancel>Cancel</button>
          </div>
        </div>`;
      this.modal.querySelectorAll('[data-zr-scheme]').forEach((b) => b.addEventListener('click', () => { scheme = b.dataset.zrScheme; draw(); }));
      this.modal.querySelectorAll('[data-zr-paperdist]').forEach((b) => b.addEventListener('click', () => { distChoice = b.dataset.zrPaperdist; draw(); }));
      this.modal.querySelectorAll('[data-zr-start]').forEach((b) => b.addEventListener('click', () => {
        this._attempt += 1;
        this._groupHistory = [];
        this.zeroDistanceMode = distChoice;
        let z = unzeroedState(stats, scheme, `attempt${this._attempt}-${Date.now() % 100000}`);
        if (b.dataset.zrStart === 'bore' || b.dataset.zrStart === 'quick_group') z = applyBoresight(z);
        this._set(stats, z);
        this._enterRange();
        if (b.dataset.zrStart === 'quick_group') {
          this.fireBenchRestGroup(ZERO.rounds_per_group);
        }
      }));
      this.modal.querySelector('[data-zr-cancel]')?.addEventListener('click', () => this.modal.classList.add('hidden'));
    };
    draw();
    this.modal.classList.remove('hidden');
  }

  // Called by the Live Range when a 5-round group is complete.
  showGroupCard() {
    const lr = this.lr;
    if (this._shownForShotsRef === lr.shots) return;
    this._shownForShotsRef = lr.shots;
    const { stats } = lr.getBuildAndStats();
    let zero = this.zeroFor(stats);
    zero = { ...zero, roundsFired: zero.roundsFired + lr.shots.length, groupsFired: zero.groupsFired + 1 };
    const a = analyzeZeroGroup(lr.shots, zero, stats);
    const c = coachGroup(a, lr.shots);
    if (a.zeroed) zero = { ...zero, confirmed: true };
    this._set(stats, zero);
    lr._syncHudLabels?.();
    this.manualTurretUnlock = false;

    // Fix the shooter before touching the sights: pre-load clicks when coachGroup says touchSights === true!
    this.pending = c.touchSights ? { x: a.recommend.clicksX, y: a.recommend.clicksY } : { x: 0, y: 0 };
    const shots = lr.shots.map((s) => ({ x: s.impactXMoa, y: s.impactYMoa }));
    if (zero.groupsFired === 1) this._groupHistory = [];
    const curSharpie = SHARPIE_COLORS[(zero.groupsFired - 1) % SHARPIE_COLORS.length];
    this._groupHistory.push({
      groupNum: zero.groupsFired,
      sharpie: curSharpie,
      shots,
      readable: a.readable,
      centerXMoa: a.centerXMoa,
      centerYMoa: a.centerYMoa,
      groupMoa: a.groupMoa,
    });
    this._playTowerPaChime('cold');

    const outOfAmmo = !a.zeroed && zero.roundsFired >= ZERO.round_budget;
    const dirX = (v) => (v > 0 ? 'L' : 'R');
    const dirY = (v) => (v > 0 ? 'up' : 'down');
    const describe = (v, pos, neg) => (Math.abs(v) < 0.05 ? 'on' : `${Math.abs(v).toFixed(1)} MOA ${v > 0 ? pos : neg}`);

    const draw = () => {
      const p = this.pending;
      const canDial = Boolean(c.touchSights || this.manualTurretUnlock);
      const esInches = a.groupMoa != null ? this._moaToInCurrent(a.groupMoa).toFixed(2) : '--';
      const sharpieLegend = this._groupHistory.map((gh) =>
        `<span style="display:inline-flex;align-items:center;gap:3px;font-family:var(--mono,monospace);font-size:10.5px;color:${gh.sharpie.hex};font-weight:800;">● G${gh.groupNum}${gh.groupMoa != null ? ` (${gh.groupMoa}')` : ''}</span>`
      ).join(' &nbsp;');

      const clickParts = [
        p.x ? `${Math.abs(p.x)} ${dirX(p.x)}` : null,
        p.y ? `${Math.abs(p.y)} ${dirY(p.y)}` : null,
      ].filter(Boolean);
      const applyLabel = !a.readable
        ? 'Shoot again'
        : canDial
          ? (clickParts.length ? `Adjust: ${clickParts.join(', ')} & shoot` : 'Confirm group')
          : 'Leave sights & shoot again';

      const headColor = c.call === 'zeroed' ? '#4ade80' : (c.call === 'adjust_sights' ? '#fef08a' : '#fca5a5');

      this.modal.innerHTML = `
        <div class="zr-card" role="dialog" aria-label="Zero target">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="zr-eyebrow">GROUP ${zero.groupsFired} · ${this.zeroDistanceMode.toUpperCase()} · ${zero.roundsFired}/${ZERO.round_budget} RDS · <span style="color:#94a3b8">MODELED</span></span>
            <span>${sharpieLegend}</span>
          </div>
          <h3 style="font-size:18px;font-weight:900;margin:4px 0 2px;color:${headColor};">${c.line}</h3>
          <div class="zr-note" style="margin-top:2px;">${c.detail}</div>

          ${a.readable ? `
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;padding:6px 10px;border-radius:9px;background:rgba(15,23,38,0.88);border:1px solid rgba(56,214,245,0.28);font-family:var(--mono,monospace);font-size:11px;">
            <span>EXTREME SPREAD: <b style="color:#fef08a;">${esInches}" (${a.groupMoa} MOA)</b></span>
            <span>OFFSET: <b style="color:#7dd3fc;">${describe(a.offXMoa, 'L', 'R')}, ${describe(a.offYMoa, 'HIGH', 'LOW')}</b></span>
            <span>TURRET STEP: <b style="color:#f4c45a;">${zero.clickMoa} MOA / CLICK</b></span>
          </div>` : ''}

          <div class="zr-row">
            <div class="zr-col" style="flex:0 0 auto;width:auto;"><canvas id="zr-target" width="400" height="400"></canvas></div>
            <div class="zr-col">
              ${a.zeroed ? `
                <div class="zr-note">Zero score <b style="color:#f4c45a;">${scoreZero(zero)} / 100</b>. Saved to this optic.</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
                  <button class="zr-btn primary" data-zr-act="confirm300">Confirm at 300 yd</button>
                  <button class="zr-btn" data-zr-act="confirm100">Confirm at 100 yd</button>
                  <button class="zr-btn" data-zr-act="again">Another group</button>
                  <button class="zr-btn" data-zr-act="bench">Bench</button>
                </div>` : outOfAmmo ? `
                <div class="zr-note" style="color:#fca5a5;">Out of ${ZERO.round_budget} rounds. Draw a fresh allotment to start over.</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
                  <button class="zr-btn primary" data-zr-act="restart">Start over (${ZERO.round_budget} rds)</button>
                  <button class="zr-btn" data-zr-act="bench">Bench</button>
                </div>` : `
                ${a.readable ? `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;">
                  <div class="zr-eyebrow" style="color:${canDial ? '#f4c45a' : '#94a3b8'};">
                    ${canDial ? `🔧 TACTILE SCOPE TURRETS (${zero.clickMoa} MOA / CLICK)` : '🔒 COACH LOCK (TIGHTEN GROUP <= 4 MOA FIRST)'}
                  </div>
                  ${!c.touchSights ? `<button class="zr-btn" data-zr-unlock style="min-height:44px;padding:6px 10px;font-size:10.5px;">${this.manualTurretUnlock ? 'Lock' : 'Manual Dial'}</button>` : ''}
                </div>
                <div style="display:flex;align-items:center;gap:10px;margin-top:6px;">
                  <canvas id="zr-modal-drum" width="64" height="64" style="flex-shrink:0;"></canvas>
                  <div style="flex:1;">
                    <div class="zr-dial">
                      <button class="zr-btn" data-zr-dial="y-" ${canDial ? '' : 'disabled'}>↓ Down</button>
                      <span class="v">${p.y === 0 ? 'ELEV 0.0\'' : `${p.y > 0 ? 'UP' : 'DOWN'} ${Math.abs(p.y)} (${(Math.abs(p.y) * zero.clickMoa).toFixed(1)}')`}</span>
                      <button class="zr-btn" data-zr-dial="y+" ${canDial ? '' : 'disabled'}>↑ Up</button>
                    </div>
                    <div class="zr-dial">
                      <button class="zr-btn" data-zr-dial="x-" ${canDial ? '' : 'disabled'}>→ Right</button>
                      <span class="v">${p.x === 0 ? 'WIND 0.0\'' : `${p.x > 0 ? 'LEFT' : 'RIGHT'} ${Math.abs(p.x)} (${(Math.abs(p.x) * zero.clickMoa).toFixed(1)}')`}</span>
                      <button class="zr-btn" data-zr-dial="x+" ${canDial ? '' : 'disabled'}>← Left</button>
                    </div>
                  </div>
                </div>` : ''}
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
                  <button class="zr-btn primary" data-zr-act="apply_confirm">⚡ ${clickParts.length ? `Dial ${clickParts.join(', ')} &amp; Fire Confirm Group` : 'Fire 5-Rd Confirm Group'}</button>
                  <button class="zr-btn" data-zr-act="apply">${applyLabel}</button>
                  ${canDial ? '<button class="zr-btn" data-zr-act="leave">Leave sights</button>' : ''}
                  ${zero.boresighted ? '' : '<button class="zr-btn" data-zr-act="bore">Boresight now</button>'}
                  <button class="zr-btn" data-zr-act="confirm300" title="Test current zero at 300m steel">300m Steel</button>
                  <button class="zr-btn" data-zr-act="bench">Bench</button>
                </div>`}

              <details class="zr-details">
                <summary>Details &amp; MOA measurements ▾</summary>
                <div class="zr-kv" style="margin-top:4px;">
                  ${a.readable ? `
                  Extreme Spread: <b>${esInches}"</b> (<b>${a.groupMoa} MOA</b> @ ${this.zeroDistanceMode})<br>
                  Center vs mark: <b>${describe(a.offXMoa, 'left', 'right')}</b>, <b>${describe(a.offYMoa, 'high', 'low')}</b><br>
                  Rings: <b>${a.inInner}/${a.shots}</b> in 4' · <b>${a.inOuter}/${a.shots}</b> in 6' · Click: <b>${zero.clickMoa} MOA</b>`
                  : `Holes on paper: <b>${a.onPaper} / ${a.shots}</b>`}
                  <div style="color:#fde68a;margin-top:4px;">📢 Cold line while downrange circling in ${curSharpie.name} Sharpie.</div>
                </div>
              </details>
            </div>
          </div>
        </div>`;
      this._drawTarget(this.modal.querySelector('#zr-target'), shots, a);
      this._drawKnurledDrum(
        this.modal.querySelector('#zr-modal-drum'),
        zero.clicksX + p.x,
        zero.clicksY + p.y,
        zero.clickMoa
      );
      this.modal.querySelector('[data-zr-unlock]')?.addEventListener('click', () => {
        this.manualTurretUnlock = !this.manualTurretUnlock;
        if (this.manualTurretUnlock && this.pending.x === 0 && this.pending.y === 0) {
          this.pending = { x: a.recommend.clicksX, y: a.recommend.clicksY };
        }
        draw();
      });
      this.modal.querySelectorAll('[data-zr-dial]').forEach((b) => b.addEventListener('click', () => {
        if (b.disabled) return;
        const [axis, sign] = b.dataset.zrDial.split('');
        this.pending[axis] += sign === '+' ? 1 : -1;
        this._totalTurretClicksSession += 1;
        const dirName = axis === 'y' ? (sign === '+' ? 'up' : 'down') : (sign === '+' ? 'left' : 'right');
        this._playGerberTurretClick(dirName, zero.clickMoa);
        draw();
      }));
      this.modal.querySelectorAll('[data-zr-act]').forEach((b) => b.addEventListener('click', () => {
        if ((b.dataset.zrAct === 'apply' || b.dataset.zrAct === 'apply_confirm') && (c.touchSights || this.manualTurretUnlock) && (this.pending.x !== 0 || this.pending.y !== 0)) {
          this._totalTurretClicksSession += Math.abs(this.pending.x) + Math.abs(this.pending.y);
          this._playGerberTurretClick('up', zero.clickMoa);
        }
        this._act(b.dataset.zrAct, stats, a, c);
      }));
    };
    draw();
    this.modal.classList.remove('hidden');
  }

  _act(action, stats, analysis, coach = null) {
    const lr = this.lr;
    let zero = this.zeroFor(stats);
    if (action === 'apply' || action === 'apply_confirm') {
      if (analysis.readable && (!coach || coach.touchSights || this.manualTurretUnlock) && (this.pending.x !== 0 || this.pending.y !== 0)) {
        zero = applyClicks(zero, this.pending.x, this.pending.y);
      }
      this._set(stats, zero);
      this._enterRange();
      if (action === 'apply_confirm') {
        this.fireBenchRestGroup(ZERO.rounds_per_group);
      }
    } else if (action === 'leave') {
      this._enterRange();
    } else if (action === 'bore') {
      this._set(stats, applyBoresight(zero));
      this._enterRange();
    } else if (action === 'again') {
      this._enterRange();
    } else if (action === 'restart') {
      delete this.zeros[stats.parts.optic.id];
      this._groupHistory = [];
      this._save();
      this.modal.classList.add('hidden');
      this.active = false;
      this.open();
    } else if (action === 'confirm300' || action === 'confirm100') {
      this.leave();
      lr.setRangeMode?.('free_chrono');
      lr.selectTargetLane(action === 'confirm300' ? 2 : 1);
      lr.startNewString();
    } else if (action === 'bench') {
      this.leave();
      lr.exit();
      lr.onReturnToBench?.();
    }
  }

  // The zero target as the shooter sees it downrange: 1 MOA grid, scaled silhouette, ES caliper, Sharpie group circles & holes.
  _drawTarget(cv, shots, a) {
    if (!cv) return;
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2;
    const span = 13; // MOA from center to edge
    const ppm = W / (span * 2);
    // +X is the shooter's left, +Y is up.
    const X = (moa) => cx - moa * ppm;
    const Y = (moa) => cy - moa * ppm;
    g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, W, H);
    for (let i = -span; i <= span; i++) {
      g.strokeStyle = i % 5 === 0 ? 'rgba(30,30,30,0.38)' : 'rgba(30,30,30,0.14)';
      g.lineWidth = i % 5 === 0 ? 1.5 : 1.0;
      g.beginPath(); g.moveTo(X(i), 0); g.lineTo(X(i), H); g.moveTo(0, Y(i)); g.lineTo(W, Y(i)); g.stroke();
    }

    // Marginal sight-adjustment directional arrows (printed on M4/M16A2 zero sheets)
    g.fillStyle = 'rgba(30, 41, 59, 0.78)';
    g.font = '800 10px ui-monospace, Menlo, monospace';
    g.textAlign = 'center';
    g.fillText('▲ IMPACT LOW -> DIAL UP', cx, 13);
    g.fillText('▼ IMPACT HIGH -> DIAL DOWN', cx, H - 44);
    g.save();
    g.translate(12, cy); g.rotate(-Math.PI / 2); g.fillText('◀ DIAL RIGHT', 0, 0); g.restore();
    g.save();
    g.translate(W - 12, cy); g.rotate(Math.PI / 2); g.fillText('DIAL LEFT ▶', 0, 0); g.restore();

    drawZeroSilhouette(g, cx, cy, ppm, this.zeroDistanceMode);

    // Zero offset mark and 4 MOA / 6 MOA rings
    const mx = X(a.mark.x), my = Y(a.mark.y);
    g.strokeStyle = '#15803d'; g.lineWidth = 2.2; g.setLineDash([5, 4]);
    g.beginPath(); g.arc(mx, my, (ZERO.inner_ring_moa / 2) * ppm, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#b45309'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(mx, my, (ZERO.outer_ring_moa / 2) * ppm, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.strokeStyle = '#16a34a'; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(mx - 7, my); g.lineTo(mx + 7, my); g.moveTo(mx, my - 7); g.lineTo(mx, my + 7); g.stroke();

    // Multi-group Colored Sharpie circles + bullet holes (Group 1 Red, Group 2 Blue, Group 3 Green...)
    const hist = this._groupHistory && this._groupHistory.length > 0
      ? this._groupHistory
      : [{ groupNum: 1, sharpie: SHARPIE_COLORS[0], shots, readable: a.readable, centerXMoa: a.centerXMoa, centerYMoa: a.centerYMoa, groupMoa: a.groupMoa }];

    hist.forEach((gh, idx) => {
      const isLatest = idx === hist.length - 1;
      const col = gh.sharpie.hex;
      if (gh.readable && gh.centerXMoa !== null) {
        const gx = X(gh.centerXMoa), gy = Y(gh.centerYMoa);
        const radPx = Math.max(14, ((gh.groupMoa || 2.5) * 0.54 + 0.55) * ppm);
        g.save();
        g.strokeStyle = col;
        g.fillStyle = isLatest ? gh.sharpie.fill : 'transparent';
        g.globalAlpha = isLatest ? 0.95 : 0.62;
        g.lineWidth = isLatest ? 2.8 : 2.0;
        g.beginPath();
        g.ellipse(gx, gy, radPx * 1.04, radPx * 0.96, 0.18 * idx, 0, Math.PI * 2);
        if (isLatest) g.fill();
        g.stroke();
        g.font = '900 11px ui-monospace, Menlo, monospace';
        g.fillStyle = col;
        g.textAlign = 'left';
        g.fillText(`G${gh.groupNum}`, gx + radPx * 0.72, gy - radPx * 0.72);
        if (isLatest) {
          g.beginPath(); g.moveTo(gx - 6, gy - 6); g.lineTo(gx + 6, gy + 6); g.moveTo(gx + 6, gy - 6); g.lineTo(gx - 6, gy + 6); g.stroke();
          g.beginPath(); g.setLineDash([4, 3]); g.moveTo(gx, gy); g.lineTo(mx, my); g.stroke(); g.setLineDash([]);
        }
        g.restore();
      }
      // Extreme Spread (ES) caliper line on latest group
      if (isLatest) {
        const inPaperShots = gh.shots.filter((s) => Math.abs(s.x) <= span && Math.abs(s.y) <= span);
        const es = findExtremeSpreadPair(inPaperShots);
        if (es) {
          const ax = X(es.a.x), ay = Y(es.a.y);
          const bx = X(es.b.x), by = Y(es.b.y);
          g.save();
          g.strokeStyle = '#0f172a';
          g.lineWidth = 2.0;
          g.setLineDash([3, 2]);
          g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
          g.setLineDash([]);
          const midX = (ax + bx) * 0.5;
          const midY = (ay + by) * 0.5 - 8;
          const esIn = this._moaToInCurrent(es.moa).toFixed(2);
          const tag = `ES ${esIn}" (${es.moa.toFixed(2)}')`;
          g.font = '900 10px ui-monospace, Menlo, monospace';
          const tw = g.measureText(tag).width + 8;
          g.fillStyle = 'rgba(15, 23, 42, 0.88)';
          g.fillRect(midX - tw / 2, midY - 10, tw, 14);
          g.fillStyle = '#fef08a';
          g.textAlign = 'center';
          g.fillText(tag, midX, midY);
          g.restore();
        }
      }
      // Bullet holes for this group
      for (const s of gh.shots) {
        if (Math.abs(s.x) > span || Math.abs(s.y) > span) continue;
        g.save();
        g.globalAlpha = isLatest ? 1.0 : 0.48;
        g.fillStyle = isLatest ? '#09090b' : col;
        g.beginPath(); g.arc(X(s.x), Y(s.y), Math.max(3.4, 0.42 * ppm), 0, Math.PI * 2); g.fill();
        g.strokeStyle = isLatest ? '#ffffff' : 'rgba(255,255,255,0.75)';
        g.lineWidth = 1.2;
        g.stroke();
        g.restore();
      }
    });

    g.textAlign = 'left';
    g.fillStyle = '#1e293b'; g.font = '800 10.5px ui-monospace, Menlo, monospace';
    g.fillText('1 sq = 1 MOA (0.26" @ 25m · 1.05" @ 100m · 3.14" @ 300m)', 8, H - 25);
    g.fillStyle = '#15803d'; g.fillText('Green 4\' ring = zero mark · Caliper = Extreme Spread (ES)', 8, H - 10);
    const off = shots.length - shots.filter((s) => Math.abs(s.x) <= span && Math.abs(s.y) <= span).length;
    if (off > 0) { g.fillStyle = '#b91c1c'; g.fillText(`${off} round(s) off paper`, 8, 26); }
  }
}
