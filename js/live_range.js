// Speed-Tac Live Downrange Ballistic Shooting Range & Results Loop (live_range.js)
// Implements Items #2 & #3 + Simulation Math v0 (Pages 3–8):
//   - Downrange 3D Ballistic Corridor with AR500 steel targets at 25, 100 & 300 yards (exact MOA subtensions!)
//   - Optic-driven eyepiece view: Iron Sights (1x), Micro Red Dot (1x), Fixed 4x Prism (4x), LPVO (1x–8x zoomable)
//   - Natural multi-sine + 4.6s respiratory sway, Hold-Shift breath-hold (62% steady for 3.0s -> oxygen-debt tremor + Lung Meter)
//   - Click/Space to fire: trigger-break disturbance, barrel heat dispersion sigma(H), 5.56 drop, recoil kick, 3D steel splatter marks,
//     speed-of-sound delayed AR500 steel PING, shot timer, MOA group calculation & Bench-to-Range Results Card with build-vs-build deltas!

import * as THREE from '../vendor/three.module.js';
// All shot, sway, heat, ballistics, split and comparison math lives in the pure engine (js/engine/).
// This controller owns only the camera, 3D corridor, DOM and audio.
import {
  GOAL_PROFILES,
  TARGET_LANES as ENGINE_LANES,
  RANGE,
  hashBuildSeed,
  createSeededRng,
  computeSwayAndBreathMoa,
  decayBarrelHeat,
  addShotHeat,
  resolveShot,
  recordSplit,
  summarizeString,
  compareStrings,
  resolveTacReload,
  plateRadiusMoa,
  currentBarrelSpreadMoa,
  viewFovDeg,
  pixelsPerMoa,
  reticleSpec,
  ZERO,
} from './engine/index.js';
import { ZeroRangeUI } from './range/zero_range_ui.js';

const MOA_TO_RAD = (Math.PI / 180) / 60; // 0.0002908882 rad per MOA
const RAD_TO_MOA = 1.0 / MOA_TO_RAD;

// 3D placement only. Distance and plate size come from the engine's TARGET_LANES.
const LANE_VISUALS = {
  yd25:  { zDistFromEye: 19.8,  yawDeg: 5.6 },   // Left bay (+X)
  yd100: { zDistFromEye: 54.0,  yawDeg: 0.0 },   // Center bay
  yd300: { zDistFromEye: 126.0, yawDeg: -5.6 },  // Right bay (-X)
};
const TARGET_LANES = ENGINE_LANES.map((lane) => ({ ...lane, ...LANE_VISUALS[lane.id] }));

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
  constructor({ scene, camera, world, audio = null, getBuildAndStats, onReturnToBench = null, onReturnToDoors = null, onZoomChange = null }) {
    this.scene = scene;
    this.camera = camera;
    this.world = world;
    this.audio = audio;
    this.getBuildAndStats = getBuildAndStats;
    this.onReturnToBench = onReturnToBench;
    this.onReturnToDoors = onReturnToDoors;
    this.onZoomChange = onZoomChange;

    this.active = false;
    this.targetShotsPerString = RANGE.shots_per_string;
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

    this.detailsOpen = false;
    this.showHeatGauge = true;
    this._aimMovedInString = false;
    this._triggerHeldDown = false;
    this._lastFirePointerDownTs = 0;

    this._injectStyles();
    this._build3DRangeCorridor();
    this._mountHudAndModal();
    // Zero Range (25 m group and zero). Owns its own target, cards and saved zeros.
    this.zeroUI = new ZeroRangeUI(this);
  }

  _isTouchUI() {
    if (typeof window === 'undefined') return false;
    return Boolean(
      this._sawTouchEvent ||
      window.matchMedia?.('(pointer: coarse)')?.matches ||
      (navigator.maxTouchPoints && navigator.maxTouchPoints > 0)
    );
  }

  _injectStyles() {
    if (document.getElementById('live-range-styles')) return;
    const st = document.createElement('style');
    st.id = 'live-range-styles';
    st.textContent = `
      body.range-mode-active #cinema-header,
      body.range-mode-active #cinema-try-card,
      body.range-mode-active #hud-top,
      body.range-mode-active #hud-bottom,
      body.range-mode-active #build-bench-dock,
      body.range-mode-active #marvel-deck,
      body.range-mode-active #joyride-dock {
        display: none !important;
      }

      #live-range-hud {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 44;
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
        background: radial-gradient(circle at 50%, transparent 56%, rgba(4, 7, 13, 0.42) 82%, rgba(3, 5, 10, 0.78) 100%);
      }

      /* P1: Thin Non-Overlapping Top Strip (never wraps into a tall oval!) */
      .lr-top-bar {
        position: absolute;
        top: 8px;
        left: 8px;
        right: 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
        background: rgba(8, 12, 20, 0.90);
        border: 1px solid rgba(56, 214, 245, 0.36);
        border-radius: 12px;
        padding: 5px 8px;
        backdrop-filter: blur(12px);
        pointer-events: auto;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
      }
      .lr-strip-lanes, .lr-strip-stats {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .lr-lane-btn {
        background: rgba(255, 255, 255, 0.07);
        border: 1px solid rgba(255, 255, 255, 0.18);
        color: #cbd5e1;
        border-radius: 9px;
        min-height: 44px;
        min-width: 46px;
        padding: 0 10px;
        font-family: var(--mono, monospace);
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .lr-lane-btn.active {
        background: rgba(244, 196, 90, 0.24);
        border-color: #f4c45a;
        color: #fef08a;
      }
      .lr-metric {
        font-family: var(--mono, monospace);
        font-size: 11px;
        color: #cbd5e1;
        padding: 2px 6px;
        white-space: nowrap;
      }
      .lr-metric b { color: #f8fafc; }

      /* Center Shot Hit/Miss Banner — tucked cleanly below top strip, well above plate! */
      #lr-shot-banner {
        position: absolute;
        top: 66px;
        left: 50%;
        transform: translateX(-50%);
        font-family: var(--mono, monospace);
        font-size: 12px;
        font-weight: 900;
        letter-spacing: 0.03em;
        padding: 5px 14px;
        border-radius: 999px;
        background: rgba(9, 14, 24, 0.92);
        border: 1px solid rgba(74, 222, 128, 0.6);
        color: #4ade80;
        opacity: 0;
        white-space: nowrap;
        max-width: calc(100vw - 24px);
        overflow: hidden;
        text-overflow: ellipsis;
        transition: opacity 0.16s ease;
        pointer-events: none;
      }
      #lr-shot-banner.show { opacity: 1; }
      #lr-shot-banner.miss { border-color: rgba(248, 113, 113, 0.65); color: #f87171; }

      /* Collapsible Details Popover (Closed by default so NOTHING ever covers the target!) */
      .lr-gauges {
        position: absolute;
        right: 10px;
        top: 64px;
        display: flex;
        flex-direction: column;
        gap: 9px;
        background: rgba(9, 13, 22, 0.95);
        border: 1px solid rgba(56, 214, 245, 0.35);
        border-radius: 12px;
        padding: 10px 12px;
        width: min(230px, calc(100vw - 20px));
        backdrop-filter: blur(12px);
        pointer-events: auto;
        z-index: 5;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.72);
      }
      .lr-gauges.hidden { display: none !important; }
      .lr-gauge-lbl {
        display: flex;
        justify-content: space-between;
        font-family: var(--mono, monospace);
        font-size: 10.5px;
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

      /* P1: Thumb-First Split Corner Controls (Left Thumb = Steady/Reload, Right Thumb = Zoom + Large 78px Fire!) */
      .lr-bottom-bar {
        position: absolute;
        left: 10px;
        right: 10px;
        bottom: 12px;
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 10px;
        pointer-events: none;
      }
      .lr-thumb-left, .lr-thumb-right {
        display: flex;
        align-items: flex-end;
        gap: 8px;
        pointer-events: auto;
      }
      .lr-thumb-right {
        flex-direction: column;
        align-items: flex-end;
      }
      .lr-breath-pad {
        width: 68px;
        height: 68px;
        min-width: 64px;
        min-height: 64px;
        border-radius: 50%;
        background: rgba(12, 20, 34, 0.90);
        border: 2px solid rgba(56, 214, 245, 0.55);
        color: #e0f2fe;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.65);
        user-select: none;
        -webkit-user-select: none;
      }
      .lr-breath-pad.active {
        background: rgba(56, 214, 245, 0.28);
        border-color: #38d6f5;
        box-shadow: 0 0 20px rgba(56, 214, 245, 0.45);
      }
      .lr-fire-btn {
        width: 80px;
        height: 80px;
        min-width: 72px;
        min-height: 72px;
        border-radius: 50%;
        background: radial-gradient(circle at 38% 32%, #f87171, #dc2626 58%, #991b1b 100%);
        color: #fff;
        border: 2.5px solid #fecaca;
        font-size: 13px;
        font-weight: 900;
        letter-spacing: 0.04em;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        box-shadow: 0 10px 28px rgba(220, 38, 38, 0.55);
        user-select: none;
        -webkit-user-select: none;
        transition: transform 0.06s ease;
      }
      .lr-fire-btn:active, .lr-fire-btn.pressed {
        transform: scale(0.93);
        background: radial-gradient(circle at 50% 50%, #ef4444, #7f1d1d);
      }
      .lr-act-btn {
        background: rgba(12, 18, 30, 0.90);
        border: 1px solid rgba(255, 255, 255, 0.20);
        color: #e2e8f0;
        border-radius: 10px;
        min-height: 44px;
        min-width: 44px;
        padding: 0 12px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
      }
      .lr-act-btn.active {
        border-color: #38d6f5;
        background: rgba(56, 214, 245, 0.20);
        color: #e0f2fe;
      }
      @media (max-width: 680px) {
        .lr-hide-xs { display: none !important; }
        .lr-top-bar { padding: 4px 6px; gap: 4px; }
        .lr-lane-btn { padding: 0 8px; font-size: 11px; min-width: 44px; }
        .lr-metric { font-size: 10.5px; padding: 2px 4px; }
        #lr-shot-banner { top: 158px; font-size: 11px; padding: 4px 11px; }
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
      // Drawn plate and scored plate are the same size: both come from the engine.
      const radiusMoa = plateRadiusMoa(lane);
      const worldRadius = lane.zDistFromEye * Math.tan(radiusMoa * MOA_TO_RAD);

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
        `${lane.plateRadiusIn * 2}" AR500 STEEL`,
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
        sign,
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
    // 1. Live Range HUD (P1: Thin non-overlapping top strip + collapsible details + thumb-first corner controls)
    const hud = document.createElement('div');
    hud.id = 'live-range-hud';
    hud.className = 'hidden';
    hud.innerHTML = `
      <div id="lr-vignette"></div>
      <canvas id="lr-reticle" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"></canvas>

      <div class="lr-top-bar" id="lr-top-bar">
        <div class="lr-strip-lanes">
          <button class="lr-lane-btn" data-lr-lane="0" id="lr-lane-0">25m</button>
          <button class="lr-lane-btn active" data-lr-lane="1" id="lr-lane-1">100m</button>
          <button class="lr-lane-btn" data-lr-lane="2" id="lr-lane-2">300m</button>
          <button class="lr-lane-btn" id="lr-btn-zero" title="Boresight, group and zero at 25 meters">Zero 25m</button>
        </div>
        <div class="lr-strip-stats">
          <span class="lr-metric">Shots <b id="lr-lbl-shots">0/5</b></span>
          <span class="lr-metric">Time <b id="lr-lbl-timer">0.00s</b></span>
          <span class="lr-metric">Last <b id="lr-lbl-last" style="color:#4ade80;">—</b></span>
          <span class="lr-metric lr-hide-xs">Optic <b id="lr-lbl-optic">LPVO 4.0x</b></span>
          <span class="lr-metric lr-hide-xs">Zero <b id="lr-lbl-zero">Factory</b></span>
          <button class="lr-act-btn" id="lr-btn-details" aria-expanded="false">Details &#9662;</button>
          <button class="lr-act-btn" id="lr-btn-doors" style="border-color:#f4c45a;color:#fef08a;">&times; Doors</button>
        </div>
      </div>

      <div id="lr-shot-banner">HIT! 100 YD</div>

      <div class="lr-gauges hidden" id="lr-details-drawer">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-family:var(--mono);font-size:10.5px;font-weight:800;color:#f4c45a;">RANGE DETAILS</span>
          <span class="lr-metric" style="padding:0;">Split <b id="lr-lbl-split">—</b> · <b id="lr-lbl-group" style="color:#4ade80;">— MOA</b></span>
        </div>
        <div>
          <div class="lr-gauge-lbl"><span id="lr-breath-lbl">🫁 Steady Hold</span><b id="lr-lung-pct">100%</b></div>
          <div class="lr-gauge-track"><div class="lr-gauge-fill" id="lr-lung-bar" style="width:100%;background:#38d6f5;"></div></div>
        </div>
        <div id="lr-heat-row">
          <div class="lr-gauge-lbl"><span>🔥 Barrel Heat σ(H)</span><b id="lr-heat-moa">1.55'</b></div>
          <div class="lr-gauge-track"><div class="lr-gauge-fill" id="lr-heat-bar" style="width:8%;background:linear-gradient(90deg,#22c55e,#f59e0b,#ef4444);"></div></div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="lr-act-btn active" id="lr-btn-toggle-heat" style="flex:1;font-size:10.5px;">Heat Bar: ON</button>
          <button class="lr-act-btn" id="lr-btn-bench" style="flex:1;font-size:10.5px;">🔧 Bench</button>
        </div>
        <div id="lr-help-copy" style="font-family:var(--mono);font-size:10px;color:#94a3b8;line-height:1.4;">
          Drag view to aim · Hold Steady, then press FIRE · Use reticle marks for distance
        </div>
      </div>

      <div class="lr-bottom-bar" id="lr-bottom-bar">
        <div class="lr-thumb-left">
          <button class="lr-breath-pad" id="lr-btn-breath" title="Hold to steady your breathing">
            <span style="font-size:16px;">🫁</span>
            <span id="lr-breath-btn-txt">STEADY</span>
          </button>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <button class="lr-act-btn" id="lr-btn-reload">🔋 Reload</button>
            <button class="lr-act-btn active" id="lr-btn-results">📊 Card</button>
          </div>
        </div>
        <div class="lr-thumb-right">
          <span id="lr-zoom-wrap" style="display:inline-flex;gap:6px;align-items:center;">
            <button class="lr-act-btn" data-lr-zoom="1">1x</button>
            <button class="lr-act-btn" data-lr-zoom="4">4x</button>
            <button class="lr-act-btn" data-lr-zoom="8">8x</button>
          </span>
          <button class="lr-fire-btn" id="lr-btn-fire">
            <span style="font-size:16px;">🔥</span>
            <span id="lr-fire-btn-txt">FIRE</span>
          </button>
        </div>
      </div>
    `;
    for (const barSel of ['#lr-top-bar', '#lr-details-drawer', '.lr-thumb-left', '.lr-thumb-right']) {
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
    this._applyInputDeviceCopy();
  }

  _applyInputDeviceCopy() {
    if (!this.hudEl) return;
    const touch = this._isTouchUI();
    const help = this.hudEl.querySelector('#lr-help-copy');
    if (help) {
      help.textContent = touch
        ? 'Drag anywhere to aim · Hold STEADY with left thumb · Press & release FIRE for trigger reset click'
        : 'Move aim to target · Click or Space to fire (release for sear reset click) · Hold Shift to steady · Scroll for zoom';
    }
    const breathLbl = this.hudEl.querySelector('#lr-breath-lbl');
    if (breathLbl) {
      breathLbl.textContent = touch ? '🫁 Steady Hold' : '🫁 Steady Hold [Shift]';
    }
  }

  _playTriggerResetClick() {
    try {
      navigator.vibrate?.(8);
      const ctx = this.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const oscHi = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      oscHi.type = 'sine';
      osc.frequency.setValueAtTime(2480, now);
      osc.frequency.exponentialRampToValueAtTime(1720, now + 0.024);
      oscHi.frequency.setValueAtTime(4150, now);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      osc.connect(gain);
      oscHi.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      oscHi.start(now);
      osc.stop(now + 0.030);
      oscHi.stop(now + 0.030);
    } catch (_) { /* optional reset audio */ }
  }

  _bindHudEvents() {
    this.hudEl.querySelectorAll('[data-lr-lane]').forEach((btn) => {
      btn.addEventListener('click', () => this.selectTargetLane(Number(btn.dataset.lrLane)));
    });
    this.hudEl.querySelector('#lr-btn-zero')?.addEventListener('click', () => this.zeroUI.open());

    const fireBtn = this.hudEl.querySelector('#lr-btn-fire');
    fireBtn?.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this._sawTouchEvent = true;
        this._applyInputDeviceCopy();
      }
      fireBtn.classList.add('pressed');
      this._triggerHeldDown = true;
      this._lastFirePointerDownTs = performance.now();
      this.fireShot();
    });
    fireBtn?.addEventListener('pointerup', () => {
      fireBtn.classList.remove('pressed');
      if (this._triggerHeldDown) {
        this._triggerHeldDown = false;
        this._playTriggerResetClick();
      }
    });
    fireBtn?.addEventListener('click', () => {
      // Fallback for keyboard / automated synthetic click without prior pointerdown
      if (performance.now() - this._lastFirePointerDownTs > 350) {
        this.fireShot();
      }
    });

    const breathBtn = this.hudEl.querySelector('#lr-btn-breath');
    breathBtn?.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this._sawTouchEvent = true;
        this._applyInputDeviceCopy();
      }
      this.breathHolding = true;
    });
    window.addEventListener('pointerup', () => {
      fireBtn?.classList.remove('pressed');
      if (this._triggerHeldDown) {
        this._triggerHeldDown = false;
        this._playTriggerResetClick();
      }
      if (this.breathHolding && !this._shiftKeyDown) this.breathHolding = false;
    });

    const detBtn = this.hudEl.querySelector('#lr-btn-details');
    const detDrawer = this.hudEl.querySelector('#lr-details-drawer');
    detBtn?.addEventListener('click', () => {
      this.detailsOpen = !this.detailsOpen;
      detDrawer?.classList.toggle('hidden', !this.detailsOpen);
      detBtn.classList.toggle('active', this.detailsOpen);
      detBtn.setAttribute('aria-expanded', String(this.detailsOpen));
    });

    const heatToggle = this.hudEl.querySelector('#lr-btn-toggle-heat');
    const heatRow = this.hudEl.querySelector('#lr-heat-row');
    heatToggle?.addEventListener('click', () => {
      this.showHeatGauge = !this.showHeatGauge;
      heatRow?.classList.toggle('hidden', !this.showHeatGauge);
      heatToggle.classList.toggle('active', this.showHeatGauge);
      heatToggle.textContent = this.showHeatGauge ? 'Heat Bar: ON' : 'Heat Bar: OFF';
    });

    this.hudEl.querySelector('#lr-btn-reload')?.addEventListener('click', () => this.performTacticalReload());

    this.hudEl.querySelectorAll('[data-lr-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => this.setOpticZoom(Number(btn.dataset.lrZoom)));
    });

    this.hudEl.querySelector('#lr-btn-results')?.addEventListener('click', () => this.showResultsCard());
    this.hudEl.querySelector('#lr-btn-bench')?.addEventListener('click', () => {
      this.exit();
      this.onReturnToBench?.();
    });
    this.hudEl.querySelector('#lr-btn-doors')?.addEventListener('click', () => {
      this.exit();
      if (this.onReturnToDoors) this.onReturnToDoors();
      else this.onReturnToBench?.();
    });
  }

  enter(laneIdx = null) {
    if (laneIdx !== null) this.selectedLaneIdx = THREE.MathUtils.clamp(laneIdx, 0, TARGET_LANES.length - 1);
    this.active = true;
    document.body.classList.add('range-mode-active');
    this._applyInputDeviceCopy();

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

    // Sight picture: the eye is behind the optic, so the rifle itself is not drawn. The reticle
    // is a 2D overlay sized in true MOA from the engine (see _drawReticle).
    if (this.world?.arCycle3D?.group) {
      this._savedRigVisible = this.world.arCycle3D.group.visible;
      this.world.arCycle3D.group.visible = false;
    }
    this._reticleKey = '';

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
    this.zeroUI?.leave();
    this.active = false;
    document.body.classList.remove('range-mode-active');
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.breathHolding = false;
    this._shiftKeyDown = false;

    // Restore rifle transform cleanly to studio origin!
    if (this.world?.arCycle3D?.group) {
      this.world.arCycle3D.group.position.set(0, 0, 0);
      this.world.arCycle3D.group.quaternion.identity();
      this.world.arCycle3D.group.visible = this._savedRigVisible !== false;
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
    this._aimMovedInString = false;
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
    this.zeroUI?.leave();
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

  handlePinchZoom(scaleRatio) {
    if (!this.active) return false;
    const { build, stats } = this.getBuildAndStats();
    if (build.optic === 'optic_lpvo' && Number.isFinite(scaleRatio) && scaleRatio > 0) {
      const next = THREE.MathUtils.clamp(stats.activeMag * scaleRatio, 1.0, 8.0);
      this.onZoomChange?.(next);
    }
    return true;
  }

  handlePointerAim(dxPx, dyPx, isTouch = false) {
    if (!this.active || this._cardOpen()) return;
    if (isTouch && !this._sawTouchEvent) {
      this._sawTouchEvent = true;
      this._applyInputDeviceCopy();
    }
    if (!this._aimMovedInString && Math.hypot(dxPx, dyPx) > 0.4) {
      this._aimMovedInString = true;
      if (this.shots.length === 0) {
        this.stringStartTime = this.rangeElapsed;
      }
    }
    const { stats } = this.getBuildAndStats();
    // Smooth relative angular drag scaled to current sight-picture magnification
    const ppm = pixelsPerMoa(window.innerHeight, viewFovDeg(stats));
    const sens = (MOA_TO_RAD / ppm) * (isTouch ? 0.68 : 0.5);
    this.userYawRad = THREE.MathUtils.clamp(this.userYawRad - dxPx * sens, -0.10, 0.10);
    this.userPitchRad = THREE.MathUtils.clamp(this.userPitchRad - dyPx * sens, -0.06, 0.06);
  }

  // True while a results card or a zero card is covering the range.
  _cardOpen() {
    return !this.resultsModalEl?.classList.contains('hidden') || (this.zeroUI && !this.zeroUI.modal.classList.contains('hidden'));
  }

  setShiftBreathHold(holding) {
    this._shiftKeyDown = Boolean(holding);
    this.breathHolding = this._shiftKeyDown;
  }

  performTacticalReload() {
    if (!this.active) return;
    const { stats } = this.getBuildAndStats();
    const reload = resolveTacReload(stats);
    this.didTacReload = true;
    this.tacReloadLatched = reload.latched;
    if (reload.latched) {
      this._showShotBanner(`CLICK! ${stats.seating.roundsSeated}-RD CLOSED-BOLT TAC-RELOAD LATCHED (+0.00s)`, true);
      this.audio?.playMagSeatClick?.();
    } else {
      this.reloadPenaltyAccumSec += reload.penaltySec;
      this._showShotBanner(`MAG STALLED AT ${reload.stopPct}%! DOUBLE-SLAP RETRY (+${reload.penaltySec.toFixed(2)}s PENALTY)`, false);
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
    if (!this.active || this._cardOpen()) return;
    const { stats } = this.getBuildAndStats();

    // 1. Trigger single-shot mechanical pulse & foley!
    this.audio?.playSearHammerSnap?.();
    this.audio?.playBrassEjectClink?.();
    this._shotCycleAnimT = 0.001; // Sweeps rifle through 1 crisp firing/ejection/lockup cycle!

    // 2. Compute current aim angle (in MOA) at the moment the sear breaks
    const curSway = this._lastSway || { swayXMoa: 0, swayYMoa: 0 };
    const totalAimYawRad = this.userYawRad + this.recoilYawRad + curSway.swayXMoa * MOA_TO_RAD;
    const totalAimPitchRad = this.userPitchRad + this.recoilPitchRad + curSway.swayYMoa * MOA_TO_RAD;

    // Zero Range shoots the 25 m paper; otherwise pick the nearest lane by yaw.
    let bestNode = this.targetNodes[this.selectedLaneIdx];
    const zeroing = Boolean(this.zeroUI?.active);
    if (zeroing) {
      bestNode = this.zeroUI.node;
    } else {
      let minYawDiff = Infinity;
      this.targetNodes.forEach((n, idx) => {
        const d = Math.abs(totalAimYawRad - n.yawRad);
        if (d < minYawDiff) {
          minYawDiff = d;
          bestNode = n;
          this.selectedLaneIdx = idx;
        }
      });
    }

    // 3. Resolve the shot in the engine: aim (player + sway + recoil) + trigger nudge + dispersion + drop.
    const shot = resolveShot({
      stats,
      lane: bestNode.def,
      aimOffsetXMoa: (totalAimYawRad - bestNode.yawRad) * RAD_TO_MOA,
      aimOffsetYMoa: totalAimPitchRad * RAD_TO_MOA,
      barrelHeat: this.barrelHeat,
      rng: this._rng,
      zeroShift: this.zeroUI.shiftFor(stats),   // the rifle's zero moves every shot
    });
    const { hit, impactXMoa, impactYMoa, missInches } = shot;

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

    if (zeroing) {
      this._showShotBanner(`ZERO GROUP · ROUND ${this.shots.length + 1} OF ${ZERO.rounds_per_group}`, true);
    } else if (hit) {
      bestNode.swingVel = 0.85;
      const soundDelay = shot.tofSec + (bestNode.def.distanceYd * 0.9144) / 343.0;
      this._playDownrangeSteelPing(soundDelay);
      this._showShotBanner(
        `HIT! ${bestNode.def.distanceYd}m STEEL — ${missInches.toFixed(1)}" FROM CENTER`,
        true
      );
    } else {
      const vHint = impactYMoa < -1.0 ? 'LOW' : (impactYMoa > 1.0 ? 'HIGH' : '');
      const hHint = impactXMoa < -1.0 ? 'RIGHT' : (impactXMoa > 1.0 ? 'LEFT' : '');
      const dirTxt = [vHint, hHint].filter(Boolean).join('-') || 'EDGE';
      this._showShotBanner(
        `MISS @ ${bestNode.def.distanceYd}m (${missInches.toFixed(1)}" ${dirTxt})`,
        false
      );
    }

    // 5. Timing: the player's real pace, floored by what the rifle can do (engine).
    const nowT = this.rangeElapsed;
    const sincePrev = this.shots.length === 0
      ? nowT - this.stringStartTime
      : nowT - (this.lastShotTime ?? nowT);
    const splitSec = recordSplit({ stats, shotIndex: this.shots.length, secondsSincePrev: sincePrev });
    this.lastShotTime = nowT;

    this.shots.push({ ...shot, splitSec });

    // 6. Update Barrel Heat H_{n+1} & Apply Recoil Kick!
    this.barrelHeat = addShotHeat(this.barrelHeat);
    const kick = stats.recoilIndex;
    this.recoilPitchRad += (5.2 + this._rng() * 1.6) * kick * MOA_TO_RAD;
    this.recoilYawRad += ((this._rng() - 0.62) * 3.4) * kick * MOA_TO_RAD;
    this.recoilBackZ = Math.min(0.14, this.recoilBackZ + 0.065 * kick);

    this._syncHudLabels();

    if (this.shots.length >= this.targetShotsPerString) {
      setTimeout(() => {
        if (this.active && this.shots.length >= this.targetShotsPerString) {
          if (this.zeroUI.active) this.zeroUI.showGroupCard();
          else this.showResultsCard();
        }
      }, 650);
    }
  }

  computeCurrentGroupStats() {
    return summarizeString({
      shots: this.shots,
      zoomPenaltySec: this.zoomPenaltyAccumSec,
      reloadPenaltySec: this.reloadPenaltyAccumSec,
    });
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
      // Magnified optics draw their own scope shadow on the reticle canvas.
      vig.classList.add('wide-view');
      vig.style.opacity = stats.activeMag > 1.05 ? '0' : '1';
    }

    const shotsEl = this.hudEl.querySelector('#lr-lbl-shots');
    if (shotsEl) shotsEl.textContent = `${grp.shots}/${this.targetShotsPerString}`;

    const timerEl = this.hudEl.querySelector('#lr-lbl-timer');
    if (timerEl) {
      const liveTime = grp.shots > 0
        ? grp.totalTimeSec
        : (this._aimMovedInString ? Math.max(0, this.rangeElapsed - this.stringStartTime) : 0);
      timerEl.textContent = `${liveTime.toFixed(2)}s`;
    }

    const lastEl = this.hudEl.querySelector('#lr-lbl-last');
    if (lastEl) {
      if (this.shots.length === 0) {
        lastEl.textContent = '—';
        lastEl.style.color = '#94a3b8';
      } else {
        const ls = this.shots[this.shots.length - 1];
        lastEl.textContent = ls.hit ? `HIT ${ls.missInches.toFixed(1)}"` : `MISS ${ls.missInches.toFixed(1)}"`;
        lastEl.style.color = ls.hit ? '#4ade80' : '#f87171';
      }
    }

    const splitEl = this.hudEl.querySelector('#lr-lbl-split');
    if (splitEl) {
      splitEl.textContent = grp.shots > 1 ? `${this.shots[grp.shots - 1].splitSec.toFixed(2)}s` : '—';
    }

    const zeroEl = this.hudEl.querySelector('#lr-lbl-zero');
    if (zeroEl) {
      zeroEl.textContent = this.zeroUI.statusText(stats);
      zeroEl.style.color = this.zeroUI.zeroFor(stats).confirmed ? '' : '#fca5a5';
    }

    const grpEl = this.hudEl.querySelector('#lr-lbl-group');
    if (grpEl) {
      grpEl.textContent = grp.shots >= 2 ? `${grp.groupMoa.toFixed(2)} MOA` : (grp.shots === 1 ? `${grp.hits}/1 HIT` : '— MOA');
    }
  }

  // ===========================================================================
  // SIGHT PICTURE: 2D reticle overlay drawn at true angular size (engine reticleSpec).
  // Redrawn only when the optic, zoom or viewport changes.
  // ===========================================================================
  _drawReticle(stats, fovDeg) {
    const cv = this.hudEl?.querySelector('#lr-reticle');
    if (!cv) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const schemeShiftY = this.zeroUI ? this.zeroUI.idealShiftY(stats) : 0;
    const key = `${stats.parts.optic.id}|${fovDeg.toFixed(3)}|${w}x${h}|${stats.muzzleVelFps}|${schemeShiftY.toFixed(2)}`;
    if (key === this._reticleKey) return;
    this._reticleKey = key;

    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const spec = reticleSpec(stats, schemeShiftY);
    const ppm = pixelsPerMoa(h, fovDeg);
    const cx = w / 2;
    const cy = h / 2;
    const px = (moa) => moa * ppm;
    const magnified = spec.kind === 'chevron' || spec.kind === 'ffp_cross';

    // Scope tube shadow for magnified optics; open view for irons and dots.
    if (magnified) {
      const r = h * 0.455;
      g.fillStyle = 'rgba(2, 4, 8, 0.97)';
      g.beginPath();
      g.rect(0, 0, w, h);
      g.arc(cx, cy, r, 0, Math.PI * 2, true);
      g.fill('evenodd');
      const edge = g.createRadialGradient(cx, cy, r * 0.90, cx, cy, r);
      edge.addColorStop(0, 'rgba(2,4,8,0)');
      edge.addColorStop(1, 'rgba(2,4,8,0.85)');
      g.fillStyle = edge;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    }

    const drawMarks = (color) => {
      g.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textBaseline = 'middle';
      for (const m of spec.marks) {
        const y = cy + px(m.belowAimMoa);
        const half = Math.max(7, px(1.2));
        g.strokeStyle = color;
        g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(cx - half, y); g.lineTo(cx + half, y); g.stroke();
        g.fillStyle = color;
        // Alternate sides so close marks do not overlap.
        const right = spec.marks.indexOf(m) % 2 === 0;
        g.textAlign = right ? 'left' : 'right';
        g.fillText(`${m.distanceYd}`, right ? cx + half + 5 : cx - half - 5, y);
      }
    };

    if (spec.kind === 'ffp_cross') {
      const reach = px(spec.hashEveryMoa * spec.hashCount);
      const gap = Math.max(5, px(1.0));
      g.strokeStyle = 'rgba(10, 12, 16, 0.92)';
      g.lineWidth = Math.max(1, px(0.12));
      g.beginPath();
      g.moveTo(cx - reach, cy); g.lineTo(cx - gap, cy);
      g.moveTo(cx + gap, cy); g.lineTo(cx + reach, cy);
      g.moveTo(cx, cy - reach); g.lineTo(cx, cy - gap);
      g.moveTo(cx, cy + gap); g.lineTo(cx, cy + reach);
      for (let i = 1; i <= spec.hashCount; i++) {
        const d = px(spec.hashEveryMoa * i);
        const t = Math.max(3, px(i % 5 === 0 ? 0.9 : 0.5));
        g.moveTo(cx - d, cy - t); g.lineTo(cx - d, cy + t);
        g.moveTo(cx + d, cy - t); g.lineTo(cx + d, cy + t);
        g.moveTo(cx - t, cy - d); g.lineTo(cx + t, cy - d);
        g.moveTo(cx - t, cy + d); g.lineTo(cx + t, cy + d);
      }
      g.stroke();
      // Heavy outer posts lead the eye to center.
      g.lineWidth = Math.max(3, px(0.6));
      g.beginPath();
      g.moveTo(0, cy); g.lineTo(cx - reach, cy);
      g.moveTo(cx + reach, cy); g.lineTo(w, cy);
      g.moveTo(cx, cy + reach); g.lineTo(cx, h);
      g.stroke();
      g.fillStyle = '#ef4444';
      g.beginPath(); g.arc(cx, cy, Math.max(1.6, px(spec.dotMoa / 2)), 0, Math.PI * 2); g.fill();
      drawMarks('#b91c1c');
    } else if (spec.kind === 'chevron') {
      const hw = px(spec.chevronHalfWidthMoa);
      g.strokeStyle = '#22c55e';
      g.shadowColor = 'rgba(34, 197, 94, 0.7)';
      g.shadowBlur = 5;
      g.lineWidth = Math.max(2, px(spec.strokeMoa));
      g.lineJoin = 'miter';
      g.beginPath();
      g.moveTo(cx - hw, cy + hw); g.lineTo(cx, cy); g.lineTo(cx + hw, cy + hw);
      g.stroke();
      g.shadowBlur = 0;
      // Thin stadia line under the chevron carries the hold marks.
      const lowest = Math.max(hw * 1.3, ...spec.marks.map((m) => px(m.belowAimMoa) + 8));
      g.strokeStyle = 'rgba(10, 12, 16, 0.9)';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cx, cy + hw * 1.15); g.lineTo(cx, cy + lowest + hw); g.stroke();
      drawMarks('#15803d');
    } else if (spec.kind === 'dot') {
      const win = Math.min(h * 0.44, px(spec.windowRadiusMoa));
      g.strokeStyle = 'rgba(8, 10, 14, 0.92)';
      g.lineWidth = Math.max(10, h * 0.022);
      g.beginPath(); g.arc(cx, cy, win, 0, Math.PI * 2); g.stroke();
      const r = Math.max(2.2, px(spec.dotMoa / 2));
      g.shadowColor = 'rgba(239, 68, 68, 0.95)';
      g.shadowBlur = 10;
      g.fillStyle = '#ff3b30';
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
    } else {
      // Iron sights: rear aperture ghost ring, front post with protective ears. Top of post = aim point.
      const ring = Math.min(h * 0.40, px(spec.apertureRadiusMoa));
      g.strokeStyle = 'rgba(6, 8, 12, 0.30)';
      g.lineWidth = Math.max(18, h * 0.035);
      g.beginPath(); g.arc(cx, cy, ring, 0, Math.PI * 2); g.stroke();
      const pw = Math.max(7, px(spec.postWidthMoa));
      g.fillStyle = 'rgba(8, 10, 14, 0.96)';
      g.fillRect(cx - pw / 2, cy, pw, ring * 0.92);
      const earX = pw * 3.2;
      g.lineWidth = Math.max(4, pw * 0.55);
      g.strokeStyle = 'rgba(8, 10, 14, 0.9)';
      g.beginPath();
      g.moveTo(cx - earX, cy + ring * 0.92); g.quadraticCurveTo(cx - earX * 1.25, cy + ring * 0.2, cx - earX * 0.8, cy - pw * 1.2);
      g.moveTo(cx + earX, cy + ring * 0.92); g.quadraticCurveTo(cx + earX * 1.25, cy + ring * 0.2, cx + earX * 0.8, cy - pw * 1.2);
      g.stroke();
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
      // Engine decides what is fair to compare: shot results only at the same single distance,
      // rifle capability (split floor, spread, goal score) always.
      const cmp = compareStrings(prev, currentSnapshot, build.goal);
      if (cmp.group && cmp.group.pctTighter !== 0) {
        deltaLines.push(
          cmp.group.pctTighter > 0
            ? `✅ <b>Group ${cmp.group.pctTighter}% tighter at ${cmp.group.distanceYd} yd</b> (${cmp.group.prev} → ${cmp.group.cur} MOA).`
            : `⚠️ <b>Group ${Math.abs(cmp.group.pctTighter)}% wider at ${cmp.group.distanceYd} yd</b> (${cmp.group.prev} → ${cmp.group.cur} MOA).`
        );
      }
      if (cmp.split && cmp.split.pctFaster !== 0) {
        deltaLines.push(
          cmp.split.pctFaster > 0
            ? `⚡ <b>Your splits ${cmp.split.pctFaster}% faster</b> (${cmp.split.prev}s → ${cmp.split.cur}s).`
            : `⏱️ <b>Your splits ${Math.abs(cmp.split.pctFaster)}% slower</b> (${cmp.split.prev}s → ${cmp.split.cur}s).`
        );
      }
      if (!cmp.sameDistance) {
        deltaLines.push(`ℹ️ Previous string was at a different distance, so groups and splits are not compared. Rifle capability below is.`);
      }
      if (cmp.modelSplit.pctFaster !== 0) {
        deltaLines.push(
          `🔧 <b>Rifle split floor ${cmp.modelSplit.pctFaster > 0 ? `${cmp.modelSplit.pctFaster}% faster` : `${Math.abs(cmp.modelSplit.pctFaster)}% slower`}</b> (${cmp.modelSplit.prev}s → ${cmp.modelSplit.cur}s recoil recovery &amp; reset).`
        );
      }
      if (cmp.modelSpread.pctTighter !== 0) {
        deltaLines.push(
          `🔧 <b>Rifle spread ${cmp.modelSpread.pctTighter > 0 ? `${cmp.modelSpread.pctTighter}% tighter` : `${Math.abs(cmp.modelSpread.pctTighter)}% wider`}</b> (${cmp.modelSpread.prev} → ${cmp.modelSpread.cur} MOA barrel + trigger).`
        );
      }
      if (cmp.goal.delta !== 0) {
        deltaLines.push(
          `${cmp.goal.delta > 0 ? '🏆' : '📉'} <b>${goalDef.name} Score ${cmp.goal.delta > 0 ? '+' : ''}${cmp.goal.delta} pts</b> (${cmp.goal.prev} → ${cmp.goal.cur}/100).`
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
    deltaLines.push(
      `🕒 <b>Cycle:</b> ${stats.cycle.cyclicRpm} RPM · brass at ${stats.cycle.ejectionClockText} (${stats.cycle.ejectionLabel.toLowerCase()}) · ${stats.parts.buffer.shortName} buffer, ${stats.parts.gasSystem.shortName.toLowerCase()}.`
    );
    deltaLines.push(`🎯 <b>Zero:</b> ${this.zeroUI.statusText(stats)}.${this.zeroUI.zeroFor(stats).confirmed ? '' : ' Shots are landing off your point of aim until you zero this optic.'}`);
    if (build.carrier === 'carrier_speedtac') {
      deltaLines.push(
        `★ <b>Speed-Tac Dual-Relief (U.S. Pat. 11,204,208 B1):</b> ${stats.seating.statusText} — zero closed-bolt reload penalty.`
      );
    } else if (!stats.seating.latched) {
      deltaLines.push(
        `⚠️ <b>Closed-Bolt Reload Warning:</b> ${stats.parts.carrier.shortName} stalls at ${stats.seating.stopPct}% on a full ${stats.parts.mag.capacity}-rd mag (+${RANGE.reload_stall_penalty_s.toFixed(2)}s tac-reload penalty).`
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
            <div class="rr-kpi-sub">${grp.shots >= 2 ? (grp.mixedDistance ? 'mixed distances' : `${grp.groupInches}" @ ${grp.distanceYd} yd`) : 'Fire 2+ shots for group'}</div>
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

    // Keep first-shot timer parked at 0.00s until the shooter actually moves aim or fires!
    if (!this._aimMovedInString && this.shots.length === 0) {
      this.stringStartTime = this.rangeElapsed;
    } else if (this.shots.length === 0) {
      const timerEl = this.hudEl?.querySelector('#lr-lbl-timer');
      if (timerEl) timerEl.textContent = `${Math.max(0, this.rangeElapsed - this.stringStartTime).toFixed(2)}s`;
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
      stanceMult: this.zeroUI.active ? ZERO.supported_sway_mult : 1.0, // prone supported on the zero range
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

    // Field of view comes from the engine: 1x base view divided by magnification.
    const eyeOffsetZ = -3.36; // same eye point the corridor and targets are built from
    const targetFov = viewFovDeg(stats);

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

    this._drawReticle(stats, targetFov);
    // Yardage signs help at 1x; under magnification they would fill the scope, so hide them.
    const showSigns = stats.activeMag < 2.5;
    for (const node of this.targetNodes) if (node.sign) node.sign.visible = showSigns;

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
