// Speed-Tac Live Downrange Ballistic Shooting Range & Results Loop (live_range.js)
// Implements Items #2 & #3 + Simulation Math v0 (Pages 3–8):
//   - Downrange 3D Ballistic Corridor with AR500 steel targets at 25, 100 & 300 yards (exact MOA subtensions!)
//   - Optic-driven eyepiece view: Iron Sights (1x), Micro Red Dot (1x), Fixed 4x Prism (4x), LPVO (1x–8x zoomable)
//   - Natural multi-sine + 4.6s respiratory sway, Hold-Shift breath-hold (62% steady for 3.0s -> oxygen-debt tremor + Lung Meter)
//   - Click/Space to fire: trigger-break disturbance, barrel heat dispersion sigma(H), 5.56 drop, recoil kick, 3D steel splatter marks,
//     speed-of-sound delayed AR500 steel PING, shot timer, MOA group calculation & Bench-to-Range Results Card with build-vs-build deltas!

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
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
  trajectoryPath,
  ZERO,
  STEEL_RUN,
  scoreSteelRun,
} from './engine/index.js';
import { ZeroRangeUI } from './range/zero_range_ui.js';

const STEEL_BEST_KEY = 'speedtac.steelRunBest.v1';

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
    this.rangeMode = 'steel_run'; // 'steel_run' (P6 Shoot default: 60s) | 'group_5' (5-shot precision string)
    this.targetShotsPerString = RANGE.shots_per_string;
    this.selectedLaneIdx = 1; // Default 100 YD center gong!
    this.magRoundsLeft = 30;
    this._steelRunFinished = false;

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
    this.shadesMode = 'off'; // 'off' | 'smoke' | 'amber'
    this.supportedPosition = false; // P7: Sandbag + Mag-Monopod Supported Position toggle
    this._aimMovedInString = false;
    this._triggerHeldDown = false;
    this._lastFirePointerDownTs = 0;
    this._prevTotalYaw = 0;
    this._prevTotalPitch = 0;
    this._eyeShadowX = 0;
    this._eyeShadowY = 0;
    this._eyeShadowTight = 0;
    this._lastShotReplay = null;
    this._bulletReplay = null; // { active, startMs, durMs, path, curvePts, bulletMesh, group, stats, node }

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
      /* P3: Iron Sights Depth-of-Field (sharp front post, slightly soft target) + Ballistic Eye-Pro Shades */
      body.range-irons-focus #viewport canvas {
        filter: blur(0.62px);
      }
      body.range-shades-smoke #viewport {
        filter: brightness(0.86) contrast(1.09) saturate(0.90);
      }
      body.range-shades-amber #viewport {
        filter: brightness(1.04) contrast(1.18) sepia(0.24) saturate(1.25);
      }
      #lr-shades-tint {
        position: absolute;
        inset: 0;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.18s ease, background 0.18s ease;
      }
      #lr-shades-tint.smoke {
        opacity: 1;
        background: linear-gradient(180deg, rgba(15, 23, 42, 0.24) 0%, rgba(15, 23, 42, 0.08) 60%, rgba(15, 23, 42, 0.14) 100%);
      }
      #lr-shades-tint.amber {
        opacity: 1;
        background: linear-gradient(180deg, rgba(245, 158, 11, 0.14) 0%, rgba(251, 191, 36, 0.08) 65%, rgba(217, 119, 6, 0.12) 100%);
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
        max-height: calc(100dvh - 20px);
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        box-sizing: border-box;
        background: rgba(11, 16, 26, 0.97);
        border: 1px solid rgba(244, 196, 90, 0.55);
        border-radius: 16px;
        padding: 18px 20px;
        color: #f8fafc;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.85);
        font-family: var(--sans, -apple-system, sans-serif);
      }
      .rr-hdr {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        padding-bottom: 10px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.10);
      }
      .rr-kpis {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
        margin-top: 12px;
      }
      @media (max-width: 680px) {
        #range-results-modal { padding: 10px; }
        .rr-card { padding: 13px 14px; }
        .rr-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 8px; }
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

    this._dustPuffs = [];
    this._brassCases = [];
    this.fxGroup = new THREE.Group();
    this.fxGroup.name = 'LiveRange_OutdoorFX';
    grp.add(this.fxGroup);

    // Build 25m, 100m & 300m AR500 Steel Target Stations with Exact MOA Subtension!
    // Procedural fallback renders on frame 0; sculpted range_targets_ar500.glb replaces it seamlessly at exact scored size.
    const standMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.75, fog: false });
    const ar500WhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x262c34, emissiveIntensity: 0.35, roughness: 0.52, metalness: 0.14, side: THREE.DoubleSide, fog: false });
    const ar500RimMat = new THREE.MeshBasicMaterial({ color: 0x334155, side: THREE.DoubleSide, fog: false });
    const bullMat = new THREE.MeshBasicMaterial({ color: 0xdc2626, side: THREE.DoubleSide, fog: false });

    for (const lane of TARGET_LANES) {
      const yawRad = THREE.MathUtils.degToRad(lane.yawDeg);
      const tz = eyeZ + lane.zDistFromEye;
      const tx = Math.sin(yawRad) * lane.zDistFromEye;

      // Drawn plate and scored plate are the exact same size: both come from the engine.
      const radiusMoa = plateRadiusMoa(lane);
      const worldRadius = lane.zDistFromEye * Math.tan(radiusMoa * MOA_TO_RAD);

      const tGrp = new THREE.Group();
      tGrp.position.set(tx, 0, tz);

      // Galvanized range post anchoring stand solidly into desert gravel
      const postH = Math.max(0.5, sightY - worldRadius * 0.95);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(worldRadius * 0.10, worldRadius * 0.13, postH, 10), standMat);
      post.position.y = postH * 0.5;
      tGrp.add(post);

      // Hinged AR500 Steel Plate Pivot (swings back on impact!)
      const platePivot = new THREE.Group();
      platePivot.position.set(0, sightY, 0);

      const procFallback = new THREE.Group();
      if (lane.shape === 'ipsc') {
        const torso = new THREE.Mesh(new THREE.BoxGeometry(worldRadius * 1.75, worldRadius * 2.1, 0.04), ar500WhiteMat.clone());
        const head = new THREE.Mesh(new THREE.BoxGeometry(worldRadius * 0.75, worldRadius * 0.75, 0.04), ar500WhiteMat.clone());
        head.position.y = worldRadius * 1.38;
        procFallback.add(torso, head);
      } else {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(worldRadius, worldRadius, 0.035, 32), ar500WhiteMat.clone());
        disc.rotation.x = Math.PI * 0.5;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(worldRadius, Math.max(0.008, worldRadius * 0.045), 8, 32), ar500RimMat);
        rim.position.z = -0.022;
        procFallback.add(disc, rim);
      }
      const centerDot = new THREE.Mesh(new THREE.CircleGeometry(worldRadius * 0.20, 20), bullMat);
      centerDot.position.z = -0.026;
      centerDot.rotation.y = Math.PI;
      procFallback.add(centerDot);
      platePivot.add(procFallback);

      // Group attached to platePivot so lead paint impact marks swing WITH the plate!
      const plateMarksGroup = new THREE.Group();
      plateMarksGroup.name = `LiveRange_PlateMarks_${lane.id}`;
      platePivot.add(plateMarksGroup);
      tGrp.add(platePivot);

      // Distance Sign Sprite above target
      const sign = makeRangeSignSprite(
        `${lane.distanceYd}M`,
        `${lane.plateRadiusIn * 2}" AR500 STEEL`,
        lane.distanceYd === 300 ? '#38d6f5' : '#f4c45a'
      );
      const signScale = Math.max(0.55, lane.zDistFromEye * 0.025);
      sign.scale.set(signScale * 2.0, signScale * 0.56, 1);
      sign.position.set(0, sightY + worldRadius * 2.65 + signScale * 0.52, 0);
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
        plateMarksGroup,
        procFallback,
        sign,
        swingAngle: 0,
        swingVel: 0,
      });
    }

    // Wire sculpted AR500 steel targets & A-frame / canted stands from range_targets_ar500.glb (A8)
    const kitSpecByLaneId = {
      yd25:  { root: 'rangeGong25',  plate: 'Gong25_Plate',  stand: 'Gong25_Stand',  kitRadius: 2.5146 },
      yd100: { root: 'rangeGong100', plate: 'Gong100_Plate', stand: 'Gong100_Stand', kitRadius: 2.9718 },
      yd300: { root: 'rangeIpsc300', plate: 'Ipsc300_Plate', stand: 'Ipsc300_Stand', kitRadius: 3.6576 },
    };
    new GLTFLoader().load(
      './assets/models/range_targets_ar500.glb?v=20261204',
      (gltf) => {
        if (!gltf?.scene) return;
        for (const node of this.targetNodes) {
          const spec = kitSpecByLaneId[node.def.id];
          if (!spec) continue;
          const rootObj = gltf.scene.getObjectByName(spec.root);
          const plateSrc = (rootObj || gltf.scene).getObjectByName(spec.plate);
          const standSrc = (rootObj || gltf.scene).getObjectByName(spec.stand);
          if (!plateSrc) continue;
          const s = node.worldRadius / spec.kitRadius;

          const plateClone = plateSrc.clone(true);
          plateClone.scale.setScalar(s);
          plateClone.traverse((m) => {
            if (!m.isMesh) return;
            if (m.material) {
              m.material = m.material.clone();
              m.material.fog = false;
              if ((m.name || '').includes('WhitePaintFace')) {
                m.material.color?.setHex(0xf8fafc);
                m.material.emissive?.setHex(0x28303b);
                m.material.emissiveIntensity = 0.36;
                m.material.roughness = 0.50;
              } else if ((m.name || '').includes('CenterAimSpot')) {
                m.material.color?.setHex(0xdc2626);
                m.material.emissive?.setHex(0x991b1b);
                m.material.emissiveIntensity = 0.35;
              }
            }
          });
          node.platePivot.add(plateClone);
          if (node.procFallback) node.procFallback.visible = false;

          if (standSrc) {
            const standClone = standSrc.clone(true);
            standClone.scale.setScalar(s);
            standClone.position.set(0, sightY, 0);
            standClone.traverse((m) => {
              if (m.isMesh && m.material) {
                m.material = m.material.clone();
                m.material.fog = false;
              }
            });
            node.group.add(standClone);
          }
        }
      },
      undefined,
      () => { /* keep procedural fallback */ }
    );

    // P7 / Section D: Stage sculpted Qualification Pop-Up Silhouettes, Sandbag Rest & VTAC Barricade on flanking lanes!
    new GLTFLoader().load(
      './assets/models/qual_targets_and_props.glb?v=20261204',
      (gltf) => {
        if (!gltf?.scene) return;
        const propScale = 0.0556; // 1 kit unit (0.4572/in) * 0.0556 -> real meters in range world (~0.0254 m/in)
        const placeProp = (name, x, y, z, ry = 0, sc = propScale) => {
          const src = gltf.scene.getObjectByName(name);
          if (!src) return null;
          const cl = src.clone(true);
          cl.scale.setScalar(sc);
          cl.position.set(x, y, z);
          cl.rotation.y = ry;
          cl.traverse((m) => {
            if (m.isMesh && m.material) {
              m.material = m.material.clone();
              m.material.fog = false;
            }
          });
          grp.add(cl);
          return cl;
        };
        // Flanking Qualification Lane (Lane 03 / Lane 05) props ready for Claude's Table VI engine:
        placeProp('propSandbagRest', 1.55, 0.02, eyeZ + 9.2, -0.18, propScale * 1.15);
        placeProp('propBarricadeVTAC', -3.65, 0.02, eyeZ + 13.5, 0.12, propScale);
        placeProp('qualTargetF', 3.40, 0.02, eyeZ + 32.0, 0.0, propScale * 1.35);
        placeProp('qualTargetE', -4.80, 0.02, eyeZ + 44.0, 0.0, propScale * 1.35);
      },
      undefined,
      () => {}
    );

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
      <div id="lr-shades-tint"></div>
      <div id="lr-vignette"></div>
      <canvas id="lr-reticle" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"></canvas>

      <div class="lr-top-bar" id="lr-top-bar">
        <div class="lr-strip-lanes">
          <button class="lr-lane-btn" data-lr-lane="0" id="lr-lane-0">25m</button>
          <button class="lr-lane-btn active" data-lr-lane="1" id="lr-lane-1">100m</button>
          <button class="lr-lane-btn" data-lr-lane="2" id="lr-lane-2">300m</button>
          <button class="lr-lane-btn" id="lr-btn-zero" title="Train: 25m Boresight &amp; Zero + Qualification Preview">🎖️ Train / Zero</button>
        </div>
        <div class="lr-strip-stats">
          <span class="lr-metric"><span id="lr-lbl-shots-prefix">Score</span> <b id="lr-lbl-shots" style="color:#fef08a;">0</b></span>
          <span class="lr-metric">Time <b id="lr-lbl-timer">60.0s</b></span>
          <span class="lr-metric">Last <b id="lr-lbl-last" style="color:#4ade80;">—</b></span>
          <span class="lr-metric lr-hide-xs">Mag <b id="lr-lbl-mag">30/30</b></span>
          <span class="lr-metric lr-hide-xs">Optic <b id="lr-lbl-optic">1-6x24 4.0x</b></span>
          <span class="lr-metric lr-hide-xs">Zero <b id="lr-lbl-zero">Factory</b></span>
          <button class="lr-act-btn active" id="lr-btn-mode" title="Switch between 60-Second Steel Run and 5-Shot Group">⚡ Steel 60s</button>
          <button class="lr-act-btn" id="lr-btn-shades" title="Cycle ballistic eye-pro: Clear, Smoke (cuts glare), Amber (target contrast)">🕶️ Clear</button>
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
          <button class="lr-act-btn" id="lr-btn-stance" style="flex:1;font-size:10.5px;">🪨 Position: Standing</button>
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
            <button class="lr-act-btn" id="lr-btn-follow-round" style="display:none;border-color:#f4c45a;color:#fef08a;">🎥 Follow Round</button>
            <button class="lr-act-btn" id="lr-btn-reload">🔋 Reload</button>
            <button class="lr-act-btn active" id="lr-btn-results">📊 Card</button>
          </div>
        </div>
        <div class="lr-thumb-right">
          <span id="lr-zoom-wrap" style="display:inline-flex;gap:6px;align-items:center;">
            <button class="lr-act-btn" data-lr-zoom="1">1x</button>
            <button class="lr-act-btn" data-lr-zoom="3">3x</button>
            <button class="lr-act-btn" data-lr-zoom="6">6x</button>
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
    this.hudEl.querySelector('#lr-btn-mode')?.addEventListener('click', () => {
      if (this.zeroUI?.active) this.zeroUI.leave();
      this.rangeMode = this.rangeMode === 'steel_run' ? 'group_5' : 'steel_run';
      this.startNewString();
      this._showShotBanner(
        this.rangeMode === 'steel_run'
          ? '⚡ STEEL RUN: 60 SECONDS · 25m=100 · 100m=250 · 300m=500 · STREAK UP TO 3x!'
          : '🎯 5-SHOT GROUP MODE: MEASURE MECHANICAL & SHOOTER DISPERSION',
        true
      );
    });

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

    const stanceBtn = this.hudEl.querySelector('#lr-btn-stance');
    stanceBtn?.addEventListener('click', () => {
      this.supportedPosition = !this.supportedPosition;
      stanceBtn.classList.toggle('active', this.supportedPosition);
      stanceBtn.textContent = this.supportedPosition ? '🪨 Position: Sandbag Rest' : '🪨 Position: Standing';
      this._showShotBanner(
        this.supportedPosition
          ? '🪨 PRONE + SANDBAG + MAG MONOPOD: SWAY REDUCED 78%'
          : '🪖 STANDING OFFHAND POSITION: FULL NATURAL SWAY',
        true
      );
    });

    const shadesBtn = this.hudEl.querySelector('#lr-btn-shades');
    shadesBtn?.addEventListener('click', () => {
      const order = ['off', 'smoke', 'amber'];
      this.shadesMode = order[(order.indexOf(this.shadesMode) + 1) % order.length];
      this._syncShadesVisuals();
    });

    this.hudEl.querySelector('#lr-btn-reload')?.addEventListener('click', () => this.performTacticalReload());
    this.hudEl.querySelector('#lr-btn-follow-round')?.addEventListener('click', () => this.startBulletReplay());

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

  _syncShadesVisuals() {
    document.body.classList.toggle('range-shades-smoke', this.active && this.shadesMode === 'smoke');
    document.body.classList.toggle('range-shades-amber', this.active && this.shadesMode === 'amber');
    const tint = this.hudEl?.querySelector('#lr-shades-tint');
    if (tint) {
      tint.className = this.shadesMode === 'off' ? '' : this.shadesMode;
    }
    const btn = this.hudEl?.querySelector('#lr-btn-shades');
    if (btn) {
      const names = { off: '🕶️ Clear', smoke: '🕶️ Smoke', amber: '🕶️ Amber' };
      btn.textContent = names[this.shadesMode] || '🕶️ Clear';
      btn.classList.toggle('active', this.shadesMode !== 'off');
    }
  }

  enter(laneIdx = null) {
    if (laneIdx !== null) this.selectedLaneIdx = THREE.MathUtils.clamp(laneIdx, 0, TARGET_LANES.length - 1);
    this.active = true;
    document.body.classList.add('range-mode-active');
    this._applyInputDeviceCopy();
    this._syncShadesVisuals();

    // C1: Lower South Blast Wall smoothly to reveal the Golden-Hour Arizona Outdoor Range!
    if (typeof this.world?.openRangeDoor === 'function') {
      this.world.openRangeDoor();
    } else {
      const southWall = this.scene.getObjectByName('ObsidianHall_Wall_South');
      if (southWall) { this._savedSouthWallVis = southWall.visible; southWall.visible = false; }
      const trap = this.scene.getObjectByName('WestSpine_BallisticBulletTrap');
      if (trap) { this._savedTrapVis = trap.visible; trap.visible = false; }
      const gong = this.scene.getObjectByName('WestSpine_BallisticBulletTrap_UpperBoresightGong');
      if (gong) { this._savedGongVis = gong.visible; gong.visible = false; }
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
    this.camera.far = 310;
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
    this._clearBulletReplay3D();
    document.getElementById('lr-trajectory-modal')?.remove();
    this.zeroUI?.leave();
    this.active = false;
    document.body.classList.remove('range-mode-active', 'range-irons-focus', 'range-shades-smoke', 'range-shades-amber');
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

    if (typeof this.world?.closeRangeDoor === 'function') {
      this.world.closeRangeDoor();
    } else {
      const southWall = this.scene.getObjectByName('ObsidianHall_Wall_South');
      if (southWall) southWall.visible = this._savedSouthWallVis;
      const trap = this.scene.getObjectByName('WestSpine_BallisticBulletTrap');
      if (trap) trap.visible = this._savedTrapVis;
      const gong = this.scene.getObjectByName('WestSpine_BallisticBulletTrap_UpperBoresightGong');
      if (gong) gong.visible = this._savedGongVis;
    }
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
    this._steelRunFinished = false;
    this.magRoundsLeft = stats.parts.mag.capacity || 30;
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
    if (this.splatterGroup) {
      while (this.splatterGroup.children.length > 0) {
        const ch = this.splatterGroup.children.pop();
        ch.geometry?.dispose?.();
        ch.material?.dispose?.();
      }
    }
    for (const n of this.targetNodes) {
      if (n.plateMarksGroup) {
        while (n.plateMarksGroup.children.length > 0) {
          const m = n.plateMarksGroup.children.pop();
          m.geometry?.dispose?.();
          m.material?.dispose?.();
        }
      }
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
    const maxMag = stats.parts.optic.max_mag || 6.0;
    const clamped = THREE.MathUtils.clamp(nextMag, stats.parts.optic.min_mag || 1.0, maxMag);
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
      const next = THREE.MathUtils.clamp(stats.activeMag + step, stats.parts.optic.min_mag || 1.0, stats.parts.optic.max_mag || 6.0);
      this.onZoomChange?.(next);
    }
    return true;
  }

  handlePinchZoom(scaleRatio) {
    if (!this.active) return false;
    const { build, stats } = this.getBuildAndStats();
    if (build.optic === 'optic_lpvo' && Number.isFinite(scaleRatio) && scaleRatio > 0) {
      const next = THREE.MathUtils.clamp(stats.activeMag * scaleRatio, stats.parts.optic.min_mag || 1.0, stats.parts.optic.max_mag || 6.0);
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
    const wasBoltLockedOpen = this.magRoundsLeft <= 0;
    this.magRoundsLeft = stats.parts.mag.capacity || 30;

    if (wasBoltLockedOpen) {
      // Empty magazine reload on an open bolt: any in-spec mag seats, costs a standard bolt-release beat (0.85s)
      this.reloadPenaltyAccumSec += 0.85;
      this._showShotBanner(`BOLT-RELEASE RELOAD · ${this.magRoundsLeft} RDS LOADED (+0.85s)`, true);
      this.audio?.playMagSeatClick?.();
      this._syncHudLabels();
      return;
    }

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

  _isSteelRunActive() {
    return !this.zeroUI?.active && this.rangeMode === 'steel_run';
  }

  _steelRunRemainingSec() {
    if (!this._aimMovedInString && this.shots.length === 0) return STEEL_RUN.duration_sec;
    const elapsed = Math.max(0, this.rangeElapsed - this.stringStartTime) + this.reloadPenaltyAccumSec + this.zoomPenaltyAccumSec;
    return Math.max(0, STEEL_RUN.duration_sec - elapsed);
  }

  _playSteelRunBuzzer() {
    try {
      const ctx = this.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(495, now + 0.18);
      gain.gain.setValueAtTime(0.20, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.44);
    } catch (_) {}
  }

  _playOutdoorGunshot(recoilIdx = 1.0) {
    try {
      const ctx = this.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      // 1. Supersonic muzzle crack (filtered white noise transient)
      const nLen = Math.floor(ctx.sampleRate * 0.28);
      const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nd = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) {
        nd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.038));
      }
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = nBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.Q.value = 0.7;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.32 * Math.min(1.3, recoilIdx), now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      nSrc.connect(bp); bp.connect(nGain); nGain.connect(ctx.destination);
      nSrc.start(now);

      // 2. Low chest thump + desert canyon roll-off
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(132, now);
      thump.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      tGain.gain.setValueAtTime(0.34, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      thump.connect(tGain); tGain.connect(ctx.destination);
      thump.start(now); thump.stop(now + 0.24);
    } catch (_) {}
  }

  _playDownrangeSteelPing(delaySec) {
    setTimeout(() => {
      try {
        const ctx = this.audio?.ctx;
        if (!ctx || ctx.state !== 'running') return;
        const now = ctx.currentTime;
        const freqs = [1560, 2345, 3910];
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.24, now);
        master.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
        master.connect(ctx.destination);
        for (const f of freqs) {
          const osc = ctx.createOscillator();
          osc.type = f > 3000 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(f, now);
          osc.frequency.exponentialRampToValueAtTime(f * 0.985, now + 0.72);
          osc.connect(master);
          osc.start(now);
          osc.stop(now + 0.78);
        }
      } catch (_) { /* ignore audio fallback */ }
    }, Math.max(20, delaySec * 1000));
  }

  _spawnBermDustPuff(worldX, worldY, worldZ, scaleRef = 0.25) {
    if (!this.fxGroup) return;
    const puffCount = 6;
    for (let i = 0; i < puffCount; i++) {
      const r = Math.max(0.08, scaleRef * (0.45 + Math.random() * 0.55));
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xd6ba94 : 0xbca07a,
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
        fog: false,
      });
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat);
      m.position.set(
        worldX + (Math.random() - 0.5) * r * 1.1,
        Math.max(0.18, worldY + (Math.random() - 0.35) * r),
        worldZ + (Math.random() - 0.5) * 0.4
      );
      this.fxGroup.add(m);
      this._dustPuffs.push({
        mesh: m,
        vx: 0.35 + (Math.random() - 0.3) * 0.55, // drifts gently with range wind flags
        vy: 0.45 + Math.random() * 0.65,
        vz: -0.15 + Math.random() * 0.25,
        age: 0,
        life: 1.15 + Math.random() * 0.35,
      });
    }
  }

  _spawnCornerBrass(stats) {
    if (!this.fxGroup || !this.camera) return;
    const cyc = stats.cycle || {};
    // Ejection clock: 12:00 = forward (+Z camera forward), 3:00 = shooter's right (+X camera right)
    const clockHr = cyc.shortStroke ? 5.0 : (cyc.ejectionClock ?? 3.75);
    const thetaFromFwd = (clockHr / 12.0) * Math.PI * 2; // rad clockwise from forward when viewed from above
    const speedScale = cyc.shortStroke ? 0.32 : THREE.MathUtils.clamp((cyc.launchVelocityMps || 3.8) / 3.8, 0.55, 1.65);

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

    // Start in lower-right peripheral view just ahead of ejection port
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);

    caseGrp.position.copy(this.camera.position)
      .addScaledVector(camFwd, 0.48)
      .addScaledVector(camRight, 0.14)
      .addScaledVector(camUp, -0.10);

    const horizSpeed = 1.65 * speedScale;
    const vel = new THREE.Vector3()
      .addScaledVector(camRight, Math.sin(thetaFromFwd) * horizSpeed)
      .addScaledVector(camFwd, Math.cos(thetaFromFwd) * horizSpeed)
      .addScaledVector(camUp, (cyc.shortStroke ? 0.25 : 0.72) * speedScale);

    this.fxGroup.add(caseGrp);
    this._brassCases.push({
      mesh: caseGrp,
      vel,
      spin: new THREE.Vector3(14 * speedScale, 22 * speedScale, 19 * speedScale),
      age: 0,
      life: 0.85,
    });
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
    if (this._isSteelRunActive() && this._steelRunFinished) return;
    const { stats } = this.getBuildAndStats();

    if (this._isSteelRunActive() && this.magRoundsLeft <= 0) {
      this._playTriggerResetClick();
      this._showShotBanner('MAGAZINE EMPTY (BOLT LOCKED) — TAP 🔋 RELOAD!', false);
      return;
    }
    if (this._isSteelRunActive()) {
      this.magRoundsLeft = Math.max(0, this.magRoundsLeft - 1);
    }

    // 1. Trigger outdoor gunshot crack, mechanical pulse & corner-of-eye brass along ejectionClock!
    this._playOutdoorGunshot(stats.recoilIndex);
    this.audio?.playSearHammerSnap?.();
    this.audio?.playBrassEjectClink?.();
    this._spawnCornerBrass(stats);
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

    // 4. Stamp Paint Mark on Swinging Steel Plate (on Hit) OR Kick Up 3D Berm Dust Puff (on Miss)!
    const worldDx = bestNode.def.zDistFromEye * Math.tan(impactXMoa * MOA_TO_RAD);
    const worldDy = bestNode.def.zDistFromEye * Math.tan(impactYMoa * MOA_TO_RAD);

    if (zeroing) {
      const splatR = Math.max(0.018, bestNode.worldRadius * 0.09);
      const hole = new THREE.Mesh(
        new THREE.CircleGeometry(splatR, 12),
        new THREE.MeshBasicMaterial({ color: 0x111827, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, fog: false })
      );
      hole.position.set(bestNode.worldPos.x + worldDx, bestNode.worldPos.y + worldDy, bestNode.worldPos.z - 0.025);
      this.splatterGroup.add(hole);
      this._showShotBanner(`ZERO GROUP · ROUND ${this.shots.length + 1} OF ${ZERO.rounds_per_group}`, true);
    } else if (hit) {
      // Lead-gray bullet paint splash attached to platePivot so it swings WITH the AR500 steel!
      const splatR = Math.max(0.022, bestNode.worldRadius * 0.14);
      const splashGrp = new THREE.Group();
      const halo = new THREE.Mesh(
        new THREE.CircleGeometry(splatR * 1.45, 14),
        new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.72, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, fog: false })
      );
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(splatR * 0.85, 14),
        new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, fog: false })
      );
      splashGrp.add(halo, core);
      splashGrp.position.set(worldDx, worldDy, -0.028);
      (bestNode.plateMarksGroup || this.splatterGroup).add(splashGrp);

      bestNode.swingVel = 0.95 + (300 / Math.max(25, bestNode.def.distanceYd)) * 0.16;
      const soundDelay = shot.tofSec + (bestNode.def.distanceYd * 0.9144) / 343.0;
      this._playDownrangeSteelPing(soundDelay);
      this._showShotBanner(
        `HIT! ${bestNode.def.distanceYd}m STEEL — ${missInches.toFixed(1)}" FROM CENTER`,
        true
      );
    } else {
      // Miss: 3D sandy dirt puff on the berm behind the target + 1-line "Teach by the Miss" coaching!
      const bermZ = bestNode.worldPos.z + 3.4;
      const bermScale = Math.max(0.18, bestNode.worldRadius * 0.72);
      this._spawnBermDustPuff(
        bestNode.worldPos.x + worldDx * 1.04,
        bestNode.worldPos.y + worldDy,
        bermZ,
        bermScale
      );

      let coachMsg = '';
      if (bestNode.def.distanceYd >= 300 && impactYMoa < -1.6 && Math.abs(totalAimPitchRad * RAD_TO_MOA) < 1.2) {
        coachMsg = `Low ${Math.abs(missInches).toFixed(1)}": 300m drops ~7.5" — hold the 300 mark`;
      } else if (this.exhaustedTimer > 0.05) {
        coachMsg = `Missed ${missInches.toFixed(1)}": breath held too long — let lungs recover`;
      } else if (stats.triggerDisturbanceMoa > 0.9 && impactXMoa < -1.2) {
        coachMsg = `Left ${missInches.toFixed(1)}": heavy trigger break pushed sights left`;
      } else {
        const vHint = impactYMoa < -1.0 ? 'LOW' : (impactYMoa > 1.0 ? 'HIGH' : '');
        const hHint = impactXMoa < -1.0 ? 'RIGHT' : (impactXMoa > 1.0 ? 'LEFT' : '');
        const dirTxt = [vHint, hHint].filter(Boolean).join('-') || 'WIDE';
        coachMsg = `MISS @ ${bestNode.def.distanceYd}m (${missInches.toFixed(1)}" ${dirTxt})`;
      }
      this._showShotBanner(coachMsg, false);
    }

    // 5. Timing: the player's real pace, floored by what the rifle can do (engine).
    const nowT = this.rangeElapsed;
    const sincePrev = this.shots.length === 0
      ? nowT - this.stringStartTime
      : nowT - (this.lastShotTime ?? nowT);
    const splitSec = recordSplit({ stats, shotIndex: this.shots.length, secondsSincePrev: sincePrev });
    this.lastShotTime = nowT;

    this.shots.push({ ...shot, splitSec });

    if (this._isSteelRunActive() && hit) {
      const sr = scoreSteelRun({
        shots: this.shots,
        zoomPenaltySec: this.zoomPenaltyAccumSec,
        reloadPenaltySec: this.reloadPenaltyAccumSec,
      });
      const lastEv = sr.events[sr.events.length - 1];
      if (lastEv) {
        const trTxt = lastEv.isTransition ? ' · TRANSITION!' : '';
        const stTxt = lastEv.streak >= 2 ? ` · 🔥 ${lastEv.streak}x (${lastEv.mult}×)` : '';
        this._showShotBanner(`HIT ${bestNode.def.distanceYd}m! +${lastEv.pts} PTS${stTxt}${trTxt}`, true);
      }
    }

    // Record shot parameters for P5 "Follow the round" ("Ride the Bullet") slow-mo replay!
    this._lastShotReplay = {
      stats,
      distanceYd: Math.round(bestNode.def.distanceYd),
      node: bestNode,
      zeroShift: this.zeroUI.shiftFor(stats),
      shot,
    };
    const followBtn = this.hudEl?.querySelector('#lr-btn-follow-round');
    if (followBtn) followBtn.style.display = 'inline-flex';

    // 6. Update Barrel Heat H_{n+1} & Apply Recoil Kick!
    this.barrelHeat = addShotHeat(this.barrelHeat);
    const kick = stats.recoilIndex;
    this.recoilPitchRad += (5.2 + this._rng() * 1.6) * kick * MOA_TO_RAD;
    this.recoilYawRad += ((this._rng() - 0.62) * 3.4) * kick * MOA_TO_RAD;
    this.recoilBackZ = Math.min(0.14, this.recoilBackZ + 0.065 * kick);

    this._syncHudLabels();

    if (!this._isSteelRunActive() && this.shots.length >= this.targetShotsPerString) {
      setTimeout(() => {
        if (this.active && !this._isSteelRunActive() && this.shots.length >= this.targetShotsPerString) {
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
        ? `1-6x24 @ ${stats.activeMag.toFixed(1)}x`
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

    const modeBtn = this.hudEl.querySelector('#lr-btn-mode');
    if (modeBtn) {
      const isSteel = this._isSteelRunActive();
      modeBtn.textContent = isSteel ? '⚡ Steel 60s' : (this.zeroUI?.active ? '🎖️ Zero 25m' : '🎯 5-Shot');
      modeBtn.classList.toggle('active', isSteel);
    }

    const magEl = this.hudEl.querySelector('#lr-lbl-mag');
    if (magEl) {
      const cap = stats.parts.mag.capacity || 30;
      magEl.textContent = `${this.magRoundsLeft}/${cap}`;
      magEl.style.color = this.magRoundsLeft <= 5 ? '#f87171' : '#e2e8f0';
    }

    const shotsPrefixEl = this.hudEl.querySelector('#lr-lbl-shots-prefix');
    const shotsEl = this.hudEl.querySelector('#lr-lbl-shots');
    const timerEl = this.hudEl.querySelector('#lr-lbl-timer');
    const lastEl = this.hudEl.querySelector('#lr-lbl-last');

    if (this._isSteelRunActive()) {
      const sr = scoreSteelRun({
        shots: this.shots,
        zoomPenaltySec: this.zoomPenaltyAccumSec,
        reloadPenaltySec: this.reloadPenaltyAccumSec,
      });
      if (shotsPrefixEl) shotsPrefixEl.textContent = 'Score';
      if (shotsEl) {
        shotsEl.textContent = sr.score.toLocaleString();
        shotsEl.style.color = '#fef08a';
      }
      if (timerEl) {
        const rem = this._steelRunRemainingSec();
        timerEl.textContent = `${rem.toFixed(1)}s`;
        timerEl.style.color = rem <= 10 ? '#f87171' : (rem <= 20 ? '#fbbf24' : '#f8fafc');
      }
      if (lastEl) {
        if (this.shots.length === 0) {
          lastEl.textContent = '1.0×';
          lastEl.style.color = '#94a3b8';
        } else {
          const ev = sr.events[sr.events.length - 1];
          lastEl.textContent = ev?.hit ? `🔥${ev.streak}x +${ev.pts}` : 'MISS 0×';
          lastEl.style.color = ev?.hit ? '#4ade80' : '#f87171';
        }
      }
    } else {
      if (shotsPrefixEl) shotsPrefixEl.textContent = 'Shots';
      if (shotsEl) {
        shotsEl.textContent = `${grp.shots}/${this.targetShotsPerString}`;
        shotsEl.style.color = '#f8fafc';
      }
      if (timerEl) {
        const liveTime = grp.shots > 0
          ? grp.totalTimeSec
          : (this._aimMovedInString ? Math.max(0, this.rangeElapsed - this.stringStartTime) : 0);
        timerEl.textContent = `${liveTime.toFixed(2)}s`;
        timerEl.style.color = '#f8fafc';
      }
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
  // Models the four issued archetypes: Iron Sights, 1x Red Dot (M68 style),
  // 4x32 Chevron Optic (M150 style), and 1-6x24 Variable Optic (DVO style),
  // plus out-of-focus first-person handguard/FSB on 1x views & dynamic scope shadow.
  // ===========================================================================
  _drawFirstPerson1xLayer(g, w, h, cx, cy, kind, ppm) {
    g.save();
    try { g.filter = 'blur(4.2px)'; } catch (_) {}

    // 1. Out-of-focus lower-1/3 front sight base / folded BUIS silhouette ahead on the barrel
    if (kind === 'dot' || kind === 'ffp_cross') {
      const fsbTopY = cy + Math.min(h * 0.24, ppm * 86);
      const fsbBotY = h;
      const earSpread = Math.max(26, ppm * 28);
      g.fillStyle = 'rgba(12, 16, 23, 0.56)';
      g.beginPath();
      g.moveTo(cx - earSpread * 1.45, fsbBotY);
      g.lineTo(cx - earSpread * 0.92, fsbTopY);
      g.lineTo(cx - earSpread * 0.68, fsbTopY);
      g.lineTo(cx - earSpread * 0.45, fsbTopY + 26);
      g.lineTo(cx - 4, fsbTopY + 26);
      g.lineTo(cx - 4, fsbTopY + 6);
      g.lineTo(cx + 4, fsbTopY + 6);
      g.lineTo(cx + 4, fsbTopY + 26);
      g.lineTo(cx + earSpread * 0.45, fsbTopY + 26);
      g.lineTo(cx + earSpread * 0.68, fsbTopY);
      g.lineTo(cx + earSpread * 0.92, fsbTopY);
      g.lineTo(cx + earSpread * 1.45, fsbBotY);
      g.closePath();
      g.fill();
    }

    // 2. Out-of-focus top of M-LOK handguard Picatinny rail & charging-handle nose at bottom of view
    const railTopY = h * 0.825;
    const topHalfW = Math.max(30, w * 0.048);
    const botHalfW = Math.max(92, w * 0.165);
    const railGrad = g.createLinearGradient(0, railTopY, 0, h);
    railGrad.addColorStop(0, 'rgba(18, 24, 34, 0.72)');
    railGrad.addColorStop(0.45, 'rgba(12, 16, 24, 0.92)');
    railGrad.addColorStop(1, 'rgba(7, 10, 16, 0.98)');
    g.fillStyle = railGrad;
    g.beginPath();
    g.moveTo(cx - botHalfW, h);
    g.lineTo(cx - topHalfW, railTopY);
    g.lineTo(cx + topHalfW, railTopY);
    g.lineTo(cx + botHalfW, h);
    g.closePath();
    g.fill();

    // Picatinny T-slot cross ribs receding forward
    g.strokeStyle = 'rgba(56, 68, 86, 0.42)';
    g.lineWidth = 2.2;
    for (let i = 1; i <= 5; i++) {
      const u = i / 6;
      const ry = railTopY + (h - railTopY) * (u * u);
      const rw = topHalfW + (botHalfW - topHalfW) * (u * u);
      g.beginPath();
      g.moveTo(cx - rw * 0.88, ry);
      g.lineTo(cx + rw * 0.88, ry);
      g.stroke();
    }

    // Charging handle T-latch silhouette right under shooter's nose
    const chY = h * 0.945;
    const chW = Math.max(68, w * 0.11);
    g.fillStyle = 'rgba(22, 29, 41, 0.95)';
    g.beginPath();
    g.roundRect?.(cx - chW, chY, chW * 2, h - chY + 8, 8);
    if (!g.roundRect) g.rect(cx - chW, chY, chW * 2, h - chY + 8);
    g.fill();

    try { g.filter = 'none'; } catch (_) {}
    g.restore();
  }

  _drawReticle(stats, fovDeg) {
    const cv = this.hudEl?.querySelector('#lr-reticle');
    if (!cv) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const schemeShiftY = this.zeroUI ? this.zeroUI.idealShiftY(stats) : 0;
    const spec = reticleSpec(stats, schemeShiftY);

    // Iron sights: crisp focus on front post, slight depth-of-field softness on distant target
    const ironsFocus = Boolean(this.active && spec.kind === 'irons' && !this._cardOpen());
    document.body.classList.toggle('range-irons-focus', ironsFocus);

    const sxQ = Math.round((this._eyeShadowX || 0) * 120);
    const syQ = Math.round((this._eyeShadowY || 0) * 120);
    const stQ = Math.round((this._eyeShadowTight || 0) * 120);
    const key = `${stats.parts.optic.id}|${fovDeg.toFixed(3)}|${w}x${h}|${stats.muzzleVelFps}|${schemeShiftY.toFixed(2)}|${sxQ},${syQ},${stQ}`;
    if (key === this._reticleKey) return;
    this._reticleKey = key;

    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const ppm = pixelsPerMoa(h, fovDeg);
    const cx = w / 2;
    const cy = h / 2;
    const px = (moa) => moa * ppm;
    const magnified = spec.kind === 'chevron' || spec.kind === 'ffp_cross';

    // 1x first-person rifle silhouette at bottom of sight picture (irons, 1x red dot, 1-6x @ <= 1.6x)
    if (!magnified || stats.activeMag <= 1.6) {
      this._drawFirstPerson1xLayer(g, w, h, cx, cy, spec.kind, ppm);
    }

    // Scope tube & dynamic eye-relief shadow for magnified / variable optics
    if (magnified) {
      const r = Math.min(w * 0.48, h * 0.455);
      // Outer matte-black ocular housing mask
      g.fillStyle = 'rgba(2, 4, 8, 0.97)';
      g.beginPath();
      g.rect(0, 0, w, h);
      g.arc(cx, cy, r, 0, Math.PI * 2, true);
      g.fill('evenodd');

      // Machined ocular bezel ring
      g.strokeStyle = 'rgba(30, 41, 59, 0.72)';
      g.lineWidth = 3;
      g.beginPath(); g.arc(cx, cy, r + 1.5, 0, Math.PI * 2); g.stroke();

      // Dynamic Eye-Relief Scope Shadow (1.5" on 4x32 chevron grows fast when moving/recoiling; 3.8" on 1-6x tightens at 6x)
      const reliefSens = spec.kind === 'chevron'
        ? 1.85
        : (0.22 + 0.95 * Math.max(0, (stats.activeMag - 1.0) / 5.0));
      const offX = (this._eyeShadowX || 0) * r * 0.42 * reliefSens;
      const offY = (this._eyeShadowY || 0) * r * 0.42 * reliefSens;
      const offMag = Math.hypot(offX, offY);
      const tight = Math.min(0.32, (this._eyeShadowTight || 0) * 0.22 * reliefSens + (offMag / Math.max(1, r)) * 0.45);
      const clearR = r * (0.90 - tight);

      const shadowGrad = g.createRadialGradient(
        cx - offX, cy - offY, Math.max(12, clearR * 0.72),
        cx - offX * 0.35, cy - offY * 0.35, r * 1.02
      );
      shadowGrad.addColorStop(0, 'rgba(2, 4, 8, 0)');
      shadowGrad.addColorStop(0.68, `rgba(2, 4, 8, ${(0.18 + tight * 1.1).toFixed(2)})`);
      shadowGrad.addColorStop(1, 'rgba(2, 4, 8, 0.95)');

      g.save();
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
      g.fillStyle = shadowGrad;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
      g.restore();
    }

    const drawZeroHoldMarks = (color, labelColor = color) => {
      g.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textBaseline = 'middle';
      for (const m of spec.marks) {
        const y = cy + px(m.belowAimMoa);
        const half = Math.max(6, px(1.35));
        g.strokeStyle = color;
        g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(cx - half, y); g.lineTo(cx + half, y); g.stroke();
        g.fillStyle = labelColor;
        const right = spec.marks.indexOf(m) % 2 === 0;
        g.textAlign = right ? 'left' : 'right';
        g.fillText(`${m.distanceYd}`, right ? cx + half + 5 : cx - half - 5, y);
      }
    };

    if (spec.kind === 'ffp_cross') {
      // 1-6x24 Variable Optic (Direct View Optic style):
      // Illuminated red horseshoe-dot center + FFP subtension stadia + zero-scheme drop marks
      const reach = px(spec.hashEveryMoa * spec.hashCount);
      const hsR = Math.max(6, px(spec.horseshoeRadiusMoa));
      const outerGap = Math.max(hsR * 1.32, px(6.2));

      // Etched windage & upper stadia hashes
      g.strokeStyle = 'rgba(12, 15, 22, 0.92)';
      g.lineWidth = Math.max(1.1, px(0.14));
      g.beginPath();
      g.moveTo(cx - reach, cy); g.lineTo(cx - outerGap, cy);
      g.moveTo(cx + outerGap, cy); g.lineTo(cx + reach, cy);
      g.moveTo(cx, cy - reach); g.lineTo(cx, cy - outerGap);
      for (let i = 3; i <= spec.hashCount; i++) {
        const d = px(spec.hashEveryMoa * i);
        const t = Math.max(2.5, px(i % 5 === 0 ? 0.85 : 0.45));
        g.moveTo(cx - d, cy - t); g.lineTo(cx - d, cy + t);
        g.moveTo(cx + d, cy - t); g.lineTo(cx + d, cy + t);
      }
      // Lower vertical BDC stadia spine below open horseshoe gap
      const lowStart = cy + outerGap * 0.95;
      g.moveTo(cx, lowStart); g.lineTo(cx, cy + reach * 1.15);
      g.stroke();

      // Heavy outer 3 / 6 / 9 o'clock FFP guide bars (fast CQB eye centering at 1x!)
      const rClip = Math.min(w * 0.48, h * 0.455);
      g.lineWidth = Math.max(3.2, px(0.68));
      g.beginPath();
      g.moveTo(cx - rClip, cy); g.lineTo(cx - reach, cy);
      g.moveTo(cx + reach, cy); g.lineTo(cx + rClip, cy);
      g.moveTo(cx, cy + reach * 1.15); g.lineTo(cx, cy + rClip);
      g.stroke();

      // Daylight-bright illuminated red horseshoe (open at 6 o'clock for BDC view) + center dot
      g.save();
      g.lineCap = 'butt';
      // Etched dark backing arc so horseshoe reads crisply even over white steel or bright sky
      g.strokeStyle = 'rgba(8, 10, 16, 0.80)';
      g.lineWidth = Math.max(3.6, px(0.92));
      g.beginPath();
      g.arc(cx, cy, hsR, Math.PI * 0.76, Math.PI * 0.24, false);
      g.stroke();

      g.shadowColor = 'rgba(239, 68, 68, 0.85)';
      g.shadowBlur = 7;
      g.strokeStyle = '#ff2a1f';
      g.lineWidth = Math.max(2.2, px(0.62));
      g.beginPath();
      g.arc(cx, cy, hsR, Math.PI * 0.76, Math.PI * 0.24, false);
      g.stroke();

      g.fillStyle = '#ff2a1f';
      const dotR = Math.max(1.8, px(spec.dotMoa / 2));
      g.beginPath(); g.arc(cx, cy, dotR, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff1f2';
      g.beginPath(); g.arc(cx, cy, dotR * 0.42, 0, Math.PI * 2); g.fill();
      g.restore();

      // Drop marks following active zero scheme + wind hold dots
      drawZeroHoldMarks('#dc2626', '#fca5a5');
    } else if (spec.kind === 'chevron') {
      // 4x32 Chevron Optic (M150 / TA31RCO style):
      // Red fiber-optic chevron: tip = 100 m aim point, crotch = 200 m, base = 300 m (exact 5.53 MOA wide),
      // etched vertical BDC post + 400, 500, 600 m shoulder-width stadia + horizontal mil scale.
      const hw = px(spec.chevronHalfWidthMoa); // 2.765 MOA half-width = 5.53 MOA full base!
      const chH = px(spec.chevronHeightMoa || 4.8);
      const crotchY = cy + Math.max(4, chH * 0.44); // 200 m aim point
      const baseY = cy + Math.max(8, chH);          // 300 m aim point
      const legThick = Math.max(2.2, px(spec.strokeMoa || 0.52));

      // Horizontal etched mil-ranging scale on left & right wings
      g.strokeStyle = 'rgba(12, 15, 22, 0.86)';
      g.lineWidth = 1.25;
      const milMoa = 3.438;
      g.beginPath();
      g.moveTo(cx - px(milMoa * 7), cy); g.lineTo(cx - px(milMoa * 1.8), cy);
      g.moveTo(cx + px(milMoa * 1.8), cy); g.lineTo(cx + px(milMoa * 7), cy);
      for (let m = 2; m <= 6; m++) {
        const dx = px(m * milMoa);
        const th = m === 5 ? 6 : 3.5;
        g.moveTo(cx - dx, cy - th); g.lineTo(cx - dx, cy + th);
        g.moveTo(cx + dx, cy - th); g.lineTo(cx + dx, cy + th);
      }
      g.stroke();

      // Etched black vertical BDC post from 300 m base down through 400, 500, 600 m stadia
      const stadia = spec.bdcStadia || [];
      const maxDropMoa = stadia.length ? stadia[stadia.length - 1].belowTipMoa + 4 : 25;
      g.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      g.lineWidth = 3.0;
      g.beginPath(); g.moveTo(cx, crotchY + 2); g.lineTo(cx, cy + px(maxDropMoa)); g.stroke();

      g.strokeStyle = 'rgba(10, 12, 18, 0.95)';
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(cx, crotchY + 2); g.lineTo(cx, cy + px(maxDropMoa)); g.stroke();

      // 400, 500, 600 m BDC horizontal shoulder-width stadia bars (19" man-size width at range)
      g.font = '800 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textBaseline = 'middle';
      for (let i = 0; i < stadia.length; i++) {
        const st = stadia[i];
        const sy = cy + px(st.belowTipMoa);
        const shw = Math.max(4, px(st.widthMoa / 2));
        g.strokeStyle = 'rgba(10, 12, 18, 0.95)';
        g.lineWidth = 1.65;
        g.beginPath(); g.moveTo(cx - shw, sy); g.lineTo(cx + shw, sy); g.stroke();

        const numTxt = String(Math.round(st.meters / 100)); // '4', '5', '6'
        const onRight = i % 2 === 0;
        g.fillStyle = 'rgba(15, 18, 26, 0.96)';
        g.textAlign = onRight ? 'left' : 'right';
        g.fillText(numTxt, onRight ? cx + shw + 4 : cx - shw - 4, sy);
      }

      // Active 300-lane hold tick from current zero scheme (sits right near chevron base!)
      const m300 = spec.marks.find((m) => m.distanceYd === 300);
      if (m300) {
        const y3 = cy + px(m300.belowAimMoa);
        g.strokeStyle = 'rgba(239, 68, 68, 0.85)';
        g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(cx - hw, y3); g.lineTo(cx + hw, y3); g.stroke();
        g.fillStyle = '#fca5a5';
        g.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        g.textAlign = 'right';
        g.fillText('3', cx - hw - 5, y3);
      }

      // Daylight fiber-optic RED CHEVRON polygon (exact apex at cx,cy = 100 m POA!)
      g.save();
      g.shadowColor = 'rgba(255, 36, 24, 0.88)';
      g.shadowBlur = 8;
      g.fillStyle = '#ff261a';
      g.beginPath();
      g.moveTo(cx, cy); // Exact 100 m tip!
      g.lineTo(cx + hw, baseY);
      g.lineTo(cx + Math.max(1.5, hw - legThick), baseY);
      g.lineTo(cx, crotchY); // 200 m inner crotch!
      g.lineTo(cx - Math.max(1.5, hw - legThick), baseY);
      g.lineTo(cx - hw, baseY);
      g.closePath();
      g.fill();

      // Bright fiber-optic core highlight inside the chevron
      g.shadowBlur = 0;
      g.strokeStyle = '#ff8a7a';
      g.lineWidth = 1.0;
      g.beginPath();
      g.moveTo(cx - hw * 0.72, baseY - 1.5);
      g.lineTo(cx, cy + 1.6);
      g.lineTo(cx + hw * 0.72, baseY - 1.5);
      g.stroke();
      g.restore();
    } else if (spec.kind === 'dot') {
      // 1x Close Combat Red Dot (M68 style):
      // 2 MOA dot seen through an enclosed tube with thin housing ring, turret caps,
      // lower-1/3 mount visible at the bottom, and slight bluish-teal lens tint.
      const win = Math.min(w * 0.36, h * 0.36, px(spec.windowRadiusMoa));
      const wall = Math.max(14, Math.min(28, px(spec.housingWallMoa || 24)));

      // Lower-1/3 riser & rail clamp mount below the tube body
      const mntTop = cy + win + wall * 0.65;
      const mntBot = Math.min(h * 0.90, mntTop + h * 0.14);
      const mntW = win * 0.56;
      g.fillStyle = 'rgba(12, 16, 24, 0.94)';
      g.beginPath();
      g.moveTo(cx - mntW * 0.78, mntTop - 6);
      g.lineTo(cx + mntW * 0.78, mntTop - 6);
      g.lineTo(cx + mntW, mntBot);
      g.lineTo(cx - mntW, mntBot);
      g.closePath();
      g.fill();
      // Skeletonized riser window cutout & cross-bolt torque knob
      g.fillStyle = 'rgba(3, 6, 12, 0.55)';
      g.fillRect(cx - mntW * 0.42, mntTop + 8, mntW * 0.84, Math.max(8, (mntBot - mntTop) * 0.42));
      g.fillStyle = 'rgba(30, 41, 59, 0.95)';
      g.fillRect(cx - mntW * 1.18, mntBot - 22, mntW * 0.22, 16);

      // Slight dichroic bluish-emerald lens tint inside glass
      g.save();
      g.beginPath(); g.arc(cx, cy, win, 0, Math.PI * 2); g.clip();
      const tintGrad = g.createRadialGradient(cx - win * 0.25, cy - win * 0.25, win * 0.1, cx, cy, win);
      tintGrad.addColorStop(0, 'rgba(20, 68, 78, 0.07)');
      tintGrad.addColorStop(1, 'rgba(12, 42, 52, 0.14)');
      g.fillStyle = tintGrad;
      g.fillRect(cx - win, cy - win, win * 2, win * 2);
      // Faint curved anti-reflective glass glint
      g.strokeStyle = 'rgba(186, 230, 253, 0.12)';
      g.lineWidth = 3;
      g.beginPath(); g.arc(cx, cy, win * 0.88, -Math.PI * 0.78, -Math.PI * 0.36); g.stroke();
      g.restore();

      // Turret caps & battery housing ears on the M68-style tube exterior
      const outerR = win + wall;
      g.fillStyle = 'rgba(14, 18, 26, 0.95)';
      // 12 o'clock elevation cap
      g.fillRect(cx - wall * 0.85, cy - outerR - wall * 0.55, wall * 1.7, wall * 0.7);
      // 3 o'clock windage cap + 2 o'clock AA battery tube bulge
      g.fillRect(cx + outerR - 3, cy - wall * 0.85, wall * 0.65, wall * 1.7);
      g.beginPath();
      g.arc(cx + outerR * 0.74, cy - outerR * 0.62, wall * 1.05, 0, Math.PI * 2);
      g.fill();

      // Enclosed cylindrical aluminum tube wall (thin dark ring in shooter's both-eyes-open view)
      const tubeGrad = g.createRadialGradient(cx, cy, win - 1, cx, cy, outerR);
      tubeGrad.addColorStop(0, 'rgba(6, 9, 14, 0.96)');
      tubeGrad.addColorStop(0.35, 'rgba(15, 20, 29, 0.95)');
      tubeGrad.addColorStop(0.88, 'rgba(24, 32, 45, 0.93)');
      tubeGrad.addColorStop(1, 'rgba(8, 11, 17, 0.85)');
      g.fillStyle = tubeGrad;
      g.beginPath();
      g.arc(cx, cy, outerR, 0, Math.PI * 2, false);
      g.arc(cx, cy, win, 0, Math.PI * 2, true);
      g.fill('evenodd');

      // Crisp 2.0 MOA LED Red Dot + optical bloom
      const r = Math.max(2.0, px(spec.dotMoa / 2));
      const bloom = g.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 4.2);
      bloom.addColorStop(0, 'rgba(255, 48, 36, 0.55)');
      bloom.addColorStop(0.45, 'rgba(239, 68, 68, 0.18)');
      bloom.addColorStop(1, 'rgba(239, 68, 68, 0)');
      g.fillStyle = bloom;
      g.beginPath(); g.arc(cx, cy, r * 4.2, 0, Math.PI * 2); g.fill();

      g.fillStyle = '#ff281e';
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff1f2';
      g.beginPath(); g.arc(cx, cy, Math.max(0.9, r * 0.45), 0, Math.PI * 2); g.fill();
    } else {
      // Iron Sights:
      // Soft blurred rear ghost-ring aperture + protective rear ears close to the eye,
      // and a razor-sharp ~7 MOA Parkerized front post with two protective A2 wings.
      const ring = Math.min(w * 0.38, h * 0.34, px(spec.apertureRadiusMoa));

      // 1. Soft out-of-focus rear sight ghost ring & rear protective ears
      g.save();
      try { g.filter = 'blur(8px)'; } catch (_) {}
      const ghostOuter = ring * 1.36;
      const ghostGrad = g.createRadialGradient(cx, cy, ring * 0.72, cx, cy, ghostOuter);
      ghostGrad.addColorStop(0, 'rgba(8, 10, 15, 0)');
      ghostGrad.addColorStop(0.42, 'rgba(8, 10, 15, 0.62)');
      ghostGrad.addColorStop(0.72, 'rgba(10, 13, 20, 0.74)');
      ghostGrad.addColorStop(1, 'rgba(8, 10, 15, 0)');
      g.fillStyle = ghostGrad;
      g.beginPath();
      g.arc(cx, cy, ghostOuter, 0, Math.PI * 2, false);
      g.arc(cx, cy, ring * 0.70, 0, Math.PI * 2, true);
      g.fill('evenodd');

      // Soft blurred rear sight protective side ears & base close to shooter's eye
      g.fillStyle = 'rgba(8, 11, 17, 0.52)';
      g.fillRect(cx - ring * 1.48, cy - ring * 0.35, ring * 0.24, ring * 1.55);
      g.fillRect(cx + ring * 1.24, cy - ring * 0.35, ring * 0.24, ring * 1.55);
      g.fillRect(cx - ring * 1.48, cy + ring * 0.96, ring * 2.96, h - (cy + ring * 0.96));
      try { g.filter = 'none'; } catch (_) {}
      g.restore();

      // 2. Razor-sharp front sight post (~7 MOA wide; flat top center = exact point of aim!)
      const pw = Math.max(6.5, px(spec.postWidthMoa));
      const postBotY = cy + ring * 0.88;
      const postGrad = g.createLinearGradient(cx - pw / 2, cy, cx + pw / 2, cy);
      postGrad.addColorStop(0, '#090c12');
      postGrad.addColorStop(0.28, '#161d29');
      postGrad.addColorStop(0.75, '#0b0f17');
      postGrad.addColorStop(1, '#06080d');
      g.fillStyle = postGrad;
      // Square flat-topped A2 post + stepped detent flange base
      g.beginPath();
      g.moveTo(cx - pw / 2, cy);
      g.lineTo(cx + pw / 2, cy);
      g.lineTo(cx + pw / 2, cy + ring * 0.56);
      g.lineTo(cx + pw * 0.82, cy + ring * 0.62);
      g.lineTo(cx + pw * 0.82, postBotY);
      g.lineTo(cx - pw * 0.82, postBotY);
      g.lineTo(cx - pw * 0.82, cy + ring * 0.62);
      g.lineTo(cx - pw / 2, cy + ring * 0.56);
      g.closePath();
      g.fill();

      // Crisp 1 px top-edge metallic sight-blade glint so post top is unmistakable
      g.strokeStyle = 'rgba(148, 163, 184, 0.48)';
      g.lineWidth = 1.0;
      g.beginPath(); g.moveTo(cx - pw / 2 + 0.5, cy + 0.5); g.lineTo(cx + pw / 2 - 0.5, cy + 0.5); g.stroke();

      // 3. Sharp protective front sight wings flanking the post + FSB bridge
      const earX = pw * 3.15;
      const wingThick = Math.max(4.5, pw * 0.62);
      g.lineWidth = wingThick;
      g.lineCap = 'round';
      g.strokeStyle = '#0c1018';
      g.beginPath();
      g.moveTo(cx - earX * 0.92, postBotY);
      g.quadraticCurveTo(cx - earX * 1.24, cy + ring * 0.24, cx - earX * 0.80, cy - pw * 0.65);
      g.moveTo(cx + earX * 0.92, postBotY);
      g.quadraticCurveTo(cx + earX * 1.24, cy + ring * 0.24, cx + earX * 0.80, cy - pw * 0.65);
      g.stroke();

      // FSB shelf connecting wings at base
      g.fillStyle = '#0a0e15';
      g.fillRect(cx - earX * 1.06, postBotY - wingThick * 0.5, earX * 2.12, ring * 0.28);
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

    if (this._isSteelRunActive()) {
      const sr = scoreSteelRun({
        shots: this.shots,
        zoomPenaltySec: this.zoomPenaltyAccumSec,
        reloadPenaltySec: this.reloadPenaltyAccumSec,
      });
      let prevBest = { score: 0, bestStreak: 0, hits: 0, shots: 0 };
      try {
        prevBest = JSON.parse(localStorage.getItem(STEEL_BEST_KEY) || 'null') || prevBest;
      } catch (_) {}
      const isNewBest = sr.score > 0 && sr.score > (prevBest.score || 0);
      const bestEver = isNewBest
        ? {
            score: sr.score,
            bestStreak: sr.bestStreak,
            hits: sr.summary.hits,
            shots: sr.summary.shots,
            buildLine: `${stats.parts.carrier.shortName} · ${stats.parts.optic.shortName}`,
          }
        : prevBest;
      if (isNewBest) {
        try { localStorage.setItem(STEEL_BEST_KEY, JSON.stringify(bestEver)); } catch (_) {}
      }
      const zeroUsedTxt = this.zeroUI.statusText(stats);
      const buildLine1 = `${stats.parts.carrier.shortName} · ${stats.parts.trigger.shortName} · ${stats.parts.optic.shortName}`;
      const buildLine2 = `${stats.parts.barrel.shortName} · ${stats.parts.buffer.shortName} Buffer · ${stats.parts.gasSystem.shortName} · ${stats.parts.mag.shortName}`;

      this.resultsModalEl.innerHTML = `
        <div class="rr-card" role="dialog" aria-label="Steel Run 60-Second Scorecard" style="border-color:rgba(244,196,90,0.65);box-shadow:0 28px 70px rgba(0,0,0,0.9);">
          <div class="rr-hdr">
            <div>
              <div style="font-family:var(--mono);font-size:10.5px;color:#f4c45a;font-weight:800;letter-spacing:0.06em;">
                ⚡ STEEL RUN (60 SECONDS) · ARIZONA RANGE SCORECARD · ${isNewBest ? '<span style="color:#4ade80;">🏆 NEW PERSONAL BEST!</span>' : 'MODELED'}
              </div>
              <h3 style="font-size:20px;font-weight:900;margin-top:3px;color:#fef08a;">
                ${sr.score.toLocaleString()} PTS <span style="font-size:13px;color:#94a3b8;font-weight:700;">· Best Ever: ${(bestEver.score || 0).toLocaleString()} pts</span>
              </h3>
              <div style="font-size:11.5px;color:#cbd5e1;margin-top:3px;">
                <b>Rifle Build:</b> ${buildLine1}<br>
                <span style="color:#94a3b8;">${buildLine2} · <b>Zero Used:</b> ${zeroUsedTxt}</span>
              </div>
            </div>
            ${verBadge}
          </div>

          <div class="rr-kpis">
            <div class="rr-kpi" style="border-color:rgba(244,196,90,0.38);">
              <div class="rr-kpi-lbl"><span>Score</span><span class="cred-badge modeled">MODELED</span></div>
              <div class="rr-kpi-val" style="color:#fef08a;">${sr.score.toLocaleString()}</div>
              <div class="rr-kpi-sub">Best Ever: ${(bestEver.score || 0).toLocaleString()}</div>
            </div>
            <div class="rr-kpi">
              <div class="rr-kpi-lbl"><span>Hits</span><span class="cred-badge modeled">MODELED</span></div>
              <div class="rr-kpi-val" style="color:#4ade80;">${sr.summary.hits} / ${sr.summary.shots}</div>
              <div class="rr-kpi-sub">25m:${sr.byLane.yd25.hits} · 100m:${sr.byLane.yd100.hits} · 300m:${sr.byLane.yd300.hits}</div>
            </div>
            <div class="rr-kpi">
              <div class="rr-kpi-lbl"><span>Best Streak</span><span class="cred-badge modeled">MODELED</span></div>
              <div class="rr-kpi-val" style="color:#fb923c;">🔥 ${sr.bestStreak}x</div>
              <div class="rr-kpi-sub">${sr.transitions} lane transitions</div>
            </div>
            <div class="rr-kpi">
              <div class="rr-kpi-lbl"><span>Avg Split</span><span class="cred-badge modeled">MODELED</span></div>
              <div class="rr-kpi-val" style="color:#38d6f5;">${sr.summary.shots > 0 ? `${sr.summary.avgSplitSec}s` : '—'}</div>
              <div class="rr-kpi-sub">Zero: ${zeroUsedTxt}</div>
            </div>
          </div>

          <div class="rr-deltas-box">
            <div style="font-family:var(--mono);font-size:10px;font-weight:800;color:#7dd3fc;margin-bottom:4px;">
              BUILD &amp; RUN TELEMETRY (SCREENSHOT OR SAVE SCORECARD):
            </div>
            ${deltaLines.slice(0, 4).map((ln) => `<div class="rr-delta-item">${ln}</div>`).join('')}
            <div style="font-family:var(--mono);font-size:9.5px;color:#64748b;margin-top:5px;">
              U.S. Pat. 11,204,208 B1 · Stripped carrier only · Fit depends on your magazine.
            </div>
          </div>

          <div class="rr-actions">
            <button class="lr-act-btn" id="rr-btn-save-png" style="border-color:#4ade80;color:#86efac;">📸 Save Scorecard PNG</button>
            <button class="lr-act-btn" id="rr-btn-follow-round" style="border-color:#f4c45a;color:#fef08a;">🎥 Follow Round</button>
            <button class="lr-act-btn active" id="rr-btn-reshoot">⚡ Run Again (60s)</button>
            <button class="bb-cta-range" id="rr-btn-swap-bench">🔧 Swap Parts</button>
          </div>
        </div>
      `;

      this.resultsModalEl.classList.remove('hidden');
      this.resultsModalEl.querySelector('#rr-btn-save-png')?.addEventListener('click', () => {
        this._downloadScorecardPng({ sr, bestScore: bestEver.score || 0, buildLine1, buildLine2, zeroUsedTxt, isNewBest });
      });
      this.resultsModalEl.querySelector('#rr-btn-follow-round')?.addEventListener('click', () => {
        this.resultsModalEl.classList.add('hidden');
        this.startBulletReplay();
      });
      this.resultsModalEl.querySelector('#rr-btn-reshoot')?.addEventListener('click', () => {
        this.startNewString();
      });
      this.resultsModalEl.querySelector('#rr-btn-swap-bench')?.addEventListener('click', () => {
        this.exit();
        this.onReturnToBench?.();
      });
      return;
    }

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
          <button class="lr-act-btn" id="rr-btn-follow-round" style="border-color:#f4c45a;color:#fef08a;">🎥 Follow the Round</button>
          <button class="lr-act-btn" id="rr-btn-reshoot">🔄 Shoot Another String</button>
          <button class="bb-cta-range" id="rr-btn-swap-bench">🔧 Back to Bench &amp; Swap Parts</button>
        </div>
      </div>
    `;

    this.resultsModalEl.classList.remove('hidden');

    this.resultsModalEl.querySelector('#rr-btn-follow-round')?.addEventListener('click', () => {
      this.resultsModalEl.classList.add('hidden');
      this.startBulletReplay();
    });
    this.resultsModalEl.querySelector('#rr-btn-reshoot')?.addEventListener('click', () => {
      this.startNewString();
    });
    this.resultsModalEl.querySelector('#rr-btn-swap-bench')?.addEventListener('click', () => {
      this.exit();
      this.onReturnToBench?.();
    });
  }

  _downloadScorecardPng({ sr, bestScore, buildLine1, buildLine2, zeroUsedTxt, isNewBest }) {
    const c = document.createElement('canvas');
    c.width = 1080;
    c.height = 1080;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 1080);
    bg.addColorStop(0, '#090e1a');
    bg.addColorStop(1, '#12192b');
    g.fillStyle = bg;
    g.fillRect(0, 0, 1080, 1080);

    g.strokeStyle = '#f4c45a';
    g.lineWidth = 4;
    g.strokeRect(32, 32, 1016, 1016);

    g.fillStyle = '#f4c45a';
    g.font = '800 24px ui-monospace, Menlo, monospace';
    g.fillText('SPEED-TAC · 60-SECOND STEEL RUN SCORECARD', 76, 98);

    g.fillStyle = isNewBest ? '#4ade80' : '#94a3b8';
    g.font = '800 22px ui-monospace, Menlo, monospace';
    g.fillText(isNewBest ? 'NEW PERSONAL BEST!' : `PERSONAL BEST: ${bestScore.toLocaleString()} PTS`, 76, 138);

    g.fillStyle = '#fef08a';
    g.font = '900 132px system-ui, -apple-system, sans-serif';
    g.fillText(`${sr.score.toLocaleString()}`, 76, 282);
    g.fillStyle = '#cbd5e1';
    g.font = '800 32px ui-monospace, Menlo, monospace';
    g.fillText('POINTS (MODELED ARIZONA RANGE)', 76, 332);

    const drawBox = (x, y, w, h, lbl, val, sub, col) => {
      g.fillStyle = 'rgba(20, 29, 47, 0.95)';
      g.strokeStyle = 'rgba(255,255,255,0.16)';
      g.lineWidth = 2;
      g.fillRect(x, y, w, h);
      g.strokeRect(x, y, w, h);
      g.fillStyle = '#94a3b8';
      g.font = '800 20px ui-monospace, Menlo, monospace';
      g.fillText(lbl, x + 24, y + 40);
      g.fillStyle = col;
      g.font = '900 52px ui-monospace, Menlo, monospace';
      g.fillText(val, x + 24, y + 106);
      g.fillStyle = '#cbd5e1';
      g.font = '600 20px system-ui, sans-serif';
      g.fillText(sub, x + 24, y + 144);
    };
    drawBox(76, 380, 448, 172, 'HITS ON AR500 STEEL', `${sr.summary.hits} / ${sr.summary.shots}`, `25m:${sr.byLane.yd25.hits} · 100m:${sr.byLane.yd100.hits} · 300m:${sr.byLane.yd300.hits}`, '#4ade80');
    drawBox(556, 380, 448, 172, 'BEST STREAK', `${sr.bestStreak}x STREAK`, `${sr.transitions} distance transitions`, '#fb923c');
    drawBox(76, 578, 448, 172, 'AVERAGE SPLIT', sr.summary.shots > 0 ? `${sr.summary.avgSplitSec}s` : '—', `${sr.summary.hitPct}% hit rate`, '#38d6f5');
    drawBox(556, 578, 448, 172, 'ZERO USED', zeroUsedTxt, 'Public marksmanship standard', '#fef08a');

    g.fillStyle = '#f8fafc';
    g.font = '800 28px system-ui, sans-serif';
    g.fillText(`Rifle: ${buildLine1}`, 76, 826);
    g.fillStyle = '#94a3b8';
    g.font = '600 23px system-ui, sans-serif';
    g.fillText(buildLine2, 76, 866);

    g.fillStyle = '#64748b';
    g.font = '700 19px ui-monospace, Menlo, monospace';
    g.fillText('Speed-Tac Dual-Relief Bolt Carrier · U.S. Pat. 11,204,208 B1', 76, 968);
    g.fillText('Stripped carrier only · Fit depends on your magazine.', 76, 1002);

    const a = document.createElement('a');
    a.download = `speedtac-steel-run-${sr.score}.png`;
    a.href = c.toDataURL('image/png');
    a.click();
  }

  // ===========================================================================
  // P5: "RIDE THE BULLET" — 3D SLOW-MO BULLET CAM + SIDE-VIEW TRAJECTORY & MOA CARD
  // ===========================================================================
  _clearBulletReplay3D() {
    if (this._bulletReplay?.group) {
      this.corridorGroup?.remove(this._bulletReplay.group);
      this._bulletReplay.group.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) {
          o.material.map?.dispose?.();
          o.material.dispose?.();
        }
      });
    }
    this._bulletReplay = null;
    document.getElementById('lr-replay-hud-bar')?.remove();
    const ret = this.hudEl?.querySelector('#lr-reticle');
    const vig = this.hudEl?.querySelector('#lr-vignette');
    const btm = this.hudEl?.querySelector('.lr-bottom-bar');
    if (ret) ret.style.opacity = '1';
    if (vig) vig.style.opacity = '1';
    if (btm) btm.style.display = '';
  }

  startBulletReplay() {
    if (!this.active) return;
    const { stats } = this.getBuildAndStats();
    const fallbackNode = this.zeroUI?.active ? this.zeroUI.node : (this.targetNodes[this.selectedLaneIdx] || this.targetNodes[2]);
    const ctx = this._lastShotReplay || {
      stats,
      distanceYd: Math.round(fallbackNode.def.distanceYd),
      node: fallbackNode,
      zeroShift: this.zeroUI?.shiftFor(stats) || { x: 0, y: 0 },
    };

    this._clearBulletReplay3D();
    document.getElementById('lr-trajectory-modal')?.remove();
    this.resultsModalEl?.classList.add('hidden');
    if (this.zeroUI?.modal) this.zeroUI.modal.classList.add('hidden');

    const path = trajectoryPath({
      stats: ctx.stats,
      distanceYd: Math.max(25, ctx.distanceYd),
      zeroShift: ctx.zeroShift,
      stepYd: ctx.distanceYd > 120 ? 5 : 2,
    });

    const ar = this.world?.arCycle3D;
    const sightY = (ar?.boreY ?? 2.40) + 0.96;
    const startZ = (ar?.muzzleZ ?? 11.57);
    const endPos = ctx.node.worldPos;
    const startX = 0;
    const endX = endPos.x;
    const endZ = endPos.z;

    // Vertical exaggeration (8x inches -> world meters) so bullet drop/rise is unmistakable over 300m!
    const VERT_EXAG = 8.0;
    const IN_TO_WORLD_EXAG = 0.0254 * VERT_EXAG;

    const rGrp = new THREE.Group();
    rGrp.name = 'LiveRange_BulletReplayGroup';

    // 1. Thin straight Cyan Line-of-Sight ray from sight axis to target center
    const losGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(startX, sightY, startZ),
      new THREE.Vector3(endX, sightY, endZ),
    ]);
    const losLine = new THREE.Line(
      losGeo,
      new THREE.LineBasicMaterial({ color: 0x38d6f5, transparent: true, opacity: 0.92 })
    );
    rGrp.add(losLine);

    // 2. Exaggerated Gold Parabolic Bullet Arc from trajectoryPath samples
    const maxD = Math.max(1, path.atTarget.distanceYd);
    const ptForSample = (dYd, hIn) => {
      const u = THREE.MathUtils.clamp(dYd / maxD, 0, 1);
      return new THREE.Vector3(
        THREE.MathUtils.lerp(startX, endX, u),
        sightY + hIn * IN_TO_WORLD_EXAG,
        THREE.MathUtils.lerp(startZ, endZ, u)
      );
    };
    const curvePts = path.samples.map((s) => ptForSample(s.distanceYd, s.heightIn));
    const arcCurve = new THREE.CatmullRomCurve3(curvePts);
    const arcTube = new THREE.Mesh(
      new THREE.TubeGeometry(arcCurve, Math.max(24, curvePts.length * 2), 0.018, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xf4c45a, fog: false })
    );
    rGrp.add(arcTube);

    // 3. 3D Milestone Markers: Muzzle, 1st Crossing, High Point, 2nd Crossing, Impact
    const addMarker = (title, sub, dYd, hIn, accentHex) => {
      const p = ptForSample(dYd, hIn);
      const pin = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 10),
        new THREE.MeshBasicMaterial({ color: accentHex, fog: false })
      );
      pin.position.copy(p);
      rGrp.add(pin);
      const sp = makeRangeSignSprite(title, sub, accentHex);
      const sc = Math.max(0.30, 0.24 + (dYd / maxD) * 0.52);
      sp.scale.set(sc * 2.1, sc * 0.58, 1);
      sp.position.set(p.x, p.y + sc * 0.42 + 0.12, p.z);
      rGrp.add(sp);
    };
    addMarker('MUZZLE', `-${path.sightHeightIn.toFixed(1)}" BELOW SIGHTS`, 0, path.samples[0].heightIn, '#f4c45a');
    if (path.crossingsYd[0] !== undefined && path.crossingsYd[0] < maxD - 3) {
      addMarker('1ST CROSSING', `${path.crossingsYd[0]}m · 0.0" ON SIGHTS`, path.crossingsYd[0], 0, '#4ade80');
    }
    if (path.apex && path.apex.heightIn > 0.15 && path.apex.distanceYd > 10 && path.apex.distanceYd < maxD - 8) {
      addMarker('HIGH POINT', `${path.apex.distanceYd}m · +${path.apex.heightIn.toFixed(1)}"`, path.apex.distanceYd, path.apex.heightIn, '#38d6f5');
    }
    if (path.crossingsYd[1] !== undefined && path.crossingsYd[1] < maxD - 3) {
      addMarker('2ND CROSSING', `${path.crossingsYd[1]}m · 0.0" ON SIGHTS`, path.crossingsYd[1], 0, '#4ade80');
    }
    const endH = path.atTarget.heightIn;
    addMarker(
      `IMPACT @ ${maxD}m`,
      `${endH >= 0 ? '+' : ''}${endH.toFixed(1)}" (${(path.atTarget.tofSec * 1000).toFixed(0)} ms)`,
      maxD,
      endH,
      endH < -2.0 ? '#f87171' : '#4ade80'
    );

    // 4. Spinning Copper-Jacketed 5.56mm Bullet + Vapor Ring
    const bulletGrp = new THREE.Group();
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97742, emissive: 0x7c2d12, emissiveIntensity: 0.35, roughness: 0.24, metalness: 0.88, fog: false });
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.13, 14), copperMat);
    shank.rotation.x = Math.PI * 0.5;
    const ogive = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 14), copperMat);
    ogive.rotation.x = Math.PI * 0.5;
    ogive.position.z = 0.125;
    const shockRing = new THREE.Mesh(
      new THREE.RingGeometry(0.055, 0.085, 20),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55, side: THREE.DoubleSide, fog: false })
    );
    bulletGrp.add(shank, ogive, shockRing);
    bulletGrp.position.copy(curvePts[0]);
    rGrp.add(bulletGrp);

    this.corridorGroup?.add(rGrp);

    // Hide 2D reticle, scope mask & bottom fire bar during 3D external bullet-cam flight
    const ret = this.hudEl?.querySelector('#lr-reticle');
    const vig = this.hudEl?.querySelector('#lr-vignette');
    const btm = this.hudEl?.querySelector('.lr-bottom-bar');
    if (ret) ret.style.opacity = '0';
    if (vig) vig.style.opacity = '0';
    if (btm) btm.style.display = 'none';

    const banner = document.createElement('div');
    banner.id = 'lr-replay-hud-bar';
    banner.style.cssText = 'position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:54;background:rgba(9,13,22,0.94);border:1.5px solid #f4c45a;border-radius:999px;padding:7px 14px;display:flex;align-items:center;gap:10px;color:#f8fafc;font-family:var(--mono,monospace);font-size:11.5px;font-weight:800;pointer-events:auto;box-shadow:0 16px 40px rgba(0,0,0,0.75);max-width:calc(100vw - 20px);';
    banner.innerHTML = `
      <span style="color:#f4c45a;">🎥 RIDE THE BULLET</span>
      <span style="color:#7dd3fc;">Cyan = Line of Sight · Gold Arc = Bullet Path (Vertical Scale 8× Exaggerated)</span>
      <button id="lr-btn-skip-replay" style="min-height:44px;padding:4px 12px;border-radius:999px;border:1px solid rgba(255,255,255,0.28);background:rgba(255,255,255,0.10);color:#fff;font-weight:800;cursor:pointer;">Side Card →</button>
    `;
    for (const ev of ['pointerdown', 'pointerup', 'click']) banner.addEventListener(ev, (e) => e.stopPropagation());
    document.body.appendChild(banner);
    banner.querySelector('#lr-btn-skip-replay')?.addEventListener('click', () => {
      this._finishBulletReplayAndShowCard();
    });

    this._bulletReplay = {
      active: true,
      startMs: performance.now(),
      durMs: 2650,
      path,
      arcCurve,
      bulletMesh: bulletGrp,
      group: rGrp,
      stats: ctx.stats,
    };
  }

  _finishBulletReplayAndShowCard() {
    if (!this._bulletReplay) return;
    const { path, stats } = this._bulletReplay;
    this._clearBulletReplay3D();
    this._showTrajectorySideCard(path, stats);
  }

  _showTrajectorySideCard(path, stats) {
    document.getElementById('lr-trajectory-modal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'lr-trajectory-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:58;background:rgba(4,7,14,0.82);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:12px;';
    for (const ev of ['pointerdown', 'pointerup', 'click']) modal.addEventListener(ev, (e) => e.stopPropagation());

    const endD = path.atTarget.distanceYd;
    const endH = path.atTarget.heightIn;
    const holdMoa = path.atTarget.holdMoa;
    let coachHeadline = '';
    if (endH < -1.8 && endD >= 250) {
      coachHeadline = `At ${endD}m the round is ${Math.abs(endH).toFixed(1)} in low (${holdMoa.toFixed(1)} MOA). Hold the second / 300 mark.`;
    } else if (endD <= 35 && endH < -0.4) {
      coachHeadline = `At ${endD}m the round is ${Math.abs(endH).toFixed(1)} in low — it leaves the barrel ${path.sightHeightIn.toFixed(1)} in below your sights. Hold slightly high.`;
    } else if (endH > 0.5) {
      coachHeadline = `At ${endD}m the round is ${endH.toFixed(1)} in high (+${Math.abs(holdMoa).toFixed(1)} MOA) near the top of its arc.`;
    } else {
      coachHeadline = `At ${endD}m point of aim matches point of impact (${endH >= 0 ? '+' : ''}${endH.toFixed(1)} in). Hold dead center.`;
    }

    modal.innerHTML = `
      <div style="width:min(780px,96vw);max-height:92dvh;overflow-y:auto;background:rgba(9,13,22,0.97);border:1px solid rgba(244,196,90,0.58);border-radius:16px;padding:15px 17px;color:#f8fafc;box-shadow:0 24px 64px rgba(0,0,0,0.88);font-family:var(--sans,system-ui);box-sizing:border-box;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
          <div>
            <div style="font-family:var(--mono,monospace);font-size:10px;font-weight:800;color:#f4c45a;letter-spacing:0.08em;">
              RIDE THE BULLET · SIDE-VIEW TRAJECTORY · <span style="color:#94a3b8;">MODELED (${stats.muzzleVelFps} FPS)</span>
            </div>
            <div style="font-size:17px;font-weight:900;color:#fef08a;margin-top:3px;line-height:1.3;">${coachHeadline}</div>
          </div>
          <button id="traj-btn-close" style="min-height:44px;min-width:44px;padding:6px 12px;border-radius:9px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#fff;font-weight:800;cursor:pointer;">&times; Close</button>
        </div>

        <div style="margin-top:10px;background:rgba(4,8,15,0.95);border:1px solid rgba(56,214,245,0.32);border-radius:11px;padding:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-family:var(--mono,monospace);font-size:10px;color:#94a3b8;margin-bottom:4px;">
            <span><b style="color:#38d6f5;">— Line of Sight</b> (straight) &nbsp;·&nbsp; <b style="color:#f4c45a;">⌒ 5.56 Bullet Arc</b></span>
            <span style="color:#fbbf24;">⚠️ Vertical scale exaggerated so inches are visible over ${endD}m</span>
          </div>
          <canvas id="traj-side-canvas" width="720" height="230" style="width:100%;height:auto;display:block;border-radius:7px;"></canvas>
        </div>

        <div style="margin-top:10px;background:linear-gradient(135deg,rgba(56,214,245,0.12),rgba(15,23,42,0.92));border:1px solid rgba(56,214,245,0.38);border-radius:11px;padding:10px 12px;">
          <div style="font-family:var(--mono,monospace);font-size:10.5px;font-weight:900;color:#38d6f5;letter-spacing:0.05em;">
            🧠 THE "1–2–3 INCH" MOA RULE (REMEMBER IT FOREVER):
          </div>
          <div style="font-size:12.5px;color:#e2e8f0;margin-top:4px;line-height:1.45;">
            <b>1 MOA</b> spreads like a cone — about <b>one thumb-width at arm's length</b>:<br>
            <span style="font-family:var(--mono,monospace);color:#fef08a;font-weight:800;">
              ¼" @ 25m &nbsp;·&nbsp; 1" @ 100m &nbsp;·&nbsp; 2" @ 200m &nbsp;·&nbsp; 3" @ 300m
            </span>
            <span style="color:#94a3b8;"> — so ${Math.abs(endH).toFixed(1)}" at ${endD}m = ${Math.abs(holdMoa).toFixed(1)} MOA!</span>
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:12px;">
          <button id="traj-btn-replay" class="lr-act-btn" style="border-color:#f4c45a;color:#fef08a;">🎥 Ride the Bullet Again</button>
          <button id="traj-btn-back" class="bb-cta-range">🎯 Back to Range</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // Draw crisp 2D side-view trajectory diagram with all 5 labeled milestones
    const cv = modal.querySelector('#traj-side-canvas');
    if (cv) {
      const g = cv.getContext('2d');
      const W = cv.width, H = cv.height;
      g.fillStyle = '#060b14';
      g.fillRect(0, 0, W, H);

      const padL = 54, padR = 58, midY = H * 0.44;
      const maxD2 = Math.max(1, path.atTarget.distanceYd);
      const minH = Math.min(-path.sightHeightIn, ...path.samples.map((s) => s.heightIn), -3);
      const maxH = Math.max(2.0, ...path.samples.map((s) => s.heightIn));
      const scaleY = Math.min(18, (H * 0.40) / Math.max(Math.abs(minH), maxH));
      const X = (d) => padL + ((d / maxD2) * (W - padL - padR));
      const Y = (hIn) => midY - hIn * scaleY;

      // Subtle range vertical grid lines
      g.strokeStyle = 'rgba(148,163,184,0.12)';
      g.lineWidth = 1;
      for (const gd of [0, 50, 100, 200, 300].filter((d) => d <= maxD2)) {
        const gx = X(gd);
        g.beginPath(); g.moveTo(gx, 14); g.lineTo(gx, H - 22); g.stroke();
        g.fillStyle = '#64748b';
        g.font = '700 10px ui-monospace, Menlo, monospace';
        g.textAlign = 'center';
        g.fillText(`${gd}m`, gx, H - 8);
      }

      // Straight Cyan Line of Sight
      g.strokeStyle = '#38d6f5';
      g.lineWidth = 1.8;
      g.setLineDash([6, 4]);
      g.beginPath(); g.moveTo(X(0), midY); g.lineTo(X(maxD2), midY); g.stroke();
      g.setLineDash([]);

      // Gold Parabolic Bullet Path
      g.strokeStyle = '#f4c45a';
      g.lineWidth = 3.0;
      g.beginPath();
      path.samples.forEach((s, idx) => {
        if (idx === 0) g.moveTo(X(s.distanceYd), Y(s.heightIn));
        else g.lineTo(X(s.distanceYd), Y(s.heightIn));
      });
      g.stroke();

      const pin = (d, hIn, col, label, above = true) => {
        const px2 = X(d), py2 = Y(hIn);
        g.fillStyle = col;
        g.beginPath(); g.arc(px2, py2, 4.5, 0, Math.PI * 2); g.fill();
        g.font = '800 10.5px ui-monospace, Menlo, monospace';
        g.textAlign = d < maxD2 * 0.12 ? 'left' : (d > maxD2 * 0.88 ? 'right' : 'center');
        g.fillText(label, px2, above ? py2 - 9 : py2 + 15);
      };
      pin(0, path.samples[0].heightIn, '#f4c45a', `Muzzle -${path.sightHeightIn}"`, false);
      if (path.crossingsYd[0] !== undefined && path.crossingsYd[0] < maxD2 - 3) {
        pin(path.crossingsYd[0], 0, '#4ade80', `1st Cross ${path.crossingsYd[0]}m (0")`, true);
      }
      if (path.apex && path.apex.heightIn > 0.15 && path.apex.distanceYd > 10 && path.apex.distanceYd < maxD2 - 8) {
        pin(path.apex.distanceYd, path.apex.heightIn, '#38d6f5', `Apex ${path.apex.distanceYd}m (+${path.apex.heightIn}")`, true);
      }
      if (path.crossingsYd[1] !== undefined && path.crossingsYd[1] < maxD2 - 3) {
        pin(path.crossingsYd[1], 0, '#4ade80', `2nd Cross ${path.crossingsYd[1]}m (0")`, false);
      }
      pin(maxD2, endH, endH < -2 ? '#f87171' : '#4ade80', `Impact ${maxD2}m (${endH >= 0 ? '+' : ''}${endH}")`, endH >= 0);
    }

    modal.querySelector('#traj-btn-close')?.addEventListener('click', () => modal.remove());
    modal.querySelector('#traj-btn-back')?.addEventListener('click', () => modal.remove());
    modal.querySelector('#traj-btn-replay')?.addEventListener('click', () => {
      modal.remove();
      this.startBulletReplay();
    });
  }
  // ===========================================================================
  // 60-FPS LIVE RANGE CAMERA, SWAY, BREATH, RECOIL & TARGET PHYSICS UPDATE
  // ===========================================================================
  update(dt) {
    if (!this.active) return false;
    const sdt = Math.min(0.05, dt || 0.016);
    this.rangeElapsed += sdt;

    // P5: Active 3D Slow-Motion "Ride the Bullet" Camera Chase!
    if (this._bulletReplay?.active) {
      const rep = this._bulletReplay;
      const u = THREE.MathUtils.clamp((performance.now() - rep.startMs) / rep.durMs, 0, 1);
      const pos = rep.arcCurve.getPointAt(u);
      const tan = rep.arcCurve.getTangentAt(Math.min(0.999, u)).normalize();
      rep.bulletMesh.position.copy(pos);
      rep.bulletMesh.lookAt(pos.clone().add(tan));
      rep.bulletMesh.rotateZ(u * 48.0); // Rifling spin!

      const sideRight = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const aspect = (window.innerWidth || 1280) / Math.max(1, window.innerHeight || 720);
      const sideDist = aspect < 0.8 ? 0.34 : 0.82;
      const backDist = aspect < 0.8 ? -1.45 : -1.25;
      this.camera.fov = aspect < 0.8 ? 44 : 38;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(pos)
        .addScaledVector(sideRight, sideDist)
        .addScaledVector(tan, backDist)
        .add(new THREE.Vector3(0, 0.22, 0));
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(pos.clone().addScaledVector(tan, 1.8));

      if (u >= 1.0) {
        this._finishBulletReplayAndShowCard();
      }
      return true;
    }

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

    // Keep first-shot / Steel Run timer parked until the shooter actually moves aim or fires!
    if (!this._aimMovedInString && this.shots.length === 0) {
      this.stringStartTime = this.rangeElapsed;
    } else if (this._isSteelRunActive()) {
      const rem = this._steelRunRemainingSec();
      const timerEl = this.hudEl?.querySelector('#lr-lbl-timer');
      if (timerEl) {
        timerEl.textContent = `${rem.toFixed(1)}s`;
        timerEl.style.color = rem <= 10 ? '#f87171' : (rem <= 20 ? '#fbbf24' : '#f8fafc');
      }
      if (rem <= 0 && !this._steelRunFinished) {
        this._steelRunFinished = true;
        this._playSteelRunBuzzer();
        this.showResultsCard();
      }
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
      stanceMult: (this.zeroUI.active || this.supportedPosition) ? ZERO.supported_sway_mult : 1.0,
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

    // 6. Animate AR500 Steel Plate Spring Swing, Berm Dust Puffs & Corner-of-Eye Brass!
    for (const node of this.targetNodes) {
      if (Math.abs(node.swingAngle) > 0.001 || Math.abs(node.swingVel) > 0.001) {
        node.swingAngle += node.swingVel * sdt;
        node.swingVel += (-38.0 * node.swingAngle - 5.2 * node.swingVel) * sdt;
        node.platePivot.rotation.x = -Math.max(-0.52, Math.min(0.72, node.swingAngle));
      }
    }

    if (this._dustPuffs?.length) {
      for (let i = this._dustPuffs.length - 1; i >= 0; i--) {
        const dp = this._dustPuffs[i];
        dp.age += sdt;
        if (dp.age >= dp.life) {
          this.fxGroup?.remove(dp.mesh);
          dp.mesh.geometry?.dispose?.();
          dp.mesh.material?.dispose?.();
          this._dustPuffs.splice(i, 1);
          continue;
        }
        const u = dp.age / dp.life;
        dp.mesh.position.x += dp.vx * sdt;
        dp.mesh.position.y += dp.vy * (1.0 - u * 0.65) * sdt;
        dp.mesh.position.z += dp.vz * sdt;
        dp.mesh.scale.setScalar(1.0 + u * 2.1);
        dp.mesh.material.opacity = 0.72 * (1.0 - u) * (1.0 - u);
      }
    }

    if (this._brassCases?.length) {
      for (let i = this._brassCases.length - 1; i >= 0; i--) {
        const bc = this._brassCases[i];
        bc.age += sdt;
        if (bc.age >= bc.life) {
          this.fxGroup?.remove(bc.mesh);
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

    // P3: Dynamic off-axis eye-box & scope shadow driven by angular aim velocity and recoil impulse
    const dYawRate = THREE.MathUtils.clamp((totalYawRad - (this._prevTotalYaw || totalYawRad)) / Math.max(0.008, sdt), -1.8, 1.8);
    const dPitchRate = THREE.MathUtils.clamp((totalPitchRad - (this._prevTotalPitch || totalPitchRad)) / Math.max(0.008, sdt), -1.8, 1.8);
    this._prevTotalYaw = totalYawRad;
    this._prevTotalPitch = totalPitchRad;
    const targetShX = THREE.MathUtils.clamp(dYawRate * 0.42, -0.55, 0.55);
    const targetShY = THREE.MathUtils.clamp(-dPitchRate * 0.42, -0.55, 0.55);
    const shBlend = Math.min(1.0, sdt * 11.0);
    this._eyeShadowX = (this._eyeShadowX || 0) + (targetShX - (this._eyeShadowX || 0)) * shBlend;
    this._eyeShadowY = (this._eyeShadowY || 0) + (targetShY - (this._eyeShadowY || 0)) * shBlend;
    this._eyeShadowTight = Math.min(0.85, this.recoilBackZ * 4.5 + Math.hypot(this._eyeShadowX, this._eyeShadowY) * 0.65);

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
