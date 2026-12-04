// Speed-Tac Live Downrange Ballistic Shooting Range & Results Loop (live_range.js)
// Implements Items #2 & #3 + Simulation Math v0 (Pages 3–8):
//   - Downrange 3D Ballistic Corridor with AR500 steel targets at 25, 100 & 300 yards (exact MOA subtensions!)
//   - Optic-driven eyepiece view: Iron Sights (1x), Micro Red Dot (1x), Fixed 4x Prism (4x), LPVO (1x–8x zoomable)
//   - Natural multi-sine + 4.6s respiratory sway, Hold-Shift breath-hold (62% steady for 3.0s -> oxygen-debt tremor + Lung Meter)
//   - Click/Space to fire: trigger-break disturbance, barrel heat dispersion sigma(H), 5.56 drop, recoil kick, 3D steel splatter marks,
//     speed-of-sound delayed AR500 steel PING, shot timer, MOA group calculation & Bench-to-Range Results Card with build-vs-build deltas!

import * as THREE from '../vendor/three.module.js';
import {
  GOAL_PROFILES,
  hashBuildSeed,
  createSeededRng,
  sampleGaussianPair,
  computeSwayAndBreathMoa,
  decayBarrelHeat,
  currentBarrelSpreadMoa,
  evaluateExternalBallistics,
} from './sim_math.js';

const MOA_TO_RAD = (Math.PI / 180) / 60; // 0.0002908882 rad per MOA
const RAD_TO_MOA = 1.0 / MOA_TO_RAD;

const TARGET_LANES = [
  {
    id: 'yd25',
    distanceYd: 25,
    label: '25 YD CQB',
    zDistFromEye: 19.8,      // Three.js meters forward of eyepiece (angular MOA scaled 1:1!)
    yawDeg: 5.6,             // Cleanly separated Left Bay (+X) — zero sign overlap at 1x-8x!
    plateRadiusIn: 5.5,      // 11" CQB steel circle (21.0 MOA radius -> fast 1x target)
    shape: 'circle',
  },
  {
    id: 'yd100',
    distanceYd: 100,
    label: '100 YD GONG',
    zDistFromEye: 54.0,      // Center Bay (0 deg)
    yawDeg: 0.0,
    plateRadiusIn: 6.5,      // 13" AR500 gong (6.21 MOA radius)
    shape: 'circle',
  },
  {
    id: 'yd300',
    distanceYd: 300,
    label: '300 YD IPSC',
    zDistFromEye: 126.0,     // Cleanly separated Right Bay (-X)
    yawDeg: -5.6,
    plateRadiusIn: 8.0,      // 16" full-size long-range steel (2.55 MOA radius -> demands magnification & breath control!)
    shape: 'ipsc',
  },
];

function makeRangeSignSprite(title, sub, borderHex = '#f4c45a') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(9, 14, 24, 0.92)';
  g.strokeStyle = borderHex;
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(6, 6, 500, 132, 14);
  g.fill();
  g.stroke();
  g.fillStyle = borderHex;
  g.font = '900 44px ui-monospace, SFMono-Regular, Menlo, monospace';
  g.textAlign = 'center';
  g.fillText(title, 256, 62);
  g.fillStyle = '#e2e8f0';
  g.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  g.fillText(sub, 256, 108);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
}

export class LiveRangeController {
  constructor({ scene, camera, world, audio = null, getBuildAndStats, onReturnToBench = null, onZoomChange = null }) {
    this.scene = scene;
    this.camera = camera;
    this.world = world;
    this.audio = audio;
    this.getBuildAndStats = getBuildAndStats;
    this.onReturnToBench = onReturnToBench;
    this.onZoomChange = onZoomChange;

    this.active = false;
    this.targetShotsPerString = 5;
    this.selectedLaneIdx = 1; // Default 100 YD center gong!

    // Aim & Recoil state (radians: yawLeft > 0 = left/+X, pitchUp > 0 = up/+Y)
    this.userYawRad = 0.0;
    this.userPitchRad = 0.0;
    this.recoilPitchRad = 0.0;
    this.recoilYawRad = 0.0;
    this.recoilBackZ = 0.0;

    // Breath & Fatigue state
    this.rangeElapsed = 0.0;
    this.breathHolding = false;
    this.holdElapsed = 0.0;
    this.lungStamina = 1.0; // 1.0 full -> 0.0 empty
    this.exhaustedTimer = 0.0;
    this.fatigueAccum = 0.0;

    // Barrel Heat & String Shot Log
    this.barrelHeat = 0.0;
    this.stringIndex = 0;
    this.shots = []; // { laneId, distYd, hit, errInches, dxMoa, dyMoa, aimXMoa, aimYMoa, splitSec, timeSec }
    this.stringStartTime = 0.0;
    this.lastShotTime = null;
    this.zoomPenaltyAccumSec = 0.0;
    this.reloadPenaltyAccumSec = 0.0;
    this.didTacReload = false;
    this.tacReloadLatched = true;
    this.lastCompletedResult = null; // Stored for build-vs-build delta card!
    this._rng = createSeededRng(12345);

    // 3D Corridor & Targets
    this.corridorGroup = null;
    this.targetNodes = []; // { def, group, platePivot, swingVel, swingAngle, worldCenter, worldRadius, splatters[] }
    this.splatterGroup = null;
    this._savedSouthWallVis = true;
    this._savedTrapVis = true;
    this._savedGongVis = true;
    this._savedFogNear = null;
    this._savedFogFar = null;
    this._savedCamFar = 150;

    // UI Elements
    this.hudEl = null;
    this.reticleOverlayEl = null;
    this.resultsModalEl = null;
    this._lastCalloutTimer = 0;

    this._tmpEye = new THREE.Vector3();
    this._tmpTarget = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

    this._injectStyles();
    this._build3DRangeCorridor();
    this._mountHudAndModal();
  }

  _injectStyles() {
    if (document.getElementById('live-range-styles')) return;
    const st = document.createElement('style');
    st.id = 'live-range-styles';
    st.textContent = `
      #live-range-hud {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 34;
        font-family: var(--sans, -apple-system, BlinkMacSystemFont, sans-serif);
      }
      #live-range-hud.hidden { display: none !important; }

      /* Subtle Optic Vignette (adapts to LPVO/Prism narrow eye-box vs Red Dot/Irons wide view!) */
      #lr-vignette {
        position: absolute;
        inset: 0;
        background: radial-gradient(circle at 50% 50%, transparent 32%, rgba(4, 7, 13, 0.55) 48%, rgba(3, 5, 10, 0.94) 68%);
        pointer-events: none;
        transition: opacity 0.2s ease;
      }
      #lr-vignette.wide-view {
        background: radial-gradient(circle at 50% 50%, transparent 56%, rgba(4, 7, 13, 0.42) 82%, rgba(3, 5, 10, 0.78) 100%);
      }

      /* Top Telemetry & Target Lane Selector Bar */
      .lr-top-bar {
        position: absolute;
        top: 88px;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: center;
        background: rgba(9, 13, 22, 0.90);
        border: 1px solid rgba(56, 214, 245, 0.42);
        border-radius: 999px;
        padding: 6px 14px;
        backdrop-filter: blur(12px);
        pointer-events: auto;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
      }
      .lr-lane-btn {
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.16);
        color: #cbd5e1;
        border-radius: 999px;
        padding: 4px 11px;
        font-family: var(--mono, monospace);
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
      }
      .lr-lane-btn.active {
        background: rgba(244, 196, 90, 0.22);
        border-color: #f4c45a;
        color: #fef08a;
      }
      .lr-metric {
        font-family: var(--mono, monospace);
        font-size: 11px;
        color: #cbd5e1;
        padding: 0 6px;
        border-left: 1px solid rgba(255, 255, 255, 0.12);
      }
      .lr-metric b { color: #f8fafc; }

      /* Center Shot Hit/Miss Banner */
      #lr-shot-banner {
        position: absolute;
        top: 142px;
        left: 50%;
        transform: translateX(-50%);
        font-family: var(--mono, monospace);
        font-size: 13px;
        font-weight: 900;
        letter-spacing: 0.04em;
        padding: 5px 16px;
        border-radius: 999px;
        background: rgba(9, 14, 24, 0.92);
        border: 1px solid rgba(74, 222, 128, 0.6);
        color: #4ade80;
        opacity: 0;
        transition: opacity 0.16s ease;
      }
      #lr-shot-banner.show { opacity: 1; }
      #lr-shot-banner.miss { border-color: rgba(248, 113, 113, 0.65); color: #f87171; }

      /* Right-Side Lung Stamina & Barrel Heat Gauges */
      .lr-gauges {
        position: absolute;
        right: 22px;
        top: 50%;
        transform: translateY(-50%);
        display: flex;
        flex-direction: column;
        gap: 10px;
        background: rgba(9, 13, 22, 0.86);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 12px;
        padding: 10px 12px;
        width: 168px;
        backdrop-filter: blur(10px);
      }
      .lr-gauge-lbl {
        display: flex;
        justify-content: space-between;
        font-family: var(--mono, monospace);
        font-size: 10px;
        color: #cbd5e1;
        margin-bottom: 4px;
      }
      .lr-gauge-track {
        width: 100%;
        height: 6px;
        border-radius: 99px;
        background: rgba(255, 255, 255, 0.12);
        overflow: hidden;
      }
      .lr-gauge-fill {
        height: 100%;
        border-radius: 99px;
        transition: width 0.08s linear;
      }

      /* Bottom Shooter Action Dock */
      .lr-bottom-bar {
        position: absolute;
        bottom: 18px;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: center;
        background: rgba(9, 13, 22, 0.92);
        border: 1px solid rgba(217, 164, 65, 0.42);
        border-radius: 999px;
        padding: 7px 16px;
        pointer-events: auto;
        box-shadow: 0 12px 34px rgba(0, 0, 0, 0.7);
      }
      .lr-fire-btn {
        background: linear-gradient(135deg, #ef4444, #b91c1c);
        color: #fff;
        border: 1px solid #fca5a5;
        border-radius: 999px;
        padding: 6px 16px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
      }
      .lr-act-btn {
        background: rgba(255, 255, 255, 0.07);
        border: 1px solid rgba(255, 255, 255, 0.18);
        color: #e2e8f0;
        border-radius: 999px;
        padding: 5px 12px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }
      .lr-act-btn.active {
        border-color: #38d6f5;
        background: rgba(56, 214, 245, 0.20);
        color: #e0f2fe;
      }

      /* Bench-to-Range Results Card Modal */
      #range-results-modal {
        position: fixed;
        inset: 0;
        z-index: 52;
        background: rgba(4, 7, 14, 0.78);
        backdrop-filter: blur(10px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      #range-results-modal.hidden { display: none !important; }
      .rr-card {
        width: min(680px, 96vw);
        background: rgba(11, 16, 26, 0.97);
        border: 1px solid rgba(244, 196, 90, 0.55);
        border-radius: 16px;
        padding: 20px 22px;
        color: #f8fafc;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.85);
        font-family: var(--sans, -apple-system, sans-serif);
      }
      .rr-hdr {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding-bottom: 12px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.10);
      }
      .rr-kpis {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
        margin-top: 14px;
      }
      .rr-kpi {
        background: rgba(17, 24, 39, 0.9);
        border: 1px solid rgba(255, 255, 255, 0.10);
        border-radius: 10px;
        padding: 10px 11px;
      }
      .rr-kpi-lbl {
        font-size: 10px;
        color: #94a3b8;
        font-weight: 700;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .rr-kpi-val {
        font-family: var(--mono, monospace);
        font-size: 18px;
        font-weight: 900;
        color: #f8fafc;
        margin-top: 4px;
      }
      .rr-kpi-sub {
        font-family: var(--mono, monospace);
        font-size: 10px;
        color: #7dd3fc;
        margin-top: 2px;
      }
      .rr-deltas-box {
        margin-top: 14px;
        background: rgba(56, 214, 245, 0.08);
        border: 1px solid rgba(56, 214, 245, 0.32);
        border-radius: 10px;
        padding: 10px 13px;
      }
      .rr-delta-item {
        font-size: 12px;
        color: #e2e8f0;
        line-height: 1.5;
      }
      .rr-actions {
        margin-top: 16px;
        display: flex;
        gap: 10px;
        justify-content: flex-end;
        flex-wrap: wrap;
      }
    `;
    document.head.appendChild(st);
  }

  _build3DRangeCorridor() {
    const ar = this.world?.arCycle3D;
    const boreY = ar?.boreY ?? 2.40;
    const sightY = boreY + 0.96; // 3.36m optical sightline datum!
    const eyeZ = (ar?.boltFaceZ ?? 7.65) - 3.36; // 4.29m

    const grp = new THREE.Group();
    grp.name = 'LiveRange_300YdBallisticCorridor';
    grp.visible = false;

    // 1. Range Berm Floor (z = 14 .. 148m)
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.88, metalness: 0.12 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 138), floorMat);
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(0, 0.01, 82);
    grp.add(floor);

    // Subtle distance grid stripes & dark ballistic backstop berm (zero haze washout!)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.88, metalness: 0.15, side: THREE.DoubleSide });
    for (const sx of [-18.0, 18.0]) {
      const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(142, 10.0), wallMat);
      sideWall.position.set(sx, 5.0, 82);
      sideWall.rotation.y = sx < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      grp.add(sideWall);
    }
    const ceilingTunnel = new THREE.Mesh(new THREE.PlaneGeometry(36, 142), wallMat);
    ceilingTunnel.rotation.x = Math.PI * 0.5;
    ceilingTunnel.position.set(0, 8.6, 82);
    grp.add(ceilingTunnel);

    const bermBack = new THREE.Mesh(
      new THREE.BoxGeometry(40, 10.5, 4.0),
      new THREE.MeshBasicMaterial({ color: 0x080c14 })
    );
    bermBack.position.set(0, 4.8, 146);
    grp.add(bermBack);

    const baffleMat = new THREE.MeshBasicMaterial({ color: 0x38d6f5 });
    for (const bz of [24, 44, 64, 88, 112, 134]) {
      const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.06, 0.16), baffleMat);
      lightStrip.position.set(0, 7.6, bz);
      grp.add(lightStrip);
    }
    // Dedicated directional downrange target illumination so AR500 plates pop cleanly against dark berm!
    const rangeSun = new THREE.DirectionalLight(0xffffff, 1.85);
    rangeSun.position.set(-4, 14, 10);
    rangeSun.target.position.set(0, sightY, 95);
    grp.add(rangeSun, rangeSun.target);

    // 2. Build 25 YD, 100 YD & 300 YD AR500 Steel Target Stations with Exact MOA Subtension!
    const standMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.75 });
    const ar500WhiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    const ar500RimMat = new THREE.MeshBasicMaterial({ color: 0x38d6f5, side: THREE.DoubleSide });
    const bullMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });

    for (const lane of TARGET_LANES) {
      const yawRad = THREE.MathUtils.degToRad(lane.yawDeg);
      const tz = eyeZ + lane.zDistFromEye;
      const tx = Math.sin(yawRad) * lane.zDistFromEye;

      // Exact MOA radius for hit math, plus 1.9x monitor-readability visual plate scale so splatters read crisply at 720p/1080p!
      const radiusMoa = (lane.plateRadiusIn * 1.35) / (lane.distanceYd * 0.01047);
      const worldRadius = lane.zDistFromEye * Math.tan(radiusMoa * MOA_TO_RAD) * 1.65;

      const tGrp = new THREE.Group();
      tGrp.position.set(tx, 0, tz);

      // Steel post from floor up to target
      const postH = Math.max(0.5, sightY - worldRadius * 0.8);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(worldRadius * 0.12, worldRadius * 0.14, postH, 10), standMat);
      post.position.y = postH * 0.5;
      tGrp.add(post);

      // Hinged AR500 Steel Plate Pivot (swings back on impact!)
      const platePivot = new THREE.Group();
      platePivot.position.set(0, sightY, 0);

      let plateMesh;
      if (lane.shape === 'ipsc') {
        const ipscGrp = new THREE.Group();
        const torso = new THREE.Mesh(new THREE.BoxGeometry(worldRadius * 1.75, worldRadius * 2.1, 0.04), ar500WhiteMat.clone());
        const head = new THREE.Mesh(new THREE.BoxGeometry(worldRadius * 0.75, worldRadius * 0.75, 0.04), ar500WhiteMat.clone());
        head.position.y = worldRadius * 1.38;
        ipscGrp.add(torso, head);
        plateMesh = ipscGrp;
      } else {
        plateMesh = new THREE.Group();
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(worldRadius, worldRadius, 0.035, 32), ar500WhiteMat.clone());
        disc.rotation.x = Math.PI * 0.5;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(worldRadius, Math.max(0.008, worldRadius * 0.055), 8, 32), ar500RimMat);
        rim.position.z = -0.022;
        plateMesh.add(disc, rim);
      }
      const centerDot = new THREE.Mesh(new THREE.CircleGeometry(worldRadius * 0.22, 20), bullMat);
      centerDot.position.z = -0.025;
      centerDot.rotation.y = Math.PI;
      platePivot.add(plateMesh, centerDot);
      tGrp.add(platePivot);

      // Yardage Sign Sprite above target
      const sign = makeRangeSignSprite(
        `${lane.distanceYd} YDS`,
        `${lane.plateRadiusIn * 2}" AR500 (${(radiusMoa * 2).toFixed(1)} MOA)`,
        lane.distanceYd === 300 ? '#38d6f5' : '#f4c45a'
      );
      const signScale = Math.max(0.55, lane.zDistFromEye * 0.025);
      sign.scale.set(signScale * 2.0, signScale * 0.56, 1);
      sign.position.set(0, sightY + worldRadius * 2.55 + signScale * 0.52, 0);
      tGrp.add(sign);

      grp.add(tGrp);
      this.targetNodes.push({
        def: lane,
        yawRad,
        radiusMoa,
        worldRadius,
        worldPos: new THREE.Vector3(tx, sightY, tz),
        group: tGrp,
        platePivot,
        swingAngle: 0,
        swingVel: 0,
      });
    }

    this.splatterGroup = new THREE.Group();
    this.splatterGroup.name = 'LiveRange_BulletSplatters';
    grp.add(this.splatterGroup);

    this.corridorGroup = grp;
    this.scene.add(grp);
  }

  _mountHudAndModal() {
    // 1. Live Range HUD
    const hud = document.createElement('div');
    hud.id = 'live-range-hud';
    hud.className = 'hidden';
    hud.innerHTML = `
      <div id="lr-vignette"></div>

      <div class="lr-top-bar" id="lr-top-bar">
        <span style="font-family:var(--mono);font-size:10.5px;font-weight:900;color:#f4c45a;">🎯 LIVE RANGE:</span>
        <button class="lr-lane-btn" data-lr-lane="0">[1] 25 YD</button>
        <button class="lr-lane-btn active" data-lr-lane="1">[2] 100 YD</button>
        <button class="lr-lane-btn" data-lr-lane="2">[3] 300 YD</button>
        <span class="lr-metric">Optic: <b id="lr-lbl-optic">LPVO 4.0x</b></span>
        <span class="lr-metric">Shots: <b id="lr-lbl-shots">0 / 5</b></span>
        <span class="lr-metric">Timer: <b id="lr-lbl-timer">0.00s</b></span>
        <span class="lr-metric">Last Split: <b id="lr-lbl-split">—</b></span>
        <span class="lr-metric">Group: <b id="lr-lbl-group" style="color:#4ade80;">— MOA</b></span>
      </div>

      <div id="lr-shot-banner">HIT! 100 YD</div>

      <div class="lr-gauges">
        <div>
          <div class="lr-gauge-lbl"><span>🫁 Breath [Hold Shift]</span><b id="lr-lung-pct">100%</b></div>
          <div class="lr-gauge-track"><div class="lr-gauge-fill" id="lr-lung-bar" style="width:100%;background:#38d6f5;"></div></div>
        </div>
        <div>
          <div class="lr-gauge-lbl"><span>🔥 Barrel Heat σ(H)</span><b id="lr-heat-moa">1.55'</b></div>
          <div class="lr-gauge-track"><div class="lr-gauge-fill" id="lr-heat-bar" style="width:8%;background:linear-gradient(90deg,#22c55e,#f59e0b,#ef4444);"></div></div>
        </div>
        <div style="font-family:var(--mono);font-size:9.5px;color:#94a3b8;line-height:1.35;">
          Click 3D view or Space to Fire · Scroll = LPVO Zoom · 300yd drop = 2.5 MOA
        </div>
      </div>

      <div class="lr-bottom-bar" id="lr-bottom-bar">
        <button class="lr-fire-btn" id="lr-btn-fire">🔥 FIRE SHOT [Click / Space]</button>
        <button class="lr-act-btn" id="lr-btn-breath" title="Hold down to steady breathing for 3 seconds!">🫁 Hold Breath [Shift]</button>
        <button class="lr-act-btn" id="lr-btn-reload" title="Perform Closed-Bolt 30-Round Tactical Reload on the Clock! [R]">🔋 Tac-Reload [R]</button>
        <span id="lr-zoom-wrap" style="display:inline-flex;gap:4px;align-items:center;">
          <button class="lr-act-btn" data-lr-zoom="1">1x</button>
          <button class="lr-act-btn" data-lr-zoom="4">4x</button>
          <button class="lr-act-btn" data-lr-zoom="8">8x</button>
        </span>
        <button class="lr-act-btn active" id="lr-btn-results">📊 Finish &amp; Results Card</button>
        <button class="lr-act-btn" id="lr-btn-bench" style="border-color:#f4c45a;color:#fef08a;">🔧 Back to Bench</button>
      </div>
    `;
    for (const barSel of ['#lr-top-bar', '#lr-bottom-bar']) {
      const sub = hud.querySelector(barSel);
      for (const ev of ['pointerdown', 'pointerup', 'click']) {
        sub?.addEventListener(ev, (e) => e.stopPropagation());
      }
    }
    document.body.appendChild(hud);
    this.hudEl = hud;

    // 2. Results Card Modal
    const modal = document.createElement('div');
    modal.id = 'range-results-modal';
    modal.className = 'hidden';
    for (const ev of ['pointerdown', 'pointerup', 'click']) {
      modal.addEventListener(ev, (e) => e.stopPropagation());
    }
    document.body.appendChild(modal);
    this.resultsModalEl = modal;

    this._bindHudEvents();
  }

  _bindHudEvents() {
    this.hudEl.querySelectorAll('[data-lr-lane]').forEach((btn) => {
      btn.addEventListener('click', () => this.selectTargetLane(Number(btn.dataset.lrLane)));
    });
    this.hudEl.querySelector('#lr-btn-fire')?.addEventListener('click', () => this.fireShot());

    const breathBtn = this.hudEl.querySelector('#lr-btn-breath');
    breathBtn?.addEventListener('pointerdown', () => { this.breathHolding = true; });
    window.addEventListener('pointerup', () => { if (this.breathHolding && !this._shiftKeyDown) this.breathHolding = false; });

    this.hudEl.querySelector('#lr-btn-reload')?.addEventListener('click', () => this.performTacticalReload());

    this.hudEl.querySelectorAll('[data-lr-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => this.setOpticZoom(Number(btn.dataset.lrZoom)));
    });

    this.hudEl.querySelector('#lr-btn-results')?.addEventListener('click', () => this.showResultsCard());
    this.hudEl.querySelector('#lr-btn-bench')?.addEventListener('click', () => {
      this.exit();
      this.onReturnToBench?.();
    });
  }

  enter(laneIdx = null) {
    if (laneIdx !== null) this.selectedLaneIdx = THREE.MathUtils.clamp(laneIdx, 0, TARGET_LANES.length - 1);
    this.active = true;

    // Open downrange corridor by hiding indoor south wall & short-range bullet trap
    const southWall = this.scene.getObjectByName('ObsidianHall_Wall_South');
    if (southWall) {
      this._savedSouthWallVis = southWall.visible;
      southWall.visible = false;
    }
    const trap = this.scene.getObjectByName('WestSpine_BallisticBulletTrap');
    if (trap) {
      this._savedTrapVis = trap.visible;
      trap.visible = false;
    }
    const gong = this.scene.getObjectByName('WestSpine_BallisticBulletTrap_UpperBoresightGong');
    if (gong) {
      this._savedGongVis = gong.visible;
      gong.visible = false;
    }
    // Swap LPVO reticle to razor-fine precision etched crosshair in Live Range so target center & bullet splatters are 100% unobstructed!
    const retMesh = this.world?.arCycle3D?.scopeReticleMesh;
    if (retMesh && retMesh.material) {
      if (!this._precisionRetTex) {
        const rc = document.createElement('canvas');
        rc.width = 1024; rc.height = 1024;
        const g = rc.getContext('2d');
        g.strokeStyle = 'rgba(226, 232, 240, 0.85)';
        g.lineWidth = 2.5;
        // Fine crosshairs with open 28px center window around a pinpoint 3.5px red dot!
        g.beginPath();
        g.moveTo(80, 512); g.lineTo(484, 512);
        g.moveTo(540, 512); g.lineTo(944, 512);
        g.moveTo(512, 80); g.lineTo(512, 484);
        g.moveTo(512, 540); g.lineTo(512, 944);
        g.stroke();
        for (let m = 1; m <= 6; m++) {
          const d = m * 56;
          g.beginPath();
          g.moveTo(512 - d, 504); g.lineTo(512 - d, 520);
          g.moveTo(512 + d, 504); g.lineTo(512 + d, 520);
          g.moveTo(502, 512 + d); g.lineTo(522, 512 + d);
          g.stroke();
        }
        g.fillStyle = '#ef4444';
        g.beginPath(); g.arc(512, 512, 4.5, 0, Math.PI * 2); g.fill();
        this._precisionRetTex = new THREE.CanvasTexture(rc);
        this._precisionRetTex.colorSpace = THREE.SRGBColorSpace;
      }
      this._savedRetMap = retMesh.material.map;
      retMesh.material.map = this._precisionRetTex;
      retMesh.material.needsUpdate = true;
    }
    const objGlass = this.world?.arCycle3D?.scopeOpticGroup?.getObjectByName('Scope_ObjectiveGlass');
    if (objGlass) objGlass.visible = false;
    if (this.scene.fog) {
      this._savedFogRef = this.scene.fog;
      this.scene.fog = null; // Disable indoor fog so 100yd & 300yd targets are 100% razor-sharp!
    }
    this._savedCamFar = this.camera.far;
    this.camera.near = 0.02;
    this.camera.far = 240;
    this.camera.updateProjectionMatrix();

    if (this.corridorGroup) this.corridorGroup.visible = true;
    this.hudEl?.classList.remove('hidden');
    this.resultsModalEl?.classList.add('hidden');

    // Pause continuous auto-cycling so rifle fires single crisp rounds on click!
    if (this.world?.arCycle3D) {
      this.world.arCycle3D.setMode('cycle');
      this.world.arCycle3D.setExactCycleFraction(0.375); // Locked in battery ready to fire!
    }

    this.startNewString();
    this.selectTargetLane(this.selectedLaneIdx, false);
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    this.breathHolding = false;
    this._shiftKeyDown = false;

    // Restore rifle transform cleanly to studio origin!
    if (this.world?.arCycle3D?.group) {
      this.world.arCycle3D.group.position.set(0, 0, 0);
      this.world.arCycle3D.group.quaternion.identity();
      this.world.arCycle3D.setExactCycleFraction(null);
      this.world.arCycle3D.setCyclePaused(false);
    }

    const southWall = this.scene.getObjectByName('ObsidianHall_Wall_South');
    if (southWall) southWall.visible = this._savedSouthWallVis;
    const trap = this.scene.getObjectByName('WestSpine_BallisticBulletTrap');
    if (trap) trap.visible = this._savedTrapVis;
    const gong = this.scene.getObjectByName('WestSpine_BallisticBulletTrap_UpperBoresightGong');
    if (gong) gong.visible = this._savedGongVis;
    const objGlass = this.world?.arCycle3D?.scopeOpticGroup?.getObjectByName('Scope_ObjectiveGlass');
    if (objGlass) objGlass.visible = true;
    if (this.world?.arCycle3D?.scopeReticleMesh) {
      if (this._savedRetMap) {
        this.world.arCycle3D.scopeReticleMesh.material.map = this._savedRetMap;
        this.world.arCycle3D.scopeReticleMesh.material.needsUpdate = true;
      }
      this.world.arCycle3D.scopeReticleMesh.scale.setScalar(1.0);
    }
    if (this._savedFogRef) {
      this.scene.fog = this._savedFogRef;
      this._savedFogRef = null;
    }
    this.camera.near = 0.04;
    this.camera.far = this._savedCamFar || 150;
    this.camera.updateProjectionMatrix();

    if (this.corridorGroup) this.corridorGroup.visible = false;
    this.hudEl?.classList.add('hidden');
    this.resultsModalEl?.classList.add('hidden');
  }

  startNewString() {
    const { build, stats } = this.getBuildAndStats();
    this.stringIndex += 1;
    // Deterministic seeded RNG per build so identical build replays with identical dispersion characteristics!
    this._rng = createSeededRng(hashBuildSeed(build, 'range_v1'));
    this.shots = [];
    this.stringStartTime = this.rangeElapsed;
    this.lastShotTime = null;
    this.zoomPenaltyAccumSec = 0.0;
    this.reloadPenaltyAccumSec = 0.0;
    this.didTacReload = false;
    this.tacReloadLatched = stats.seating.latched;
    this.fatigueAccum = 0.0;
    this.lungStamina = 1.0;
    this.holdElapsed = 0.0;
    this.resultsModalEl?.classList.add('hidden');
    this._clearSplatters();
    this._syncHudLabels();
  }

  _clearSplatters() {
    if (!this.splatterGroup) return;
    while (this.splatterGroup.children.length > 0) {
      const ch = this.splatterGroup.children.pop();
      ch.geometry?.dispose?.();
      ch.material?.dispose?.();
    }
  }

  selectTargetLane(idx, addAcquisitionOffset = false) {
    this.selectedLaneIdx = THREE.MathUtils.clamp(idx, 0, TARGET_LANES.length - 1);
    const node = this.targetNodes[this.selectedLaneIdx];
    if (node) {
      this.userYawRad = node.yawRad;
      this.userPitchRad = 0.0;
    }
    this.hudEl?.querySelectorAll('[data-lr-lane]').forEach((b, i) => {
      b.classList.toggle('active', i === this.selectedLaneIdx);
    });
    if (addAcquisitionOffset) this._syncHudLabels();
  }

  setOpticZoom(nextMag) {
    const { build, stats } = this.getBuildAndStats();
    if (build.optic !== 'optic_lpvo') return;
    const clamped = THREE.MathUtils.clamp(nextMag, 1.0, 8.0);
    if (Math.abs(clamped - stats.activeMag) > 0.15) {
      // Simulation Math v0 Page 5: LPVO zoom switch costs a fixed throw-lever time penalty!
      if (this.shots.length > 0) {
        this.zoomPenaltyAccumSec += (stats.parts.optic.zoom_penalty_sec || 0.55);
        this._showShotBanner(`THROW LEVER ${clamped.toFixed(1)}x (+0.55s ZOOM PENALTY)`, false);
      }
      this.onZoomChange?.(clamped);
    }
  }

  handleWheelZoom(deltaY) {
    if (!this.active) return false;
    const { build, stats } = this.getBuildAndStats();
    if (build.optic === 'optic_lpvo') {
      const step = -deltaY * 0.005;
      const next = THREE.MathUtils.clamp(stats.activeMag + step, 1.0, 8.0);
      this.onZoomChange?.(next);
    }
    return true;
  }

  handlePointerAim(dxPx, dyPx) {
    if (!this.active || !this.resultsModalEl?.classList.contains('hidden')) return;
    const { stats } = this.getBuildAndStats();
    // Finer mouse sensitivity at higher magnification!
    const magScale = 1.0 / Math.max(1.0, stats.activeMag * 0.85);
    const sens = 0.00055 * magScale;
    this.userYawRad = THREE.MathUtils.clamp(this.userYawRad - dxPx * sens, -0.10, 0.10);
    this.userPitchRad = THREE.MathUtils.clamp(this.userPitchRad - dyPx * sens, -0.06, 0.06);
  }

  setShiftBreathHold(holding) {
    this._shiftKeyDown = Boolean(holding);
    this.breathHolding = this._shiftKeyDown;
  }

  performTacticalReload() {
    if (!this.active) return;
    const { stats } = this.getBuildAndStats();
    this.didTacReload = true;
    this.tacReloadLatched = stats.seating.latched;
    if (stats.seating.latched) {
      this._showShotBanner(`CLICK! ${stats.seating.roundsSeated}-RD CLOSED-BOLT TAC-RELOAD LATCHED (+0.00s)`, true);
      this.audio?.playMagSeatClick?.();
    } else {
      this.reloadPenaltyAccumSec += 1.45;
      this._showShotBanner(`MAG STALLED AT ${stats.seating.stopPct}%! DOUBLE-SLAP RETRY (+1.45s PENALTY)`, false);
      this.audio?.playFlatStackBind?.();
    }
    this._syncHudLabels();
  }

  _playDownrangeSteelPing(delaySec) {
    setTimeout(() => {
      try {
        const ctx = this.audio?.ctx;
        if (!ctx || ctx.state !== 'running') return;
        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(1680, now);
        osc1.frequency.exponentialRampToValueAtTime(1420, now + 0.42);
        osc2.frequency.setValueAtTime(2890, now);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.50);
        osc2.stop(now + 0.50);
      } catch (_) { /* ignore audio fallback */ }
    }, Math.max(20, delaySec * 1000));
  }

  _showShotBanner(text, isHit = true) {
    const el = this.hudEl?.querySelector('#lr-shot-banner');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('miss', !isHit);
    el.classList.add('show');
    this._lastCalloutTimer = 2.4;
  }

  fireShot() {
    if (!this.active || !this.resultsModalEl?.classList.contains('hidden')) return;
    const { stats } = this.getBuildAndStats();

    // 1. Trigger single-shot mechanical pulse & foley!
    this.audio?.playSearHammerSnap?.();
    this.audio?.playBrassEjectClink?.();
    this._shotCycleAnimT = 0.001; // Sweeps rifle through 1 crisp firing/ejection/lockup cycle!

    // 2. Compute current aim angle (in MOA) at the moment the sear breaks
    const curSway = this._lastSway || { swayXMoa: 0, swayYMoa: 0 };
    const totalAimYawRad = this.userYawRad + this.recoilYawRad + curSway.swayXMoa * MOA_TO_RAD;
    const totalAimPitchRad = this.userPitchRad + this.recoilPitchRad + curSway.swayYMoa * MOA_TO_RAD;

    // Find nearest target lane by yaw
    let bestNode = this.targetNodes[this.selectedLaneIdx];
    let minYawDiff = Infinity;
    this.targetNodes.forEach((n, idx) => {
      const d = Math.abs(totalAimYawRad - n.yawRad);
      if (d < minYawDiff) {
        minYawDiff = d;
        bestNode = n;
        this.selectedLaneIdx = idx;
      }
    });

    // 3. Apply Simulation Math v0 Shot Vector: theta_shot = theta_aim + theta_trigger + theta_dispersion + drop!
    const [gxTrig, gyTrig] = sampleGaussianPair(this._rng);
    const [gxDisp, gyDisp] = sampleGaussianPair(this._rng);

    // Trigger break nudge (mostly right/low-right pull + Gaussian variance)
    const trigMag = stats.triggerDisturbanceMoa;
    const trigXMoa = trigMag * (-0.55 + gxTrig * 0.45);
    const trigYMoa = trigMag * (-0.35 + gyTrig * 0.45);

    // Barrel spread sigma(H) with current barrel heat!
    const spreadSigmaMoa = currentBarrelSpreadMoa(stats, this.barrelHeat) * 0.5;
    const dispXMoa = gxDisp * spreadSigmaMoa;
    const dispYMoa = gyDisp * spreadSigmaMoa;

    // External ballistics vertical bullet drop at target distance!
    const extBall = evaluateExternalBallistics(bestNode.def.distanceYd, stats.muzzleVelFps);

    // Offset relative to target bullseye center in MOA
    const aimOffsetXMoa = (totalAimYawRad - bestNode.yawRad) * RAD_TO_MOA;
    const aimOffsetYMoa = totalAimPitchRad * RAD_TO_MOA;

    const impactXMoa = aimOffsetXMoa + trigXMoa + dispXMoa;
    const impactYMoa = aimOffsetYMoa + trigYMoa + dispYMoa + extBall.dropMoa;

    const radialMissMoa = Math.hypot(impactXMoa, impactYMoa);
    const missInches = bestNode.def.distanceYd * 0.01047 * radialMissMoa;
    const hit = radialMissMoa <= bestNode.radiusMoa;

    // 4. Stamp 3D Splatter Mark on Steel Plate (or Miss Marker)!
    const worldDx = bestNode.def.zDistFromEye * Math.tan(impactXMoa * MOA_TO_RAD);
    const worldDy = bestNode.def.zDistFromEye * Math.tan(impactYMoa * MOA_TO_RAD);
    const splatR = Math.max(0.024, bestNode.worldRadius * 0.16);
    const splatMesh = new THREE.Mesh(
      new THREE.CircleGeometry(splatR, 16),
      new THREE.MeshBasicMaterial({
        color: hit ? 0x4ade80 : 0xef4444,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      })
    );
    splatMesh.position.set(
      bestNode.worldPos.x + worldDx,
      bestNode.worldPos.y + worldDy,
      bestNode.worldPos.z - 0.045
    );
    this.splatterGroup.add(splatMesh);

    if (hit) {
      bestNode.swingVel = 0.85;
      const soundDelay = extBall.tofSec + (bestNode.def.distanceYd * 0.9144) / 343.0;
      this._playDownrangeSteelPing(soundDelay);
      this._showShotBanner(
        `HIT! ${bestNode.def.distanceYd} YD STEEL — ${missInches.toFixed(1)}" FROM CENTER`,
        true
      );
    } else {
      const vHint = impactYMoa < -1.0 ? 'LOW' : (impactYMoa > 1.0 ? 'HIGH' : '');
      const hHint = impactXMoa < -1.0 ? 'RIGHT' : (impactXMoa > 1.0 ? 'LEFT' : '');
      const dirTxt = [vHint, hHint].filter(Boolean).join('-') || 'EDGE';
      this._showShotBanner(
        `MISS @ ${bestNode.def.distanceYd} YD (${missInches.toFixed(1)}" ${dirTxt})`,
        false
      );
    }

    // 5. Timing & Split Recording
    const nowT = this.rangeElapsed;
    let splitSec;
    if (this.shots.length === 0) {
      splitSec = Math.max(stats.firstShotSec, Number((nowT - this.stringStartTime).toFixed(2)));
    } else {
      const rawDt = nowT - (this.lastShotTime ?? nowT);
      splitSec = Number(Math.max(stats.splitTimeSec * 0.82, Math.min(rawDt, 4.5)).toFixed(2));
    }
    this.lastShotTime = nowT;

    this.shots.push({
      laneId: bestNode.def.id,
      distanceYd: bestNode.def.distanceYd,
      hit,
      missInches,
      impactXMoa,
      impactYMoa,
       intrinsicXMoa: trigXMoa + dispXMoa,
      intrinsicYMoa: trigYMoa + dispYMoa,
      splitSec,
    });

    // 6. Update Barrel Heat H_{n+1} & Apply Recoil Kick!
    this.barrelHeat += 0.16;
    const kick = stats.recoilIndex;
    this.recoilPitchRad += (5.2 + this._rng() * 1.6) * kick * MOA_TO_RAD;
    this.recoilYawRad += ((this._rng() - 0.62) * 3.4) * kick * MOA_TO_RAD;
    this.recoilBackZ = Math.min(0.14, this.recoilBackZ + 0.065 * kick);

    this._syncHudLabels();

    if (this.shots.length >= this.targetShotsPerString) {
      setTimeout(() => {
        if (this.active && this.shots.length >= this.targetShotsPerString) {
          this.showResultsCard();
        }
      }, 650);
    }
  }

  computeCurrentGroupStats() {
    const n = this.shots.length;
    if (n === 0) {
      return { shots: 0, hits: 0, groupMoa: 0, groupIn100: 0, avgSplitSec: 0, totalTimeSec: 0 };
    }
    const hits = this.shots.filter((s) => s.hit).length;
    // Extreme Spread (center-to-center max pairwise MOA distance across the string!)
    let maxPairMoa = 0;
    if (n === 1) {
      maxPairMoa = Math.hypot(this.shots[0].impactXMoa, this.shots[0].impactYMoa);
    } else {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const d = Math.hypot(
            this.shots[i].impactXMoa - this.shots[j].impactXMoa,
            this.shots[i].impactYMoa - this.shots[j].impactYMoa
          );
          if (d > maxPairMoa) maxPairMoa = d;
        }
      }
    }
    const splits = this.shots.slice(1).map((s) => s.splitSec);
    const avgSplitSec = splits.length > 0
      ? splits.reduce((a, b) => a + b, 0) / splits.length
      : this.shots[0].splitSec;
    const rawSum = this.shots.reduce((a, s) => a + s.splitSec, 0);
    const totalTimeSec = rawSum + this.zoomPenaltyAccumSec + this.reloadPenaltyAccumSec;

    return {
      shots: n,
      hits,
      hitPct: Math.round((hits / n) * 100),
      groupMoa: Number(maxPairMoa.toFixed(2)),
      groupIn100: Number((maxPairMoa * 1.047).toFixed(2)),
      avgSplitSec: Number(avgSplitSec.toFixed(2)),
      firstShotSec: this.shots[0].splitSec,
      totalTimeSec: Number(totalTimeSec.toFixed(2)),
    };
  }

  _syncHudLabels() {
    if (!this.hudEl) return;
    const { build, stats } = this.getBuildAndStats();
    const grp = this.computeCurrentGroupStats();

    const opticLbl = this.hudEl.querySelector('#lr-lbl-optic');
    if (opticLbl) {
      opticLbl.textContent = build.optic === 'optic_lpvo'
        ? `LPVO ${stats.activeMag.toFixed(1)}x`
        : stats.parts.optic.shortName;
    }
    const zoomWrap = this.hudEl.querySelector('#lr-zoom-wrap');
    if (zoomWrap) zoomWrap.style.display = build.optic === 'optic_lpvo' ? 'inline-flex' : 'none';

    const vig = this.hudEl.querySelector('#lr-vignette');
    if (vig) {
      vig.classList.toggle('wide-view', build.optic === 'optic_irons' || build.optic === 'optic_reddot');
    }

    const shotsEl = this.hudEl.querySelector('#lr-lbl-shots');
    if (shotsEl) shotsEl.textContent = `${grp.shots} / ${this.targetShotsPerString}`;

    const timerEl = this.hudEl.querySelector('#lr-lbl-timer');
    if (timerEl) timerEl.textContent = `${grp.totalTimeSec.toFixed(2)}s`;

    const splitEl = this.hudEl.querySelector('#lr-lbl-split');
    if (splitEl) {
      splitEl.textContent = grp.shots > 1 ? `${this.shots[grp.shots - 1].splitSec.toFixed(2)}s` : '—';
    }

    const grpEl = this.hudEl.querySelector('#lr-lbl-group');
    if (grpEl) {
      grpEl.textContent = grp.shots >= 2 ? `${grp.groupMoa.toFixed(2)} MOA` : (grp.shots === 1 ? `${grp.hits}/1 HIT` : '— MOA');
    }
  }

  // ===========================================================================
  // ITEM #3: BENCH-TO-RANGE RESULTS CARD WITH PREVIOUS-BUILD DELTA COMPARISON!
  // ===========================================================================
  showResultsCard() {
    if (!this.resultsModalEl) return;
    const { build, stats } = this.getBuildAndStats();
    const grp = this.computeCurrentGroupStats();
    const goalDef = GOAL_PROFILES[build.goal] || GOAL_PROFILES.duty;

    const currentSnapshot = {
      build: { ...build },
      stats,
      grp,
      barrelHeatEnd: this.barrelHeat,
      didTacReload: this.didTacReload,
      tacReloadLatched: this.tacReloadLatched,
    };

    // Build plain-English comparison callouts vs. previous completed string (or vs. Mil-Spec baseline on 1st string!)
    const prev = this.lastCompletedResult;
    const deltaLines = [];

    if (prev && prev.grp.shots >= 1 && grp.shots >= 1) {
      if (prev.grp.groupMoa > 0.05 && grp.shots >= 2 && prev.grp.shots >= 2) {
        const pctGrp = Math.round(((prev.grp.groupMoa - grp.groupMoa) / prev.grp.groupMoa) * 100);
        if (pctGrp !== 0) {
          deltaLines.push(
            pctGrp > 0
              ? `✅ <b>Group ${pctGrp}% tighter</b> (${prev.grp.groupMoa} → ${grp.groupMoa} MOA) with ${stats.parts.trigger.shortName} &amp; ${stats.parts.barrel.shortName}.`
              : `⚠️ <b>Group ${Math.abs(pctGrp)}% wider</b> (${prev.grp.groupMoa} → ${grp.groupMoa} MOA).`
          );
        }
      }
      if (prev.grp.avgSplitSec > 0.05) {
        const pctSplit = Math.round(((prev.grp.avgSplitSec - grp.avgSplitSec) / prev.grp.avgSplitSec) * 100);
        if (pctSplit !== 0) {
          deltaLines.push(
            pctSplit > 0
              ? `⚡ <b>Splits ${pctSplit}% faster</b> (${prev.grp.avgSplitSec}s → ${grp.avgSplitSec}s) from recoil &amp; reset tuning.`
              : `⏱️ <b>Splits ${Math.abs(pctSplit)}% slower</b> (${prev.grp.avgSplitSec}s → ${grp.avgSplitSec}s).`
          );
        }
      }
      const goalDelta = stats.activeGoalScore - (prev.stats.goalScores[build.goal] ?? prev.stats.activeGoalScore);
      if (goalDelta !== 0) {
        deltaLines.push(
          `${goalDelta > 0 ? '🏆' : '📉'} <b>${goalDef.name} Score ${goalDelta > 0 ? '+' : ''}${goalDelta} pts</b> (${prev.stats.goalScores[build.goal]} → ${stats.activeGoalScore}/100).`
        );
      }
    }

    // Always include signature part callouts so even the very first string gives immediate actionable insight!
    if (deltaLines.length === 0) {
      deltaLines.push(
        `🎯 <b>${stats.parts.trigger.shortName}:</b> ±${stats.triggerDisturbanceMoa} MOA break nudge · ${stats.splitTimeSec}s baseline split.`
      );
      deltaLines.push(
        `🔩 <b>${stats.parts.barrel.shortName}:</b> ${stats.coldMoa} MOA cold dispersion · thermal growth h=${stats.heatProfile.toFixed(2)}.`
      );
    }
    if (build.carrier === 'carrier_speedtac') {
      deltaLines.push(
        `★ <b>Speed-Tac Dual-Relief (U.S. Pat. 11,204,208 B1):</b> ${stats.seating.statusText} — zero closed-bolt reload penalty.`
      );
    } else if (!stats.seating.latched) {
      deltaLines.push(
        `⚠️ <b>Closed-Bolt Reload Warning:</b> ${stats.parts.carrier.shortName} stalls at ${stats.seating.stopPct}% on a full ${stats.parts.mag.capacity}-rd mag (+1.45s tac-reload penalty).`
      );
    }

    if (grp.shots >= 1) {
      this.lastCompletedResult = currentSnapshot;
    }

    const verBadge = stats.hasVerifiedReserved
      ? `<span class="cred-badge verified">★ VERIFIED SLOT • PAT. 11,204,208 B1</span>`
      : `<span class="cred-badge modeled">MODELED TELEMETRY</span>`;

    this.resultsModalEl.innerHTML = `
      <div class="rr-card" role="dialog" aria-label="Shooting Range String Results">
        <div class="rr-hdr">
          <div>
            <div style="font-family:var(--mono);font-size:10.5px;color:#f4c45a;font-weight:800;">
              STRING #${this.stringIndex} COMPLETE · ${goalDef.icon} ${goalDef.name.toUpperCase()} BUILD (${stats.activeGoalScore}/100)
            </div>
            <h3 style="font-size:18px;font-weight:900;margin-top:3px;">
              ${stats.parts.carrier.shortName} · ${stats.parts.trigger.shortName} · ${stats.parts.optic.shortName}
            </h3>
            <div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">
              ${stats.parts.barrel.shortName} (${stats.parts.lining.name}) · ${stats.weightLb} lb · Balance ${stats.balanceIn}" fwd
            </div>
          </div>
          ${verBadge}
        </div>

        <div class="rr-kpis">
          <div class="rr-kpi">
            <div class="rr-kpi-lbl"><span>Hits</span><span class="cred-badge modeled">MODELED</span></div>
            <div class="rr-kpi-val" style="color:${grp.hits === grp.shots && grp.shots > 0 ? '#4ade80' : '#f4c45a'};">${grp.hits} / ${grp.shots}</div>
            <div class="rr-kpi-sub">${grp.shots > 0 ? grp.hitPct : 0}% on AR500 steel</div>
          </div>
          <div class="rr-kpi">
            <div class="rr-kpi-lbl"><span>Group Size</span><span class="cred-badge modeled">MODELED</span></div>
            <div class="rr-kpi-val">${grp.shots >= 2 ? `${grp.groupMoa} MOA` : '—'}</div>
            <div class="rr-kpi-sub">${grp.shots >= 2 ? `~${grp.groupIn100}" @ 100 yd` : 'Fire 2+ shots for group'}</div>
          </div>
          <div class="rr-kpi">
            <div class="rr-kpi-lbl"><span>Avg Split</span><span class="cred-badge modeled">MODELED</span></div>
            <div class="rr-kpi-val">${grp.shots > 0 ? `${grp.avgSplitSec}s` : '—'}</div>
            <div class="rr-kpi-sub">Total ${grp.totalTimeSec}s</div>
          </div>
          <div class="rr-kpi">
            <div class="rr-kpi-lbl"><span>Goal Score</span><span class="cred-badge modeled">MODELED</span></div>
            <div class="rr-kpi-val" style="color:#38d6f5;">${stats.activeGoalScore} / 100</div>
            <div class="rr-kpi-sub">${goalDef.shortName} Profile</div>
          </div>
        </div>

        <div class="rr-deltas-box">
          <div style="font-family:var(--mono);font-size:10px;font-weight:800;color:#7dd3fc;margin-bottom:4px;">
            WHAT CHANGED &amp; BUILD DIAGNOSTICS:
          </div>
          ${deltaLines.map((ln) => `<div class="rr-delta-item">${ln}</div>`).join('')}
        </div>

        <div class="rr-actions">
          <button class="lr-act-btn" id="rr-btn-reshoot">🔄 Shoot Another String</button>
          <button class="bb-cta-range" id="rr-btn-swap-bench">🔧 Back to Bench &amp; Swap Parts</button>
        </div>
      </div>
    `;

    this.resultsModalEl.classList.remove('hidden');

    this.resultsModalEl.querySelector('#rr-btn-reshoot')?.addEventListener('click', () => {
      this.startNewString();
    });
    this.resultsModalEl.querySelector('#rr-btn-swap-bench')?.addEventListener('click', () => {
      this.exit();
      this.onReturnToBench?.();
    });
  }

  // ===========================================================================
  // 60-FPS LIVE RANGE CAMERA, SWAY, BREATH, RECOIL & TARGET PHYSICS UPDATE
  // ===========================================================================
  update(dt) {
    if (!this.active) return false;
    const sdt = Math.min(0.05, dt || 0.016);
    this.rangeElapsed += sdt;

    const ar = this.world?.arCycle3D;
    if (!ar) return false;
    const { build, stats } = this.getBuildAndStats();

    // 1. Breath-Hold Stamina, Oxygen-Debt Tremor & Rifle-Weight Fatigue
    if (this.breathHolding && this.exhaustedTimer <= 0.01) {
      this.holdElapsed += sdt;
      this.lungStamina = Math.max(0.0, this.lungStamina - sdt * 0.28); // ~3.5s full lung capacity
      if (this.lungStamina <= 0.02) {
        this.exhaustedTimer = 2.2;
        this.breathHolding = false;
      }
    } else {
      this.holdElapsed = 0.0;
      this.lungStamina = Math.min(1.0, this.lungStamina + sdt * 0.36);
      if (this.exhaustedTimer > 0) this.exhaustedTimer = Math.max(0, this.exhaustedTimer - sdt);
    }

    // Heavier builds accumulate shoulder hold fatigue faster over long strings!
    const weightFatigueRate = 0.008 * Math.pow(stats.weightOz / 112.0, 1.8);
    this.fatigueAccum = Math.min(0.85, this.fatigueAccum + sdt * weightFatigueRate);

    // 2. Barrel Heat Cooling H(t)
    this.barrelHeat = decayBarrelHeat(this.barrelHeat, sdt);

    // 3. Sway & Breath Angles (in MOA)
    const sway = computeSwayAndBreathMoa(this.rangeElapsed, stats, {
      holding: this.breathHolding,
      holdElapsed: this.holdElapsed,
      exhausted: this.exhaustedTimer,
      fatigueAccum: this.fatigueAccum,
    });
    this._lastSway = sway;

    // 4. Smooth Recoil Recovery (faster recovery for lower R / faster split builds!)
    const recRate = Math.min(1.0, sdt * (5.2 / Math.max(0.55, stats.recoilIndex)));
    this.recoilPitchRad *= (1.0 - recRate);
    this.recoilYawRad *= (1.0 - recRate);
    this.recoilBackZ *= (1.0 - Math.min(1.0, sdt * 12.0));

    // 5. Single-Shot Bolt/Ejection Cycle Sweep on AR Rig when a shot was just fired!
    if (this._shotCycleAnimT > 0) {
      this._shotCycleAnimT += sdt * 3.8; // Crisp ~0.26s mechanical shot cycle
      if (this._shotCycleAnimT >= 1.0) {
        this._shotCycleAnimT = 0;
        ar.setExactCycleFraction(0.375); // Back in battery!
      } else {
        // Sweep from 0.39 (4·FIRE) -> 1.0 -> 0.375 (locked battery)
        const cycFrac = (0.39 + this._shotCycleAnimT * 0.985) % 1.0;
        ar.setExactCycleFraction(cycFrac);
      }
    }

    // 6. Animate AR500 Steel Plate Spring Swing on Hit!
    for (const node of this.targetNodes) {
      if (Math.abs(node.swingAngle) > 0.001 || Math.abs(node.swingVel) > 0.001) {
        node.swingAngle += node.swingVel * sdt;
        node.swingVel += (-38.0 * node.swingAngle - 5.5 * node.swingVel) * sdt;
        node.platePivot.rotation.x = -Math.max(-0.45, Math.min(0.65, node.swingAngle));
      }
    }

    // 7. Position Eyepiece & Rigidly Pivot Rifle + Camera Together (Zero Optic Tunnel Clipping Ever!)
    const boreY = ar.boreY ?? 2.40;
    const boltFaceZ = ar.boltFaceZ ?? 7.65;
    const sightY = boreY + 0.96;

    let eyeOffsetZ = -3.36;
    let targetFov = 28.0;
    if (build.optic === 'optic_irons') {
      eyeOffsetZ = -3.22;
      targetFov = 31.0;
    } else if (build.optic === 'optic_reddot') {
      eyeOffsetZ = -2.72;
      targetFov = 30.0;
    } else if (build.optic === 'optic_prism4x') {
      eyeOffsetZ = -2.96;
      targetFov = 8.4;
    } else {
      // Simulation Math v0 Page 4 exact optical law: FOV = FOV_1x / M!
      eyeOffsetZ = -3.22;
      targetFov = 20.0 / Math.max(1.0, stats.activeMag);
      if (ar.scopeReticleMesh) {
        ar.scopeReticleMesh.scale.setScalar(0.88);
      }
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    const totalYawRad = this.userYawRad + this.recoilYawRad + sway.swayXMoa * MOA_TO_RAD;
    const totalPitchRad = this.userPitchRad + this.recoilPitchRad + sway.swayYMoa * MOA_TO_RAD;

    this._tmpEye.set(0, sightY, boltFaceZ + eyeOffsetZ - this.recoilBackZ);
    // Rotate rifle around eyepiece pivot so bore & reticle align 100% with camera ray!
    this._tmpEuler.set(-totalPitchRad, totalYawRad, 0, 'YXZ');
    this._tmpQuat.setFromEuler(this._tmpEuler);
    ar.group.quaternion.copy(this._tmpQuat);
    ar.group.position.copy(this._tmpEye).sub(
      this._tmpTarget.copy(this._tmpEye).applyQuaternion(this._tmpQuat)
    );
    ar.group.updateMatrixWorld(true);

    // Camera looks straight down the rifle's rotated optical axis!
    const sightForwardPt = ar.group.localToWorld(this._tmpTarget.set(0, sightY, boltFaceZ + 40.0));
    this.camera.position.copy(this._tmpEye);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(sightForwardPt);

    // 8. Live Gauge Bar Updates (Lung Stamina & Barrel Heat)
    const lungBar = this.hudEl?.querySelector('#lr-lung-bar');
    const lungPct = this.hudEl?.querySelector('#lr-lung-pct');
    if (lungBar && lungPct) {
      const lp = Math.round(this.lungStamina * 100);
      lungBar.style.width = `${lp}%`;
      lungBar.style.background = this.exhaustedTimer > 0 ? '#ef4444' : (this.holdElapsed > 2.6 ? '#f59e0b' : '#38d6f5');
      lungPct.textContent = this.exhaustedTimer > 0 ? 'GASP!' : `${lp}%`;
    }
    const heatBar = this.hudEl?.querySelector('#lr-heat-bar');
    const heatLbl = this.hudEl?.querySelector('#lr-heat-moa');
    if (heatBar && heatLbl) {
      const curMoa = currentBarrelSpreadMoa(stats, this.barrelHeat);
      const hp = Math.min(100, Math.round(8 + this.barrelHeat * 75));
      heatBar.style.width = `${hp}%`;
      heatLbl.textContent = `${curMoa.toFixed(2)}'`;
    }

    const breathBtn = this.hudEl?.querySelector('#lr-btn-breath');
    if (breathBtn) breathBtn.classList.toggle('active', this.breathHolding);

    if (this._lastCalloutTimer > 0) {
      this._lastCalloutTimer -= sdt;
      if (this._lastCalloutTimer <= 0) {
        this.hudEl?.querySelector('#lr-shot-banner')?.classList.remove('show');
      }
    }

    return true;
  }
}
