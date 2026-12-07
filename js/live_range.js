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
  SHOOTER,
  PRESS,
  CARRIER_FINISHES,
  BARREL_LININGS,
  hashBuildSeed,
  createSeededRng,
  computeSwayAndBreathMoa,
  breathPhaseStep,
  breathState,
  decayBarrelHeat,
  addShotHeat,
  evaluateExternalBallistics,
  windDriftMoa,
  moaToInches,
  inchesToMoa,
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
  triggerTrack,
  triggerFeel,
  evaluatePress,
  evaluateFollowThrough,
  explainShot,
  ZERO,
  STEEL_RUN,
  scoreSteelRun,
  graphFromBuild,
  swapPart,
  getOpticSpec,
  getMuzzleDustFactor,
  getPostureBiomechanics,
  evaluateAssemblyPhysics,
} from './engine/index.js';
import { ZeroRangeUI } from './range/zero_range_ui.js';

const STEEL_BEST_KEY = 'speedtac.steelRunBest.v1';
const DUEL_BEST_KEY = 'speedtac.duelBest.v1';
const STAR_BEST_KEY = 'speedtac.texasStarBest.v1';
const DRILL_BEST_KEY = 'speedtac.reloadDrillBest.v1';

export const AMMO_LOADS = {
  m193_55: { id: 'm193_55', shortName: '55gr M193', label: '55gr M193 Ball', grain: 55, baseMvFps: 2970, sdFps: 18.5, dispMult: 1.00 },
  m855_62: { id: 'm855_62', shortName: '62gr M855', label: '62gr M855 Green Tip', grain: 62, baseMvFps: 2880, sdFps: 15.5, dispMult: 1.03 },
  otm_77:  { id: 'otm_77',  shortName: '77gr OTM',  label: '77gr OTM Match', grain: 77, baseMvFps: 2720, sdFps: 8.2,  dispMult: 0.82 },
};

export const HANGOUT_MODES = [
  { id: 'free_chrono',    shortLabel: '1·Free',  title: 'Free Shoot & Chrono (25m-300m)' },
  { id: 'precision_zero', shortLabel: '2·Zero',  title: 'Precision Zero (25m/100m + Turrets)' },
  { id: 'dueling_tree',   shortLabel: '3·Duel',  title: 'Dueling Tree (6 Reactive Paddles)' },
  { id: 'texas_star',     shortLabel: '4·Star',  title: 'Texas Star (5 Spinning Latched Plates)' },
  { id: 'reload_drill',   shortLabel: '5·Drill', title: 'Closed-Bolt 30-Rd Reload Drill (Pat. 11,204,208 B1)' },
];

export const TACTICAL_POSTURES = {
  standing: {
    id: 'standing',
    label: 'Standing',
    shortLabel: 'Stand 1.62m',
    heightM: 1.62,
    eyeDeltaY: 0.0,
    eyeDeltaZ: 0.0,
    swayMult: 1.00,
    recoilRecoveryMult: 1.00,
    enginePosId: 'standing_unsupported',
  },
  kneeling: {
    id: 'kneeling',
    label: 'Kneeling',
    shortLabel: 'Kneel 1.12m',
    heightM: 1.12,
    eyeDeltaY: -0.50,
    eyeDeltaZ: 0.0,
    swayMult: 0.72,
    recoilRecoveryMult: 1.18,
    enginePosId: 'kneeling_unsupported',
  },
  prone: {
    id: 'prone',
    label: 'Prone',
    shortLabel: 'Prone 0.30m',
    heightM: 0.30,
    eyeDeltaY: -1.78,
    eyeDeltaZ: 22.56,
    swayMult: 0.42,
    recoilRecoveryMult: 1.48,
    enginePosId: 'prone_unsupported',
  },
  sandbag_rest: {
    id: 'sandbag_rest',
    label: 'Sandbag Rest',
    shortLabel: 'Bags 1.22m',
    heightM: 1.22,
    eyeDeltaY: -0.40,
    eyeDeltaZ: 0.0,
    swayMult: 0.30,
    recoilRecoveryMult: 1.65,
    enginePosId: 'prone_supported',
  },
};

export const POSTURE_CYCLE_ORDER = ['standing', 'kneeling', 'prone'];

const MOA_TO_RAD = (Math.PI / 180) / 60; // 0.0002908882 rad per MOA
const RAD_TO_MOA = 1.0 / MOA_TO_RAD;

// 3D placement only. Distance and plate size come from the engine's TARGET_LANES.
const LANE_VISUALS = {
  yd25:  { zDistFromEye: 34.2,  yawDeg: 6.2 },   // Right bay (+X), clear ahead of forward Prone mat (Z=26.85m)
  yd100: { zDistFromEye: 54.0,  yawDeg: 0.0 },   // Center bay
  yd300: { zDistFromEye: 126.0, yawDeg: -5.6 },  // Left bay (-X)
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
    this.rangeMode = 'free_chrono'; // 'free_chrono' | 'precision_zero' | 'dueling_tree' | 'texas_star' | 'reload_drill' | 'steel_run' | 'group_5'
    this.targetShotsPerString = RANGE.shots_per_string;
    this.selectedLaneIdx = 1; // Default 100 YD center gong!
    this.magRoundsLeft = 30;
    this._steelRunFinished = false;

    // V3 Visceral Ballistics, Chronograph, Wind, 3D Rifle Rig & Reactive Modes State
    this.ammoId = 'm193_55';
    this.chronoShots = []; // { mvFps, energyFtLb, tofMs, distanceYd, ammoId }
    this._chronoRng = createSeededRng(90210);
    this.baseWindMph = 6.5;      // Right-to-left Maricopa desert breeze (+mph pushes bullet left/+X)
    this.currentWindMph = 6.5;
    this.barrelTempF = 78.0;     // Ambient Arizona morning 78 F; climbs ~14 F per shot, shimmers > 280 F (15+ rapid rds)
    this.rideBulletAuto = false; // Optional Slow-Mo Action Cam toggle on every shot

    // Bench-to-Shoulder transition & 3D First-Person Rifle Rig state
    this._shoulderGlide = null; // { t0, dur, fromPos, fromQuat }
    this.fpRifleGroup = null;
    this._fpExternalRig = null;
    this._fpFallbackNodes = null;
    this._fpBoltCarrierZ = 0;
    this._fpRecoilKickZ = 0;
    this._fpRecoilPitch = 0;
    this._fpRecoilRoll = 0;
    this._fpSwayLagX = 0;
    this._fpSwayLagY = 0;
    this._fpMuzzleFlashAlpha = 0;
    this._fpChronoCanvas = null;
    this._fpChronoTex = null;
    this._fpCam = null;
    this._periphCam = null;
    this._scopeLensRT = null;
    this._pipOrthoScene = null;
    this._pipOrthoCam = null;
    this._pipLensMesh = null;
    this._inCustomPass = false;
    this._prevSceneOnAfterRender = null;

    // Real-time stepped projectiles, supersonic vapor traces, sparks & wind flags
    this._inFlightProjectiles = [];
    this.inFlightProjectiles = this._inFlightProjectiles;
    this.projectiles = this._inFlightProjectiles;
    this._vaporTraces = [];
    this.vaporTraces = this._vaporTraces;
    this._sparks = [];
    this._rangeWindFlags = [];
    this.windFlags = this._rangeWindFlags;
    this._fallingStarPlates = [];
    this._totalProjectilesSpawned = 0;
    this._totalVaporTracesSpawned = 0;
    this._totalBrassSpawned = 0;

    // Reactive target states (Dueling Tree, Texas Star, Closed-Bolt Reload Drill)
    this.duelingTreeGroup = null;
    this.duelingTreePaddles = [];
    this.duelingTreeState = { active: false, started: false, startT: 0, elapsedSec: 0, cleared: false, bestSec: null, parSec: 5.5 };
    this.texasStarGroup = null;
    this.texasStarHub = null;
    this.texasStarPlates = [];
    this.texasStarState = { active: false, started: false, startT: 0, elapsedSec: 0, cleared: false, bestSec: null, hubAngle: 0, hubOmega: 0 };
    this.reloadDrillState = {
      stage: 'ready_shot1', // 'ready_shot1' | 'need_drop' | 'need_seat' | 'hit_3_plates' | 'complete'
      started: false,
      startT: 0,
      shot1Split: null,
      reloadSplit: null,
      platesHitAfterReload: 0,
      totalSec: null,
      bestByCarrier: {},
    };

    // Aim & Recoil state (radians: yawLeft > 0 = left/+X, pitchUp > 0 = up/+Y)
    this.userYawRad = 0.0;
    this.userPitchRad = 0.0;
    this.recoilPitchRad = 0.0;
    this.recoilYawRad = 0.0;
    this.recoilBackZ = 0.0;

    // Breath & Fatigue state (synced with Engine 2.2 breathPhaseStep / breathState)
    this.rangeElapsed = 0.0;
    this.breathPhase = 0.12;
    this.breathHolding = false;
    this.holdElapsed = 0.0;
    this.lungStamina = 1.0;
    this.exhaustedTimer = 0.0;
    this.fatigueAccum = 0.0;
    this.positionId = 'standing_unsupported';
    this.postureId = 'standing';
    this._prevNonBagPostureId = 'standing';
    this._postureEyeOffsetY = 0.0;
    this._postureEyeOffsetZ = 0.0;
    this.adsActive = true;
    this._adsBlend = 1.0;
    this._proneDustAlpha = 0.0;
    this._proneDustBlastCount = 0;
    this._everywhereDirtHits = 0;
    this.v4MuzzleDeviceId = 'muzzle_brake_3chamber';
    this.v4SuppressorId = null;
    this._lastMuzzleBlast = null;
    this._corkboardShots = [];
    this._corkboardTotalShots = 0;
    this._corkboardTotalHits = 0;
    this._corkboardBestDistYd = 0;
    this._aimHintTimer = null;
    this._aimHintFadeTimer = null;
    this.shooterProfile = { hand: 'right', breathPattern: 'vertical', kit: 'slick', nerves: 0 };
    this.fineRedDot = false;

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
    this._trackRng = createSeededRng(54321);
    this._lastUpdateWallMs = 0;

    // Engine 3.2 Trigger Feel, Riding the Reset, Smooth Aim & Closed-Bolt Proving state
    this._trigTrack = null;
    this._trigFeel = null;
    this._trigPtr = null;
    this._trigHeld = null;
    this._trigMustLift = false;
    this._trigKnob = { y: 0, x: 0, ty: 0, tx: 0, squash: 0 };
    this._followThrough = null;
    this._followThroughPenaltyMult = 1.0;
    this._lastPressResult = null;
    this._lastShotWhy = null;
    this._spaceSqueeze = null;
    this._glide = null;
    this._aimTravel = 0;
    this._lastAimMoveT = 0;
    this._lastAimPtrTs = 0;
    this._rangeDragging = false;
    this._breathPadPtr = null;
    this._breathPadLast = null;
    this._gp = { on: false, hold: false, pad: null, btn: {}, rt: 0 };
    this._provingMagState = 'latched'; // 'dropped' | 'stalled' | 'latched'
    this._provingAnimPct = 100;
    this._lastBuildSig = '';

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

      /* Both-Eyes-Open Peripheral Awareness Vignette (See-through around optic - zero opaque black walls!) */
      #live-range-overlay,
      #lr-vignette {
        position: absolute;
        inset: 0;
        background: radial-gradient(circle at 50% 50%, rgba(0, 0, 0, 0) 64%, rgba(4, 7, 13, 0.14) 86%, rgba(3, 5, 10, 0.32) 100%);
        pointer-events: none;
        transition: opacity 0.2s ease;
      }
      #lr-vignette.wide-view {
        background: radial-gradient(circle at 50% 50%, rgba(0, 0, 0, 0) 68%, rgba(4, 7, 13, 0.12) 88%, rgba(3, 5, 10, 0.26) 100%);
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
      #lr-prone-dust-blast {
        position: absolute;
        inset: 0;
        pointer-events: none;
        opacity: 0;
        background:
          radial-gradient(ellipse 95% 65% at 50% 78%, rgba(214, 182, 134, 0.86), rgba(180, 144, 96, 0.48) 48%, rgba(164, 128, 82, 0.12) 82%, transparent 100%),
          radial-gradient(circle at 28% 66%, rgba(228, 202, 162, 0.55), transparent 52%),
          radial-gradient(circle at 74% 62%, rgba(218, 188, 142, 0.50), transparent 48%);
        transition: opacity 0.06s linear;
        z-index: 4;
      }
      #lr-btn-posture {
        min-height: 46px;
        padding: 0 11px;
        border-color: rgba(56, 214, 245, 0.52);
        color: #e0f2fe;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
      }
      #lr-btn-posture.rested {
        border-color: rgba(74, 222, 128, 0.72);
        color: #bbf7d0;
        background: rgba(20, 83, 45, 0.55);
      }
      #lr-btn-doors {
        min-height: 46px;
        padding: 0 12px;
        border-color: #f4c45a;
        color: #fef08a;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
      }

      /* Compact Unified Top Bar + Inline Mode Strip (<= 96px total height including coach strip!) */
      .lr-top-bar {
        position: absolute;
        top: 4px;
        left: 8px;
        right: 8px;
        min-height: 48px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 5px;
        flex-wrap: nowrap;
        background: rgba(8, 12, 20, 0.86);
        border: 1px solid rgba(212, 168, 87, 0.34);
        border-radius: 12px;
        padding: 2px 6px;
        backdrop-filter: blur(12px);
        pointer-events: auto;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        box-sizing: border-box;
      }
      .lr-strip-lanes, .lr-strip-stats {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-wrap: nowrap;
        min-width: 0;
      }
      .lr-strip-stats {
        flex: 0 1 auto;
        justify-content: flex-end;
      }
      .lr-lane-btn {
        background: rgba(255, 255, 255, 0.07);
        border: 1px solid rgba(255, 255, 255, 0.18);
        color: #cbd5e1;
        border-radius: 9px;
        height: 44px;
        min-height: 44px;
        min-width: 44px;
        padding: 0 8px;
        font-family: var(--mono, monospace);
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .lr-lane-btn.active {
        background: rgba(244, 196, 90, 0.24);
        border-color: #f4c45a;
        color: #fef08a;
      }
      .lr-live-tally {
        font-family: var(--mono, monospace);
        font-size: 11px;
        font-weight: 800;
        color: #f8fafc;
        padding: 0 5px;
        white-space: nowrap;
        min-width: 0;
      }
      .lr-metric {
        font-family: var(--mono, monospace);
        font-size: 10.5px;
        color: #cbd5e1;
        padding: 2px 5px;
        white-space: nowrap;
      }
      .lr-metric b { color: #f8fafc; }

      /* 5-Mode Hangout Sandbox Strip (#lr-mode-bar) - docked inline on Desktop so top HUD <= 90px! */
      #lr-mode-bar {
        display: flex;
        align-items: center;
        gap: 4px;
        overflow-x: auto;
        scrollbar-width: none;
        padding: 0 4px;
        pointer-events: auto;
        z-index: 6;
        box-sizing: border-box;
        flex: 1 1 auto;
        justify-content: center;
        min-width: 0;
      }
      #lr-mode-bar::-webkit-scrollbar { display: none; }
      .lr-mode-pill {
        min-height: 44px;
        min-width: 44px;
        padding: 0 8px;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(16, 24, 38, 0.88);
        color: #cbd5e1;
        font-family: var(--mono, monospace);
        font-size: 10px;
        font-weight: 800;
        white-space: nowrap;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 3px;
        flex-shrink: 0;
      }
      .lr-mode-pill:hover { border-color: rgba(244, 196, 90, 0.65); color: #fef08a; }
      .lr-mode-pill.active {
        background: linear-gradient(180deg, rgba(244, 196, 90, 0.28), rgba(217, 164, 65, 0.16));
        border-color: #f4c45a;
        color: #fef08a;
        box-shadow: 0 0 12px rgba(244, 196, 90, 0.20);
      }
      .lr-mode-pill.cam.active {
        border-color: #38d6f5;
        background: rgba(56, 214, 245, 0.22);
        color: #e0f2fe;
      }

      /* Compact Untruncated Coach Strip right under unified top bar (total top HUD <= 90px!) */
      #lr-coach-strip {
        position: absolute;
        top: 55px;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        max-width: min(860px, calc(100vw - 24px));
        padding: 4px 13px;
        border-radius: 999px;
        background: rgba(9, 14, 24, 0.86);
        border: 1px solid rgba(148, 163, 184, 0.28);
        color: #e2e8f0;
        font-size: 11px;
        line-height: 1.25;
        backdrop-filter: blur(8px);
        pointer-events: auto;
        cursor: pointer;
        transition: opacity 0.18s ease, border-color 0.18s ease;
        z-index: 4;
      }
      #lr-coach-strip.good { border-color: rgba(74, 222, 128, 0.65); }
      #lr-coach-strip.mid  { border-color: rgba(244, 196, 90, 0.65); }
      #lr-coach-strip.miss { border-color: rgba(248, 113, 113, 0.68); }
      #lr-shot-banner {
        font-weight: 700;
        white-space: normal;
        overflow: visible;
        text-overflow: clip;
        text-align: center;
        min-width: 0;
      }
      #lr-shot-banner b { color: #fef08a; font-weight: 800; }
      #lr-coach-strip.good #lr-shot-banner b { color: #86efac; }
      #lr-coach-strip.miss #lr-shot-banner b { color: #fca5a5; }
      #lr-press-pill {
        display: none;
        align-items: center;
        gap: 5px;
        font-family: var(--mono, monospace);
        font-size: 10.5px;
        font-weight: 800;
        color: #f4c45a;
        padding-left: 7px;
        border-left: 1px solid rgba(255, 255, 255, 0.15);
        flex-shrink: 0;
      }
      #lr-press-trace {
        width: 42px;
        height: 16px;
        display: block;
      }

      /* Setup / Gear Sheet (#lr-details-drawer) */
      .lr-gauges {
        position: absolute;
        right: 8px;
        top: 62px;
        display: flex;
        flex-direction: column;
        gap: 9px;
        background: rgba(9, 13, 22, 0.96);
        border: 1px solid rgba(56, 214, 245, 0.38);
        border-radius: 14px;
        padding: 12px;
        width: min(312px, calc(100vw - 16px));
        max-height: calc(100dvh - 76px);
        overflow-y: auto;
        backdrop-filter: blur(14px);
        pointer-events: auto;
        z-index: 12;
        box-shadow: 0 18px 44px rgba(0, 0, 0, 0.80);
        box-sizing: border-box;
      }
      .lr-gauges.hidden { display: none !important; }
      .lr-setup-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        color: #cbd5e1;
      }
      .lr-setup-select {
        background: rgba(18, 26, 42, 0.95);
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.20);
        border-radius: 9px;
        min-height: 42px;
        padding: 0 10px;
        font-size: 12px;
        font-weight: 700;
        flex: 1 1 auto;
        max-width: 185px;
      }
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

      /* Bottom Two-Thumb Controls: Left Thumb = Breath Pause Pad, Right Thumb = Fast FIRE or Slide-Down TRIGGER */
      .lr-bottom-bar {
        position: absolute;
        left: 10px;
        right: 10px;
        bottom: max(10px, env(safe-area-inset-bottom, 10px));
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 10px;
        pointer-events: none;
      }
      .lr-thumb-left, .lr-thumb-right {
        display: flex;
        flex-direction: column;
        gap: 7px;
        pointer-events: auto;
      }
      .lr-thumb-left { align-items: flex-start; }
      .lr-thumb-right { align-items: flex-end; }

      .lr-breath-pad {
        position: relative;
        width: 126px;
        height: 76px;
        min-width: 112px;
        min-height: 68px;
        border-radius: 16px;
        background: rgba(10, 16, 28, 0.88);
        border: 1.5px solid rgba(148, 163, 184, 0.34);
        color: #e2e8f0;
        padding: 8px 10px 8px 22px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        justify-content: center;
        gap: 2px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.60);
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
        text-align: left;
      }
      .lr-lung-well {
        position: absolute;
        left: 8px;
        top: 10px;
        bottom: 10px;
        width: 6px;
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.10);
        overflow: hidden;
      }
      .lr-lung-fill {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 30%;
        background: #94a3b8;
        border-radius: 4px;
      }
      .lr-breath-pad.pause {
        border-color: rgba(74, 222, 128, 0.72);
        box-shadow: 0 0 18px rgba(74, 222, 128, 0.22);
      }
      .lr-breath-pad.pause .lr-lung-fill { background: #4ade80; }
      .lr-breath-pad.active {
        background: rgba(16, 36, 48, 0.92);
        border-color: #38d6f5;
        box-shadow: 0 0 20px rgba(56, 214, 245, 0.35);
      }
      .lr-breath-pad.active .lr-lung-fill { background: #38d6f5; }
      .lr-breath-pad.gasp {
        border-color: #ef4444;
        color: #fecaca;
      }
      .lr-breath-pad.gasp .lr-lung-fill { background: #ef4444; }
      #lr-breath-btn-txt {
        font-size: 12px;
        font-weight: 800;
        line-height: 1.15;
        color: #f8fafc;
      }
      #lr-breath-sub {
        font-family: var(--mono, monospace);
        font-size: 10px;
        color: #94a3b8;
      }

      /* Mode 1 (Steel Run): Fast 82x82 circular FIRE button */
      .lr-fire-btn {
        width: 84px;
        height: 84px;
        min-width: 76px;
        min-height: 76px;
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
        touch-action: none;
        transition: transform 0.06s ease;
      }
      .lr-fire-btn:active, .lr-fire-btn.pressed {
        transform: scale(0.93);
        background: radial-gradient(circle at 50% 50%, #ef4444, #7f1d1d);
      }

      /* Engine 3.2 Side-View Trigger Blade & Feel Gauge Pod (active in ALL modes) */
      .lr-trig-slide {
        position: relative;
        width: 120px;
        height: 194px;
        min-width: 108px;
        min-height: 152px;
        border-radius: 18px;
        background: radial-gradient(120% 90% at 50% 10%, rgba(26, 32, 24, 0.94), rgba(10, 14, 20, 0.95));
        border: 1.5px solid rgba(244, 196, 90, 0.48);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.68);
        cursor: ns-resize;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
        overflow: hidden;
      }
      .lr-trig-slide::before {
        content: 'TRIGGER';
        position: absolute;
        top: 6px;
        left: 0;
        right: 0;
        text-align: center;
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.14em;
        color: #94a3b8;
        pointer-events: none;
        z-index: 2;
      }
      .lr-trig-slide.live { border-color: #f4c45a; box-shadow: 0 0 20px rgba(244, 196, 90, 0.25); }
      .lr-trig-slide.hold { border-color: #4ade80; box-shadow: 0 0 22px rgba(74, 222, 128, 0.28); }
      #lr-trig-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
      #lr-trig-rail, #lr-trig-wall, #lr-trig-knob, #lr-trig-cap, #lr-fire-icon, #lr-fire-btn-txt {
        display: none !important;
      }

      /* Compact Ammo & Wind Pill Strip (#lr-chrono-pod) - 3D XERO CHRONO renders FPS/SD/ES/FT-LB/ms on bench! */
      .lr-chrono-card {
        width: auto;
        max-width: calc(100vw - 144px);
        background: rgba(8, 13, 22, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.32);
        border-radius: 999px;
        padding: 2px 6px;
        backdrop-filter: blur(10px);
        box-shadow: 0 8px 22px rgba(0, 0, 0, 0.52);
        display: inline-flex;
        flex-direction: row;
        align-items: center;
        gap: 5px;
        box-sizing: border-box;
      }
      .lr-chrono-legacy-telemetry {
        display: none !important;
      }
      .lr-ammo-row {
        display: inline-flex;
        align-items: center;
        gap: 3px;
      }
      .lr-ammo-btn {
        min-height: 44px;
        min-width: 48px;
        border-radius: 999px;
        border: 1px solid rgba(148, 163, 184, 0.26);
        background: rgba(15, 23, 38, 0.92);
        color: #cbd5e1;
        font-family: var(--mono, monospace);
        font-size: 10px;
        font-weight: 800;
        padding: 0 8px;
        cursor: pointer;
        white-space: nowrap;
      }
      .lr-ammo-btn.active {
        border-color: #d4a857;
        background: rgba(212, 168, 87, 0.22);
        color: #fef08a;
      }
      .lr-wind-chip {
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        font-weight: 800;
        color: #7dd3fc;
        padding: 0 7px 0 3px;
        white-space: nowrap;
      }

      /* 1-Tap Closed-Bolt 30-Rd Reload Proving Widget - auto-collapses into 1-line pill unless reload_drill or unlatched! */
      .lr-proving-card {
        width: min(304px, calc(100vw - 144px));
        background: rgba(9, 14, 24, 0.90);
        border: 1px solid rgba(244, 196, 90, 0.42);
        border-radius: 13px;
        padding: 7px 9px;
        backdrop-filter: blur(10px);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.62);
        display: flex;
        flex-direction: column;
        gap: 5px;
        box-sizing: border-box;
      }
      .lr-proving-card.compact {
        width: auto;
        max-width: calc(100vw - 144px);
        flex-direction: row;
        align-items: center;
        gap: 6px;
        padding: 2px 6px 2px 11px;
        border-radius: 999px;
      }
      .lr-proving-card.compact .lr-proving-hdr,
      .lr-proving-card.compact .lr-proving-sub,
      .lr-proving-card.compact .lr-proving-track,
      .lr-proving-card.compact #lr-prove-seat,
      .lr-proving-card.compact #lr-prove-slap {
        display: none !important;
      }
      .lr-proving-card.compact .lr-proving-status {
        font-size: 9.5px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 168px;
      }
      .lr-proving-card.compact .lr-proving-btns {
        gap: 0;
        flex-shrink: 0;
      }
      .lr-proving-card.compact #lr-prove-drop {
        min-height: 44px;
        min-width: 68px;
        border-radius: 999px;
        padding: 0 10px;
        font-size: 9.5px;
      }
      .lr-proving-hdr {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        font-weight: 800;
        color: #f4c45a;
        letter-spacing: 0.05em;
      }
      .lr-proving-badge {
        padding: 1px 6px;
        border-radius: 999px;
        font-size: 8.5px;
        font-weight: 900;
        white-space: nowrap;
      }
      .lr-proving-badge.verified {
        background: rgba(244, 196, 90, 0.20);
        border: 1px solid #f4c45a;
        color: #fef08a;
      }
      .lr-proving-badge.modeled {
        background: rgba(148, 163, 184, 0.16);
        border: 1px solid rgba(148, 163, 184, 0.35);
        color: #cbd5e1;
      }
      .lr-proving-sub {
        font-size: 10.5px;
        font-weight: 700;
        color: #e2e8f0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .lr-proving-track {
        position: relative;
        height: 8px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.10);
        overflow: hidden;
      }
      .lr-proving-fill {
        height: 100%;
        border-radius: 999px;
        transition: width 0.18s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease;
      }
      .lr-proving-status {
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        font-weight: 800;
        line-height: 1.25;
      }
      .lr-proving-btns {
        display: flex;
        gap: 5px;
      }
      .lr-prove-btn {
        flex: 1;
        min-height: 44px;
        min-width: 44px;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(18, 27, 44, 0.94);
        color: #f8fafc;
        font-family: var(--mono, monospace);
        font-size: 10.5px;
        font-weight: 800;
        padding: 0 7px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        text-align: center;
      }
      .lr-prove-btn.seat {
        border-color: rgba(244, 196, 90, 0.68);
        background: rgba(244, 196, 90, 0.18);
        color: #fef08a;
      }
      .lr-prove-btn.slap {
        border-color: rgba(248, 113, 113, 0.78);
        background: rgba(220, 38, 38, 0.24);
        color: #fecaca;
      }
      .lr-quick-swap-row {
        display: flex;
        gap: 4px;
        flex-wrap: nowrap;
      }
      .lr-qswap-btn {
        flex: 1;
        min-height: 44px;
        min-width: 44px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.26);
        background: rgba(15, 23, 38, 0.90);
        color: #cbd5e1;
        font-family: var(--mono, monospace);
        font-size: 9.5px;
        font-weight: 800;
        padding: 0 5px;
        cursor: pointer;
      }
      .lr-qswap-btn.active {
        border-color: #38d6f5;
        background: rgba(56, 214, 245, 0.18);
        color: #e0f2fe;
      }
      .lr-qswap-btn.gold.active {
        border-color: #f4c45a;
        background: rgba(244, 196, 90, 0.22);
        color: #fef08a;
      }
      #lr-aim-hint {
        position: absolute;
        left: 50%;
        bottom: 108px;
        top: auto;
        transform: translateX(-50%);
        z-index: 3;
        pointer-events: none;
        text-align: center;
        padding: 10px 15px;
        border-radius: 13px;
        background: rgba(9, 14, 24, 0.78);
        border: 1px solid rgba(244, 196, 90, 0.35);
        color: #f8fafc;
        max-width: min(290px, 78vw);
        opacity: 1;
        transition: opacity 0.45s ease;
      }
      #lr-aim-hint.fading { opacity: 0; }
      #lr-aim-hint.hidden { display: none !important; }
      #lr-aim-hint b { display: block; font-size: 13px; color: #fef08a; letter-spacing: 0.04em; }
      #lr-aim-hint span { display: block; font-size: 11px; color: #cbd5e1; margin-top: 3px; line-height: 1.35; }
      @media (max-width: 760px) {
        #lr-aim-hint { bottom: 214px; }
      }

      .lr-act-btn {
        background: rgba(12, 18, 30, 0.90);
        border: 1px solid rgba(255, 255, 255, 0.20);
        color: #e2e8f0;
        border-radius: 10px;
        min-height: 44px;
        min-width: 44px;
        padding: 0 11px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .lr-act-btn.active {
        border-color: #38d6f5;
        background: rgba(56, 214, 245, 0.20);
        color: #e0f2fe;
      }
      @media (max-width: 1120px) {
        .lr-hide-md { display: none !important; }
      }
      @media (max-width: 960px) {
        .lr-hide-xs { display: none !important; }
        .lr-top-bar { padding: 2px 4px; gap: 3px; }
        .lr-strip-lanes { gap: 3px; }
        .lr-lane-btn { padding: 0 6px; font-size: 11px; min-width: 44px; height: 44px; min-height: 44px; }
        .lr-live-tally { font-size: 10.5px; padding: 0 3px; }
        .lr-act-btn { min-width: 44px; min-height: 44px; padding: 0 7px; }
        #lr-mode-bar {
          position: fixed;
          top: 54px;
          left: 8px;
          right: 8px;
          justify-content: flex-start;
          max-width: calc(100vw - 16px);
          padding: 2px 4px;
          border-radius: 10px;
          background: rgba(8, 13, 22, 0.84);
          border: 1px solid rgba(244, 196, 90, 0.30);
        }
        .lr-mode-pill { min-height: 44px; min-width: 44px; padding: 0 8px; font-size: 10px; }
        #lr-coach-strip { top: 104px; font-size: 10.5px; padding: 4px 10px; }
        .lr-wind-chip { display: none; }
      }
      @media (max-width: 640px) {
        .lr-top-bar { flex-wrap: wrap; row-gap: 4px; }
        .lr-strip-lanes { flex-shrink: 0; }
        .lr-strip-stats { flex-shrink: 0; margin-left: auto; }
        .lr-live-tally { display: none; }
        #lr-mode-bar { top: 104px; }
        #lr-coach-strip { top: 156px; }
      }
      .rr-holiday-banner {
        margin-top: 10px;
        padding: 8px 12px;
        border-radius: 10px;
        background: linear-gradient(90deg, rgba(212, 160, 48, 0.24), rgba(120, 82, 18, 0.20));
        border: 1px solid rgba(244, 196, 90, 0.62);
        color: #fef08a;
        font-family: var(--mono, monospace);
        font-size: 10.5px;
        font-weight: 800;
        letter-spacing: 0.04em;
        text-align: center;
      }
      .rr-holiday-cta {
        min-height: 44px;
        padding: 0 14px;
        border-radius: 10px;
        border: 1.5px solid #fbbf24;
        background: linear-gradient(135deg, #f4c45a, #d97706);
        color: #080c14;
        font-size: 11.5px;
        font-weight: 900;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
      }
      @media (max-height: 500px) {
        .lr-trig-slide { height: 148px; }
        #lr-trig-rail { top: 22px; height: 98px; }
        .lr-breath-pad { height: 66px; }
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
    this.brassCasings = this._brassCases;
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
        baseZDist: lane.zDistFromEye,
        currentZDist: lane.zDistFromEye,
        baseWorldZ: tz,
        baseWorldRadius: worldRadius,
        worldRadius,
        basePostH: postH,
        signScale,
        standClone: null,
        worldPos: new THREE.Vector3(tx, sightY, tz),
        group: tGrp,
        platePivot,
        plateMarksGroup,
        procFallback,
        procPost: post,
        sign,
        swingAngle: 0,
        swingVel: 0,
      });
    }

    // Wire sculpted AR500 steel targets & A-frame / canted stands from range_targets_ar500.glb (A8)
    // Generate battle-worn rattle-can white AR500 steel paint + spall/pitting bump texture + ground AO shadow
    const hashSteel = (x, y) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const stC = document.createElement('canvas');
    stC.width = 512; stC.height = 512;
    const stg = stC.getContext('2d');
    const stBC = document.createElement('canvas');
    stBC.width = 512; stBC.height = 512;
    const stbg = stBC.getContext('2d');
    stg.fillStyle = '#e8ecf1';
    stg.fillRect(0, 0, 512, 512);
    stbg.fillStyle = '#888888';
    stbg.fillRect(0, 0, 512, 512);
    const edgeVig = stg.createRadialGradient(256, 256, 175, 256, 256, 260);
    edgeVig.addColorStop(0.0, 'rgba(255,255,255,0)');
    edgeVig.addColorStop(0.86, 'rgba(92, 86, 78, 0.14)');
    edgeVig.addColorStop(1.0, 'rgba(54, 52, 50, 0.45)');
    stg.fillStyle = edgeVig;
    stg.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 360; i++) {
      const px = 48 + hashSteel(i, 2.3) * 416;
      const py = 48 + hashSteel(i, 7.9) * 416;
      const pr = 1.2 + hashSteel(i, 13.1) * 4.2;
      stg.fillStyle = i % 6 === 0 ? 'rgba(94, 102, 114, 0.22)' : 'rgba(212, 216, 222, 0.36)';
      stg.beginPath(); stg.arc(px, py, pr, 0, Math.PI * 2); stg.fill();
      stbg.fillStyle = i % 2 === 0 ? 'rgba(58,58,58,0.42)' : 'rgba(202,202,202,0.38)';
      stbg.beginPath(); stbg.arc(px, py, pr, 0, Math.PI * 2); stbg.fill();
    }
    const ar500PaintTex = new THREE.CanvasTexture(stC);
    ar500PaintTex.colorSpace = THREE.SRGBColorSpace;
    const ar500BumpTex = new THREE.CanvasTexture(stBC);

    const aoC = document.createElement('canvas');
    aoC.width = 128; aoC.height = 128;
    const aog = aoC.getContext('2d');
    const aoG = aog.createRadialGradient(64, 64, 6, 64, 64, 60);
    aoG.addColorStop(0, 'rgba(18, 12, 6, 0.62)');
    aoG.addColorStop(0.6, 'rgba(26, 18, 10, 0.25)');
    aoG.addColorStop(1, 'rgba(26, 18, 10, 0)');
    aog.fillStyle = aoG; aog.fillRect(0, 0, 128, 128);
    const standShadowTex = new THREE.CanvasTexture(aoC);
    const addGroundContactShadow = (parent, w, d, x = 0, z = 0) => {
      const sm = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ map: standShadowTex, transparent: true, opacity: 0.72, depthWrite: false, fog: false })
      );
      sm.rotation.x = -Math.PI * 0.5;
      sm.position.set(x, 0.015, z);
      parent.add(sm);
    };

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
                if (m.geometry && m.geometry.attributes?.position) {
                  m.geometry = m.geometry.clone();
                  m.geometry.computeBoundingBox();
                  const bb = m.geometry.boundingBox;
                  const span = Math.max(0.01, bb.max.x - bb.min.x, bb.max.y - bb.min.y);
                  const cxm = (bb.min.x + bb.max.x) * 0.5;
                  const cym = (bb.min.y + bb.max.y) * 0.5;
                  const posAttr = m.geometry.attributes.position;
                  const uvArr = new Float32Array(posAttr.count * 2);
                  for (let vi = 0; vi < posAttr.count; vi++) {
                    uvArr[vi * 2] = 0.5 - (posAttr.getX(vi) - cxm) / span;
                    uvArr[vi * 2 + 1] = 0.5 - (posAttr.getY(vi) - cym) / span;
                  }
                  m.geometry.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
                }
                m.material.map = ar500PaintTex;
                m.material.bumpMap = ar500BumpTex;
                m.material.bumpScale = 0.018;
                m.material.color?.setHex(0xf1f5f9);
                m.material.emissive?.setHex(0x11151c);
                m.material.emissiveIntensity = 0.08;
                m.material.roughness = 0.78;
                m.material.metalness = 0.12;
                m.material.polygonOffset = true;
                m.material.polygonOffsetFactor = -2;
                m.material.polygonOffsetUnits = -2;
              } else if ((m.name || '').includes('CenterAimSpot')) {
                m.material.bumpMap = ar500BumpTex;
                m.material.bumpScale = 0.02;
                m.material.color?.setHex(0xea580c);
                m.material.emissive?.setHex(0x7c2d12);
                m.material.emissiveIntensity = 0.14;
                m.material.roughness = 0.68;
                m.material.polygonOffset = true;
                m.material.polygonOffsetFactor = -4;
                m.material.polygonOffsetUnits = -4;
              } else {
                m.material.color?.setHex(0x333842);
                m.material.roughness = 0.52;
                m.material.metalness = 0.78;
              }
              m.material.needsUpdate = true;
            }
          });
          node.platePivot.add(plateClone);
          if (node.procFallback) node.procFallback.visible = false;
          if (node.procPost) node.procPost.visible = false;

          if (standSrc) {
            const standClone = standSrc.clone(true);
            standClone.scale.setScalar(s);
            standClone.position.set(0, sightY, 0);
            standClone.traverse((m) => {
              if (m.isMesh && m.material) {
                m.material = m.material.clone();
                m.material.fog = false;
                m.material.color?.setHex(0x525862);
                m.material.bumpMap = ar500BumpTex;
                m.material.bumpScale = 0.015;
                m.material.roughness = 0.64;
                m.material.metalness = 0.68;
              }
            });
            node.group.add(standClone);
            node.standClone = standClone;
            addGroundContactShadow(node.group, node.worldRadius * 5.2, node.worldRadius * 3.4, 0, 0);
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
        const pitTimberMat = new THREE.MeshStandardMaterial({ color: 0x352518, bumpMap: ar500BumpTex, bumpScale: 0.05, roughness: 0.94, fog: false });
        const pitBermsMat = new THREE.MeshStandardMaterial({ color: 0x70563b, bumpMap: ar500BumpTex, bumpScale: 0.09, roughness: 0.97, fog: false });

        const placeProp = (name, x, y, z, ry = 0, sc = propScale, withPitEmbankment = false) => {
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
              m.material.bumpMap = ar500BumpTex;
              m.material.bumpScale = 0.02;
              if ((m.name || '').includes('Silhouette') || (m.name || '').includes('CenterRib')) {
                m.material.color?.setHex(0x2f3a24);
                m.material.roughness = 0.78;
                m.material.metalness = 0.04;
              }
            }
          });
          grp.add(cl);
          addGroundContactShadow(grp, 1.9, 1.5, x, z);
          if (withPitEmbankment) {
            const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.45, 0.34, 14), pitBermsMat);
            mound.scale.set(1.15, 1.0, 0.62);
            mound.position.set(x, 0.15, z - 0.36);
            const tie = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.16, 0.16), pitTimberMat);
            tie.position.set(x, 0.24, z - 0.14);
            grp.add(mound, tie);
          }
          return cl;
        };
        // Flanking Qualification Lane (Lane 03 / Lane 05) props kept wide (|X| >= 5.2m) so Prone sightlines are 100% clear:
        placeProp('propSandbagRest', 5.25, 0.02, eyeZ + 18.2, -0.18, propScale * 1.15, false);
        placeProp('propBarricadeVTAC', -5.65, 0.02, eyeZ + 19.5, 0.12, propScale, false);
        placeProp('qualTargetF', 7.40, 0.08, eyeZ + 38.0, 0.0, propScale * 1.35, true);
        placeProp('qualTargetE', -6.80, 0.08, eyeZ + 46.0, 0.0, propScale * 1.35, true);
      },
      undefined,
      () => {}
    );

    this.splatterGroup = new THREE.Group();
    this.splatterGroup.name = 'LiveRange_BulletSplatters';
    grp.add(this.splatterGroup);

    // V3: 50m / 150m / 300m Animated 3D Range Wind Flags, 35m Dueling Tree, 40m Texas Star & Layer-2 3D First-Person Rifle Rig!
    this._buildRangeWindFlags(grp, eyeZ, sightY);
    this._buildDuelingTree3D(grp, eyeZ, sightY);
    this._buildTexasStar3D(grp, eyeZ, sightY);
    this._buildFirstPersonRifleAndChronoRig(grp);

    this.corridorGroup = grp;
    this.scene.add(grp);
  }

  _setObjectLayerRecursive(root, layerIdx) {
    if (!root) return;
    root.layers.set(layerIdx);
    root.traverse((ch) => {
      ch.layers.set(layerIdx);
    });
  }

  _buildRangeWindFlags(corridorGrp, eyeZ, sightY) {
    const flagGroup = new THREE.Group();
    flagGroup.name = 'LiveRange_WindFlags';
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.78, fog: false });
    const specs = [
      { distM: 50,  zOff: 38.0, xPos: 3.10,   color: 0xf97316, label: '50M WIND' },
      { distM: 150, zOff: 74.0, xPos: -3.48,  color: 0xfacc15, label: '150M WIND' },
      { distM: 300, zOff: 123.5, xPos: -17.8, color: 0xef4444, label: '300M WIND' },
    ];
    this._rangeWindFlags = [];
    this.windFlags = this._rangeWindFlags;
    for (const sp of specs) {
      const fg = new THREE.Group();
      const poleH = sightY + 0.55;
      fg.position.set(sp.xPos, 0, eyeZ + sp.zOff);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, poleH, 8), poleMat);
      pole.position.y = poleH * 0.5;
      fg.add(pole);

      // Segmented surveyor ripstop pennant (root at x=0, tip extends to +len along local +X, rotated by wind!)
      const flagLen = sp.distM >= 250 ? 1.55 : sp.distM >= 120 ? 1.15 : 0.82;
      const flagH = sp.distM >= 250 ? 0.44 : 0.30;
      const segsX = 12;
      const geo = new THREE.PlaneGeometry(flagLen, flagH, segsX, 2);
      geo.translate(flagLen * 0.5, 0, 0);
      const posAttr = geo.attributes.position;
      const basePos = new Float32Array(posAttr.array.length);
      basePos.set(posAttr.array);
      for (let i = 0; i < posAttr.count; i++) {
        const u = THREE.MathUtils.clamp(posAttr.getX(i) / flagLen, 0, 1);
        posAttr.setY(i, posAttr.getY(i) * (1.0 - u * 0.62));
        basePos[i * 3 + 1] = posAttr.getY(i);
      }
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        color: sp.color,
        emissive: sp.color,
        emissiveIntensity: 0.24,
        roughness: 0.65,
        metalness: 0.05,
        side: THREE.DoubleSide,
        fog: false,
      });
      const clothPivot = new THREE.Group();
      clothPivot.position.set(0, poleH - 0.16, 0);
      const clothMesh = new THREE.Mesh(geo, mat);
      clothPivot.add(clothMesh);
      fg.add(clothPivot);

      const sign = makeRangeSignSprite(sp.label, `${this.baseWindMph.toFixed(1)} MPH`, '#38d6f5');
      const sc = Math.max(0.45, sp.zOff * 0.019);
      sign.scale.set(sc * 1.85, sc * 0.52, 1);
      sign.position.set(0, poleH + 0.42 + sc * 0.25, 0);
      fg.add(sign);

      corridorGrp.add(fg);
      this._rangeWindFlags.push({ spec: sp, group: fg, clothPivot, clothMesh, geo, basePos, flagLen, sign });
    }
    corridorGrp.add(flagGroup);
  }

  _buildDuelingTree3D(corridorGrp, eyeZ, sightY) {
    const zDist = 26.0; // 35m reactive steel bay
    const tz = eyeZ + zDist;
    const grp = new THREE.Group();
    grp.name = 'LiveRange_DuelingTree35m';
    grp.position.set(0, 0, tz);
    grp.visible = false;

    const steelPostMat = new THREE.MeshStandardMaterial({ color: 0x293241, roughness: 0.48, metalness: 0.82, fog: false });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.85, fog: false });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.24, roughness: 0.48, metalness: 0.16, side: THREE.DoubleSide, fog: false });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x334155, emissiveIntensity: 0.22, roughness: 0.50, metalness: 0.14, side: THREE.DoubleSide, fog: false });

    const postTopY = sightY + 0.82;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, postTopY, 0.13), steelPostMat);
    post.position.set(0, postTopY * 0.5, 0.04);
    post.rotation.x = -0.06; // Authentic forward gravity-cam cant!
    const baseCross = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 1.15), steelPostMat);
    baseCross.position.set(0, 0.04, 0.08);
    grp.add(post, baseCross);

    const paddleRadiusMoa = inchesToMoa(3.4, 35) * RANGE.target_scale;
    const paddleWorldR = zDist * Math.tan(paddleRadiusMoa * MOA_TO_RAD);
    const armLen = paddleWorldR * 1.95;
    const yOffsets = [-0.60, -0.36, -0.12, 0.12, 0.36, 0.60];

    this.duelingTreePaddles = [];
    for (let i = 0; i < 6; i++) {
      const py = sightY + yOffsets[i];
      const pivot = new THREE.Group();
      pivot.position.set(0, py, 0);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.09, 12), collarMat);
      pivot.add(collar);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.034, 0.024), collarMat);
      arm.position.set(armLen * 0.5, 0, -0.015);
      pivot.add(arm);

      const discMat = (i % 2 === 0 ? orangeMat : whiteMat).clone();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(paddleWorldR, paddleWorldR, 0.028, 28), discMat);
      disc.rotation.x = Math.PI * 0.5;
      disc.position.set(armLen, 0, -0.02);
      pivot.add(disc);

      const marksGrp = new THREE.Group();
      marksGrp.position.set(armLen, 0, -0.036);
      pivot.add(marksGrp);

      grp.add(pivot);
      this.duelingTreePaddles.push({
        index: i,
        pivot,
        disc,
        marksGrp,
        yOffset: yOffsets[i],
        armLen,
        worldRadius: paddleWorldR,
        radiusMoa: paddleRadiusMoa,
        side: -1, // -1 = Left (+X in world, ang = 0), +1 = Right (-X in world, ang = PI)
        ang: 0,
        angVel: 0,
      });
    }

    const sign = makeRangeSignSprite('35M DUELING TREE', 'FLIP ALL 6 PADDLES RIGHT', '#f97316');
    sign.scale.set(1.35, 0.38, 1);
    sign.position.set(0, postTopY + 0.38, 0);
    grp.add(sign);

    corridorGrp.add(grp);
    this.duelingTreeGroup = grp;
    this._duelingTreeZDist = zDist;
    this._duelingTreeWorldZ = tz;
  }

  _buildTexasStar3D(corridorGrp, eyeZ, sightY) {
    const zDist = 30.0; // 40m reactive Texas Star bay
    const tz = eyeZ + zDist;
    const grp = new THREE.Group();
    grp.name = 'LiveRange_TexasStar40m';
    grp.position.set(0, 0, tz);
    grp.visible = false;

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.80, fog: false });
    const armMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.44, metalness: 0.84, fog: false });
    const plateMatBase = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x262c34, emissiveIntensity: 0.25, roughness: 0.48, metalness: 0.14, side: THREE.DoubleSide, fog: false });
    const spotMat = new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, fog: false });

    // Heavy A-frame stand & armored center bearing shield
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.10, sightY + 0.15, 0.12), frameMat);
    legL.position.set(-0.42, sightY * 0.5, 0.16);
    legL.rotation.z = -0.22;
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.10, sightY + 0.15, 0.12), frameMat);
    legR.position.set(0.42, sightY * 0.5, 0.16);
    legR.rotation.z = 0.22;
    const hubShield = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 16), frameMat);
    hubShield.rotation.x = -Math.PI * 0.5;
    hubShield.position.set(0, sightY, -0.02);
    grp.add(legL, legR, hubShield);

    const hub = new THREE.Group();
    hub.position.set(0, sightY, 0);
    grp.add(hub);
    this.texasStarHub = hub;

    const plateRadiusMoa = inchesToMoa(4.1, 40) * RANGE.target_scale;
    const plateWorldR = zDist * Math.tan(plateRadiusMoa * MOA_TO_RAD);
    const armRadius = 0.82;

    this.texasStarPlates = [];
    for (let k = 0; k < 5; k++) {
      const baseAngle = k * ((Math.PI * 2) / 5) + Math.PI * 0.5;
      const armGrp = new THREE.Group();
      armGrp.rotation.z = baseAngle;

      const strut = new THREE.Mesh(new THREE.BoxGeometry(armRadius, 0.055, 0.032), armMat);
      strut.position.set(armRadius * 0.5, 0, 0.02);
      armGrp.add(strut);

      const plateHolder = new THREE.Group();
      plateHolder.position.set(armRadius, 0, -0.02);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(plateWorldR, plateWorldR, 0.03, 28), plateMatBase.clone());
      disc.rotation.x = Math.PI * 0.5;
      const spot = new THREE.Mesh(new THREE.CircleGeometry(plateWorldR * 0.28, 18), spotMat);
      spot.position.z = -0.02;
      spot.rotation.y = Math.PI;
      plateHolder.add(disc, spot);
      armGrp.add(plateHolder);

      hub.add(armGrp);
      this.texasStarPlates.push({
        index: k,
        baseAngle,
        armRadius,
        plateHolder,
        disc,
        worldRadius: plateWorldR,
        radiusMoa: plateRadiusMoa,
        attached: true,
      });
    }

    const sign = makeRangeSignSprite('40M TEXAS STAR', 'SHOOT 1 PLATE TO UNBALANCE & SPIN', '#f4c45a');
    sign.scale.set(1.52, 0.42, 1);
    sign.position.set(0, sightY + armRadius + plateWorldR + 0.42, 0);
    grp.add(sign);

    corridorGrp.add(grp);
    this.texasStarGroup = grp;
    this._texasStarZDist = zDist;
    this._texasStarWorldZ = tz;
  }

  _updateGarminChronoScreen3D(stats) {
    if (!this._fpChronoCanvas) {
      this._fpChronoCanvas = document.createElement('canvas');
      this._fpChronoCanvas.width = 256;
      this._fpChronoCanvas.height = 192;
    }
    const c = this._fpChronoCanvas;
    const g = c.getContext('2d');
    g.fillStyle = '#050b14';
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#38d6f5';
    g.lineWidth = 4;
    g.strokeRect(4, 4, c.width - 8, c.height - 8);

    const load = AMMO_LOADS[this.ammoId] || AMMO_LOADS.m193_55;
    const ch = this._computeChronoSummary(stats);
    g.fillStyle = '#38d6f5';
    g.font = '900 16px ui-monospace, Menlo, monospace';
    g.fillText(`XERO CHRONO · ${load.shortName}`, 14, 28);

    g.fillStyle = '#fef08a';
    g.font = '900 58px ui-monospace, Menlo, monospace';
    g.fillText(`${ch.lastMvFps}`, 14, 92);
    g.fillStyle = '#94a3b8';
    g.font = '800 20px ui-monospace, Menlo, monospace';
    g.fillText('FPS', 172, 90);

    g.fillStyle = '#86efac';
    g.font = '800 18px ui-monospace, Menlo, monospace';
    g.fillText(`SD ${ch.sdFps.toFixed(1)}   ES ${ch.esFps}`, 14, 132);
    g.fillStyle = '#e2e8f0';
    g.fillText(`${ch.energyFtLb} FT-LB · ${ch.lastTofMs}ms`, 14, 164);

    if (!this._fpChronoTex) {
      this._fpChronoTex = new THREE.CanvasTexture(c);
      this._fpChronoTex.colorSpace = THREE.SRGBColorSpace;
    } else {
      this._fpChronoTex.needsUpdate = true;
    }
    return this._fpChronoTex;
  }

  _buildFirstPersonRifleAndChronoRig(corridorGrp) {
    // Dedicated Layer-2 First-Person Shoulder AR-15 Rig + Bench Garmin Chronograph!
    // Lives inside this.scene (corridorGroup) so scene audits count all meshes/PBR materials,
    // while Layer 2 renders cleanly at 44-deg natural human perspective without clipping!
    const root = new THREE.Group();
    root.name = 'LiveRange_FirstPersonRifle';
    corridorGrp.add(root);
    this.fpRifleGroup = root;
    this.fpRifleRig = root;
    this._fpRifleGroup = root;

    // Weapon shoulder pivot (moves with recoil, muzzle climb, carrier reciprocation & aim sway lag)
    const gunPivot = new THREE.Group();
    gunPivot.name = 'FP_WeaponShoulderPivot';
    root.add(gunPivot);
    this._fpGunPivot = gunPivot;

    // Built-in Metallic PBR First-Person AR-15 Fallback Rig (auto-upgrades if window.SpeedTacPbrRifle is present!)
    const fb = new THREE.Group();
    fb.name = 'FP_FallbackModdedAR15';

    // Brushed 7075-T6 anodized aluminum micro-bump texture for crisp sunlit bevels
    const bCanvas = document.createElement('canvas');
    bCanvas.width = 128; bCanvas.height = 128;
    const bg = bCanvas.getContext('2d');
    bg.fillStyle = '#808080'; bg.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 2) {
      bg.fillStyle = y % 4 === 0 ? 'rgba(210,210,210,0.18)' : 'rgba(45,45,45,0.18)';
      bg.fillRect(0, y, 128, 1);
    }
    const anoBump = new THREE.CanvasTexture(bCanvas);
    anoBump.wrapS = THREE.RepeatWrapping;
    anoBump.wrapT = THREE.RepeatWrapping;

    const upperMat = new THREE.MeshStandardMaterial({ color: 0x333d4b, roughness: 0.30, metalness: 0.78, bumpMap: anoBump, bumpScale: 0.005, fog: false });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x242c38, roughness: 0.36, metalness: 0.80, fog: false });
    const carrierMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.88, fog: false });
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x2b3444, roughness: 0.28, metalness: 0.86, fog: false });
    const polyMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.68, metalness: 0.14, fog: false });
    const brassPortMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.88, fog: false });

    // Local coordinates: -Z is muzzle forward downrange, +X is shooter's right, +Y is up!
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.056, 0.22), upperMat);
    upper.position.set(0, 0, -0.04);
    const upperChamfer = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.22, 8), upperMat);
    upperChamfer.rotation.x = Math.PI * 0.5;
    upperChamfer.position.set(0, 0.018, -0.04);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.054, 0.19), upperMat);
    lower.position.set(0, -0.048, -0.03);
    const bufferTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.17, 14), upperMat);
    bufferTube.rotation.x = Math.PI * 0.5;
    bufferTube.position.set(0, -0.006, 0.14);
    fb.add(upper, upperChamfer, lower, bufferTube);

    // T-Charging Handle at rear of upper receiver
    const chargingHandle = new THREE.Group();
    chargingHandle.name = 'chargingHandle';
    const chStem = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.010, 0.09), railMat);
    const chEarL = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.012, 0.018), railMat);
    chEarL.position.set(0, 0, 0.042);
    chargingHandle.add(chStem, chEarL);
    chargingHandle.position.set(0, 0.028, 0.048);
    fb.add(chargingHandle);

    // Forward Assist & Brass Deflector on right side (+X)
    const brassDeflector = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.028, 6), upperMat);
    brassDeflector.rotation.z = -Math.PI * 0.5;
    brassDeflector.position.set(0.028, 0.004, 0.015);
    const fwdAssist = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.038, 10), railMat);
    fwdAssist.rotation.x = Math.PI * 0.5;
    fwdAssist.rotation.y = 0.32;
    fwdAssist.position.set(0.028, -0.004, 0.055);
    fb.add(brassDeflector, fwdAssist);

    // Open Ejection Port Window + Flip-Down Dust Cover + Reciprocating Bolt Carrier Group!
    const ejectionPort = new THREE.Group();
    ejectionPort.name = 'ejectionPort';
    ejectionPort.position.set(0.025, 0.004, -0.042);
    const portRecess = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.022, 0.078), new THREE.MeshBasicMaterial({ color: 0x05070b }));
    const dustCover = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.003, 0.076), railMat);
    dustCover.position.set(0.010, -0.013, 0);
    dustCover.rotation.z = -0.35;
    ejectionPort.add(portRecess, dustCover);
    fb.add(ejectionPort);

    const carrierGroup = new THREE.Group();
    carrierGroup.name = 'carrierGroup';
    const bcgBody = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.088, 14), carrierMat);
    bcgBody.rotation.x = Math.PI * 0.5;
    bcgBody.position.set(0.016, 0.004, -0.042);
    // Visible golden 5.56 round glimpsed under extractor when cycling
    const chamberRound = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.005, 0.034, 8), brassPortMat);
    chamberRound.rotation.x = Math.PI * 0.5;
    chamberRound.position.set(0.014, -0.004, -0.062);
    carrierGroup.add(bcgBody, chamberRound);
    fb.add(carrierGroup);

    // Free-Float Octagonal M-LOK / Quad Handguard + MIL-STD-1913 Top Picatinny Rail Slots
    const handguardGroup = new THREE.Group();
    handguardGroup.name = 'handguardKac';
    const hgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.026, 0.34, 8), upperMat);
    hgTube.rotation.x = Math.PI * 0.5;
    hgTube.rotation.z = Math.PI / 8;
    hgTube.position.set(0, 0.001, -0.32);
    handguardGroup.add(hgTube);
    for (let s = 0; s < 16; s++) {
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.009), railMat);
      lug.position.set(0, 0.031, 0.04 - s * 0.032);
      handguardGroup.add(lug);
    }
    fb.add(handguardGroup);

    // Barrel + Low-Profile MK12 Gas Block + Stainless Gas Tube + A2 Birdcage Flash Hider
    const barrelMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.011, 0.48, 14), barrelMat);
    barrelMesh.rotation.x = Math.PI * 0.5;
    barrelMesh.position.set(0, 0.001, -0.39);
    const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.034), railMat);
    gasBlock.position.set(0, 0.006, -0.44);
    const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.011, 0.048, 12), railMat);
    flashHider.rotation.x = Math.PI * 0.5;
    flashHider.position.set(0, 0.001, -0.64);
    const muzzleTip = new THREE.Object3D();
    muzzleTip.name = 'muzzleTip';
    muzzleTip.position.set(0, 0.001, -0.67);
    fb.add(barrelMesh, gasBlock, flashHider, muzzleTip);

    // Muzzle Flash Star Sprite (pulses briefly on shot)
    const mfMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false });
    const mfPlane1 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), mfMat);
    mfPlane1.position.set(0, 0.001, -0.69);
    fb.add(mfPlane1);

    // Windowed 30-Rd Polymer Magazine angled beneath magwell
    const magGroup = new THREE.Group();
    magGroup.name = 'magGroup';
    const magBody = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.14, 0.064), polyMat);
    magBody.position.set(0, -0.125, -0.085);
    magBody.rotation.x = 0.16;
    const magWindow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.075, 0.018), brassPortMat);
    magWindow.position.set(0, -0.125, -0.085);
    magWindow.rotation.x = 0.16;
    magGroup.add(magBody, magWindow);
    fb.add(magGroup);

    // Modular Hollow Cantilever Optic Mount (frames below the scope sightline without blocking the lens!)
    const opticMount = new THREE.Group();
    opticMount.name = 'opticMount';
    const mntBase = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.018, 0.12), railMat);
    mntBase.position.set(0, 0.042, -0.05);
    const mntStrutF = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.034, 0.020), railMat);
    mntStrutF.position.set(0, 0.062, -0.10);
    const mntStrutR = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.034, 0.020), railMat);
    mntStrutR.position.set(0, 0.062, -0.01);
    opticMount.add(mntBase, mntStrutF, mntStrutR);
    fb.add(opticMount);

    gunPivot.add(fb);
    this._fpFallbackNodes = {
      group: fb,
      upperMat,
      carrierMat,
      barrelMat,
      carrierGroup,
      chargingHandle,
      ejectionPort,
      muzzleTip,
      opticMount,
      magGroup,
      mfMat,
    };

    // 3D Garmin-Style Digital Bench Chronograph on mini tripod on the left bench!
    const chronoGrp = new THREE.Group();
    chronoGrp.name = 'LiveRange_GarminChrono3D';
    chronoGrp.position.set(-0.34, 0.03, -0.66);
    chronoGrp.rotation.y = 0.46;
    chronoGrp.rotation.x = 0.04;
    const chHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.096, 0.076, 0.028),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.42, metalness: 0.55, fog: false })
    );
    const chScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.084, 0.063),
      new THREE.MeshBasicMaterial({ map: this._updateGarminChronoScreen3D({ muzzleVelFps: 2970 }), fog: false })
    );
    chScreen.position.z = 0.015;
    const chLeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.08, 8), railMat);
    chLeg1.position.set(-0.03, -0.068, -0.01);
    chLeg1.rotation.z = 0.35;
    const chLeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.08, 8), railMat);
    chLeg2.position.set(0.03, -0.068, -0.01);
    chLeg2.rotation.z = -0.35;
    chronoGrp.add(chHousing, chScreen, chLeg1, chLeg2);
    root.add(chronoGrp);
    this._fpChronoGroup = chronoGrp;

    // Container for Layer-2 3D First-Person Ejecting Brass Casings (concrete bounce physics!)
    this._fpBrassGroup = new THREE.Group();
    this._fpBrassGroup.name = 'LiveRange_FPBrassGroup';
    root.add(this._fpBrassGroup);

    // Layer-2 First-Person Woven Burlap Sandbag Rest (visible when resting in Sandbag Rest 1.22m!)
    if (this.world?.rangeAtmosphere?.createFirstPersonSandbagRest) {
      this._fpSandbagRest = this.world.rangeAtmosphere.createFirstPersonSandbagRest();
      root.add(this._fpSandbagRest);
    }

    this._setObjectLayerRecursive(root, 2);

    // Cameras for Layer-2 3D Weapon Rig & Both-Eyes-Open 44-deg Peripheral Picture-in-Picture
    this._fpCam = new THREE.PerspectiveCamera(44, 16 / 9, 0.03, 18.0);
    this._fpCam.layers.set(2);
    this._periphCam = new THREE.PerspectiveCamera(44, 16 / 9, 0.18, 330.0);
    this._periphCam.layers.set(0);

    // Orthographic circular lens compositor with custom GLSL Schott optical glass shader
    // (pincushion k1=0.028, RGB edge dispersion, displacement-based exit-pupil lunar shadow, heat mirage & multi-coat Fresnel)
    this._pipOrthoScene = new THREE.Scene();
    this._pipOrthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
    this._pipOrthoCam.position.z = 2;
    const lensGeo = new THREE.CircleGeometry(1, 64);
    this._pipLensUniforms = {
      tDiffuse: { value: null },
      uUvCenter: { value: new THREE.Vector2(0.5, 0.5) },
      uUvScale: { value: new THREE.Vector2(0.35, 0.35) },
      uEyeOffset: { value: new THREE.Vector2(0.0, 0.0) },
      uEyeBoxTightness: { value: 1.0 },
      uBarrelHeat: { value: 0.0 },
      uTime: { value: 0.0 },
      uTint: { value: new THREE.Vector3(0.992, 1.004, 0.996) },
    };
    const lensMat = new THREE.ShaderMaterial({
      uniforms: this._pipLensUniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec2 vDisc;
        void main() {
          vDisc = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 uUvCenter;
        uniform vec2 uUvScale;
        uniform vec2 uEyeOffset;
        uniform float uEyeBoxTightness;
        uniform float uBarrelHeat;
        uniform float uTime;
        uniform vec3 uTint;
        varying vec2 vDisc;

        void main() {
          float r2 = dot(vDisc, vDisc);
          if (r2 > 1.0) discard;
          float r = sqrt(r2);

          // 1. Subtle Schott ocular pincushion distortion (k1 = 0.028)
          vec2 p = vDisc * (1.0 + 0.028 * r2);

          // 2. Rising barrel heat-mirage UV shimmer when barrelTempF climbs
          if (uBarrelHeat > 0.01) {
            float wave = sin(p.y * 22.0 - uTime * 9.5) * cos(p.x * 16.0 + uTime * 5.2);
            p += vec2(wave * 0.0028, abs(wave) * 0.0034) * uBarrelHeat;
          }

          // 3. Subtle lateral RGB chromatic dispersion near outer objective rim (0.0014 * r^2)
          float disp = 0.0014 * r2;
          vec2 uvR = clamp(uUvCenter + p * (1.0 + disp) * uUvScale, vec2(0.001), vec2(0.999));
          vec2 uvG = clamp(uUvCenter + p * uUvScale, vec2(0.001), vec2(0.999));
          vec2 uvB = clamp(uUvCenter + p * (1.0 - disp) * uUvScale, vec2(0.001), vec2(0.999));

          vec3 col = vec3(
            texture2D(tDiffuse, uvR).r,
            texture2D(tDiffuse, uvG).g,
            texture2D(tDiffuse, uvB).b
          ) * uTint;

          // 4. Displacement-based exit-pupil lunar shadow driven by real sway/recoil offset & eye-box tightness
          vec2 pupilCenter = uEyeOffset * (0.46 * uEyeBoxTightness);
          float pupilDist = length(vDisc - pupilCenter);
          float pupilRadius = max(0.56, 1.08 - 0.09 * uEyeBoxTightness);
          float lunarVig = 1.0 - smoothstep(pupilRadius - 0.18, pupilRadius + 0.14, pupilDist);
          float rimVig = 1.0 - smoothstep(0.90, 1.01, r);
          col *= lunarVig * (0.76 + 0.24 * rimVig);

          // 5. Multi-coat emerald / ruby anti-reflective glass Fresnel edge sheen
          float fresnel = pow(r, 4.2);
          float coatAng = vDisc.x * 0.65 + vDisc.y * 0.76;
          vec3 coatCol = mix(vec3(0.08, 0.42, 0.30), vec3(0.42, 0.11, 0.20), clamp(coatAng * 0.5 + 0.5, 0.0, 1.0));
          col += coatCol * (fresnel * 0.11);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this._pipLensMesh = new THREE.Mesh(lensGeo, lensMat);
    this._pipOrthoScene.add(this._pipLensMesh);
  }

  _tryUpgradeExternalPbrRig(build) {
    const api = typeof window !== 'undefined' ? window.SpeedTacPbrRifle : null;
    if (!api || typeof api.createFirstPersonRig !== 'function') return;
    const buildWithV4 = {
      ...(build || {}),
      muzzleDevice: this.v4MuzzleDeviceId || 'muzzle_brake_3chamber',
      suppressor: this.v4SuppressorId || null,
    };
    if (this._fpExternalRig) {
      api.applyBuildToRig?.(this._fpExternalRig, buildWithV4);
      api.syncV4HardwareOnRifle?.(this._fpExternalRig, buildWithV4);
      return;
    }
    try {
      const extRig = api.createFirstPersonRig({
        THREE,
        build: buildWithV4,
        forwardAxis: '-Z',
        position: new THREE.Vector3(0, 0, 0),
      });
      if (extRig && this._fpGunPivot) {
        extRig.userData.hideOpticLenses = true;
        // Ensure zero 3D reticle/lens meshes block optical sightline per CLAUDE.md
        extRig.traverse((n) => {
          const nm = (n.name || '').toLowerCase();
          if (nm.includes('reticle') || nm.includes('lens')) n.visible = false;
        });
        this._setObjectLayerRecursive(extRig, 2);
        this._fpGunPivot.add(extRig);
        this._fpExternalRig = extRig;
        api.syncV4HardwareOnRifle?.(extRig, buildWithV4);
        if (this._fpFallbackNodes?.group) this._fpFallbackNodes.group.visible = false;
      }
    } catch (_) {
      // Keep crisp built-in metallic PBR rig if external kit is still loading
    }
  }

  _syncFirstPersonRifleBuild(build, stats) {
    this._tryUpgradeExternalPbrRig(build);
    const fb = this._fpFallbackNodes;
    if (!fb) return;

    const fin = CARRIER_FINISHES[build?.carrierFinish] || CARRIER_FINISHES.np3;
    if (fin?.pbr && fb.carrierMat) {
      fb.carrierMat.color.setHex(fin.pbr.color);
      fb.carrierMat.roughness = fin.pbr.roughness;
      fb.carrierMat.metalness = fin.pbr.metalness;
    }
    const lin = BARREL_LININGS[build?.barrelLining] || BARREL_LININGS.nitrided;
    if (lin && fb.barrelMat) {
      fb.barrelMat.color.setHex(lin.pbrHex);
      fb.barrelMat.roughness = lin.rough;
      fb.barrelMat.metalness = lin.metal;
    }
    if (fb.opticMount) {
      fb.opticMount.visible = build?.optic !== 'optic_irons';
    }
    this._updateGarminChronoScreen3D(stats);
  }

  _mountHudAndModal() {
    // 1. Live Range HUD: Single 48px Top Row + 1-Line Coach Strip + Setup Sheet + 2-Thumb Bottom Controls
    const hud = document.createElement('div');
    hud.id = 'live-range-hud';
    hud.className = 'hidden';
    hud.innerHTML = `
      <div id="lr-shades-tint"></div>
      <div id="lr-prone-dust-blast" aria-hidden="true"></div>
      <div id="live-range-overlay" data-peripheral="both-eyes-open"></div>
      <div id="lr-vignette" class="wide-view"></div>
      <canvas id="lr-reticle" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"></canvas>

      <div class="lr-top-bar" id="lr-top-bar">
        <div class="lr-strip-lanes">
          <button class="lr-lane-btn" data-lr-lane="0" id="lr-lane-0">25</button>
          <button class="lr-lane-btn active" data-lr-lane="1" id="lr-lane-1">100</button>
          <button class="lr-lane-btn" data-lr-lane="2" id="lr-lane-2">300</button>
          <button class="lr-lane-btn" id="lr-btn-zero" title="25 m Boresight &amp; Zero">Zero</button>
        </div>
        <div id="lr-mode-bar" role="tablist" aria-label="Range Modes">
          ${HANGOUT_MODES.map((m) => `<button type="button" class="lr-mode-pill${m.id === 'free_chrono' ? ' active' : ''}" data-lr-mode="${m.id}" title="${m.title}">${m.shortLabel}</button>`).join('')}
          <button type="button" class="lr-mode-pill cam" id="lr-btn-ride-cam" title="Toggle Slow-Mo Bullet Follow Cam">🎥 Cam</button>
          <button type="button" class="lr-mode-pill" id="lr-btn-turrets-toggle" title="Toggle Tactile 0.5 MOA Scope Turret Dial">🔧 Turrets</button>
          <button type="button" class="lr-mode-pill" id="lr-btn-reset-target" style="display:none;border-color:#4ade80;color:#86efac;" title="Reset Reactive Targets">🔄 Reset</button>
        </div>
        <div class="lr-strip-stats">
          <span class="lr-live-tally" id="lr-live-tally">FREE · 0 HIT</span>
          <button class="lr-act-btn" id="lr-btn-posture" aria-label="Cycle shooting posture" title="Cycle Shooting Posture">Stand 1.62m</button>
          <span class="lr-metric lr-hide-xs">Mag <b id="lr-lbl-mag">30/30</b></span>
          <span class="lr-metric lr-hide-xs lr-hide-md">Optic <b id="lr-lbl-optic">1-6x24</b></span>
          <span class="lr-metric lr-hide-xs lr-hide-md">Zero <b id="lr-lbl-zero">Factory</b></span>
          <button class="lr-act-btn" id="lr-btn-details" aria-expanded="false" aria-label="Range setup" title="Range Setup &amp; Gear">⚙️</button>
          <button class="lr-act-btn" id="lr-btn-doors" aria-label="Step Inside Armory" title="Step Inside Bay 02 Armory">&larr; Armory</button>
        </div>
      </div>

      <div id="lr-coach-strip" title="Tap for shot details">
        <span id="lr-shot-banner"><b>Free Shoot &amp; Chrono</b> · Both-eyes-open desert range · Ring 25m-300m steel!</span>
        <span id="lr-press-pill"><span id="lr-press-qual">--</span><canvas id="lr-press-trace" width="42" height="16"></canvas></span>
      </div>

      <div id="lr-aim-hint" class="hidden">
        <b>DRAG ANYWHERE TO AIM</b>
        <span>Flick toward steel to swing close · Slow drag settles · Pause 0.18s to hold breath</span>
      </div>

      <div class="lr-gauges hidden" id="lr-details-drawer" role="dialog" aria-label="Range setup">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-family:var(--mono);font-size:10.5px;font-weight:800;color:#f4c45a;">RANGE SETUP &amp; GEAR</span>
          <span class="lr-metric" style="padding:0;">Split <b id="lr-lbl-split">--</b> · <b id="lr-lbl-group" style="color:#4ade80;">-- MOA</b></span>
        </div>

        <div style="display:flex;gap:5px;">
          <button class="lr-act-btn active" data-lr-setmode="steel_run" style="flex:1;padding:0 6px;font-size:11px;">⚡ Steel 60s</button>
          <button class="lr-act-btn" data-lr-setmode="group_5" style="flex:1;padding:0 6px;font-size:11px;">🎯 5-Shot</button>
          <button class="lr-act-btn" data-lr-setmode="zero" style="flex:1;padding:0 6px;font-size:11px;">🎖️ Zero 25m</button>
        </div>

        <label class="lr-setup-row">
          <span>Position</span>
          <select id="lr-sel-pos" class="lr-setup-select"></select>
        </label>
        <label class="lr-setup-row">
          <span>Breathing</span>
          <select id="lr-sel-breath" class="lr-setup-select"></select>
        </label>

        <div id="lr-heat-row">
          <div class="lr-gauge-lbl"><span>🔥 Barrel Heat σ(H)</span><b id="lr-heat-moa">1.55'</b></div>
          <div class="lr-gauge-track"><div class="lr-gauge-fill" id="lr-heat-bar" style="width:8%;background:linear-gradient(90deg,#22c55e,#f59e0b,#ef4444);"></div></div>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="lr-act-btn" id="lr-btn-shades" style="flex:1;font-size:11px;">🕶️ Clear</button>
          <button class="lr-act-btn" id="lr-btn-hand" style="flex:1;font-size:11px;">✋ Right</button>
          <button class="lr-act-btn active" id="lr-btn-toggle-heat" style="flex:1;font-size:11px;">Heat: ON</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="lr-act-btn" id="lr-btn-solar" style="flex:1;font-size:11px;">☀️ High Noon</button>
          <button class="lr-act-btn" id="lr-btn-sandbags" style="flex:1;font-size:11px;">Sandbags: OFF</button>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="lr-act-btn" id="lr-btn-reload" style="flex:1;font-size:11px;">🔋 Reload</button>
          <button class="lr-act-btn" id="lr-btn-follow-round" style="flex:1;font-size:11px;border-color:#f4c45a;color:#fef08a;">🎥 Replay</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="lr-act-btn active" id="lr-btn-results" style="flex:1;font-size:11px;">📊 Scorecard</button>
          <button class="lr-act-btn" id="lr-btn-bench" style="flex:1;font-size:11px;">🔧 Bench</button>
          <button class="lr-act-btn" id="lr-btn-setup-done" style="flex:0 0 auto;font-size:11px;">Done</button>
        </div>

        <div id="lr-help-copy" style="font-family:var(--mono);font-size:10px;color:#94a3b8;line-height:1.4;">
          Drag view to aim · Hold Breath at the pause · Slide trigger in Train or tap FIRE in Steel Run
        </div>
      </div>

      <div class="lr-bottom-bar" id="lr-bottom-bar">
        <div class="lr-thumb-left">
          <button class="lr-act-btn" id="lr-btn-quick-reload" style="display:none;border-color:#f87171;color:#fecaca;">🔋 Reload</button>
          <div class="lr-chrono-card" id="lr-chrono-pod" aria-label="Ammo and wind strip">
            <div class="lr-ammo-row" role="group" aria-label="Ammunition load selector">
              <button type="button" class="lr-ammo-btn active" data-lr-ammo="m193_55">55gr</button>
              <button type="button" class="lr-ammo-btn" data-lr-ammo="m855_62">62gr</button>
              <button type="button" class="lr-ammo-btn" data-lr-ammo="otm_77">77gr</button>
            </div>
            <span class="lr-wind-chip" id="lr-chrono-wind">💨 6.5 MPH</span>
            <div class="lr-chrono-legacy-telemetry" aria-hidden="true">
              <span id="lr-chrono-mv">2970</span>
              <span id="lr-chrono-temp">78°F</span>
              <b id="lr-chrono-sd">0.0</b>
              <b id="lr-chrono-es">0</b>
              <b id="lr-chrono-ke">1077 ft·lb</b>
              <b id="lr-chrono-tof">107 ms</b>
            </div>
          </div>
          <div class="lr-proving-card compact" id="lr-proving-widget" aria-label="Closed-bolt 30-round reload proving">
            <div class="lr-proving-hdr">
              <span>CLOSED-BOLT 30-RD PROVING</span>
              <span class="lr-proving-badge modeled" id="lr-prove-badge">MODELED</span>
            </div>
            <div class="lr-proving-sub" id="lr-prove-parts">Standard Flat · 30-Rd PMAG · Mil-Spec</div>
            <div class="lr-proving-track"><div class="lr-proving-fill" id="lr-prove-bar" style="width:100%;background:#4ade80;"></div></div>
            <div class="lr-proving-status" id="lr-prove-status" style="color:#cbd5e1;">30-RD CLOSED-BOLT READY</div>
            <div class="lr-proving-btns">
              <button class="lr-prove-btn" id="lr-prove-drop" type="button">Drop Mag</button>
              <button class="lr-prove-btn seat" id="lr-prove-seat" type="button">2 · Seat 30-Rd</button>
              <button class="lr-prove-btn slap" id="lr-prove-slap" type="button" style="display:none;">Slap Home</button>
            </div>
          </div>
          <button class="lr-breath-pad" id="lr-btn-breath" aria-label="Hold breath">
            <div class="lr-lung-well"><div class="lr-lung-fill" id="lr-lung-fill"></div></div>
            <span id="lr-breath-btn-txt">Breathing in</span>
            <span id="lr-breath-sub">hold &amp; drag aim</span>
          </button>
        </div>
        <div class="lr-thumb-right">
          <div class="lr-trig-slide" id="lr-btn-fire" role="slider" tabindex="0" aria-label="Trigger slide">
            <canvas id="lr-trig-canvas" aria-hidden="true"></canvas>
            <div id="lr-trig-rail"></div>
            <div id="lr-trig-wall"></div>
            <div id="lr-trig-knob">PRESS</div>
            <div class="lr-trig-cap" id="lr-trig-cap">SLIDE DOWN</div>
            <span id="lr-fire-icon">🔥</span>
            <span id="lr-fire-btn-txt">FIRE</span>
          </div>
        </div>
      </div>
    `;
    for (const barSel of ['#lr-top-bar', '#lr-mode-bar', '#lr-coach-strip', '#lr-details-drawer', '.lr-thumb-left', '.lr-thumb-right']) {
      const sub = hud.querySelector(barSel);
      for (const ev of ['pointerdown', 'pointerup', 'click']) {
        sub?.addEventListener(ev, (e) => e.stopPropagation());
      }
    }
    document.body.appendChild(hud);
    this.hudEl = hud;

    const selPos = hud.querySelector('#lr-sel-pos');
    if (selPos) {
      selPos.innerHTML = Object.values(SHOOTER.positions)
        .map((p) => `<option value="${p.id}"${p.id === this.positionId ? ' selected' : ''}>${p.name}</option>`)
        .join('');
    }
    const selBreath = hud.querySelector('#lr-sel-breath');
    if (selBreath) {
      selBreath.innerHTML = Object.values(SHOOTER.breath_patterns)
        .map((p) => `<option value="${p.id}"${p.id === this.shooterProfile.breathPattern ? ' selected' : ''}>${p.name}</option>`)
        .join('');
    }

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

  _effectivePosition() {
    return this.zeroUI?.active ? 'prone_supported' : this.positionId;
  }

  _isTrainMode() {
    return Boolean(this.zeroUI?.active || this.rangeMode === 'precision_zero' || this.rangeMode === 'group_5');
  }

  _wallStop() {
    return this._trigFeel && this._trigFeel.stages === 2 ? 0.14 : 0.07;
  }

  _slideNeed(stats) {
    const st = 0.06 + 0.08 * (stats.parts.trigger.pull_rel ?? 1);
    const b = 0.97;
    return (1 - Math.sqrt(Math.max(0, 1 - 4 * st * b))) / (2 * st) + this._wallStop();
  }

  _slideLen(startY, stats) {
    const trkLen = this._trigTrack?.lengthPx || PRESS.track_base_px;
    const want = trkLen * 0.48;
    const room = ((window.innerHeight || 844) - startY - 10) / this._slideNeed(stats);
    return Math.max(46, Math.min(want, room));
  }

  _newTriggerTrack(stats) {
    this._trigTrack = triggerTrack(stats, this._trackRng);
    this._trigFeel = triggerFeel(stats, this._trigTrack);
    this._trigKnob = { y: 0, x: 0, ty: 0, tx: 0, squash: 0 };
    this._syncTriggerModeVisuals(stats);
  }

  _syncTriggerModeVisuals(stats) {
    const fireEl = this.hudEl?.querySelector('#lr-btn-fire');
    if (!fireEl) return;
    if (!this._trigTrack) this._trigTrack = triggerTrack(stats, this._trackRng);
    if (!this._trigFeel) this._trigFeel = triggerFeel(stats, this._trigTrack);
    fireEl.classList.remove('lr-fire-btn');
    fireEl.classList.add('lr-trig-slide');
    fireEl.setAttribute('role', 'slider');
    fireEl.setAttribute('aria-label', 'Trigger slide');
    const pill = this.hudEl?.querySelector('#lr-press-pill');
    if (pill) pill.style.display = 'inline-flex';
    this._drawTriggerBladeAndGauge(stats);
    this._syncProvingWidget(stats);
  }

  _drawTriggerBladeAndGauge(stats) {
    const cv = this.hudEl?.querySelector('#lr-trig-canvas');
    const fireEl = this.hudEl?.querySelector('#lr-btn-fire');
    const f = this._trigFeel;
    if (!cv || !fireEl || !f) return;
    const w = fireEl.clientWidth;
    const h = fireEl.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const y = this._trigKnob.y;
    const live = Boolean(this._trigPtr || this._spaceSqueeze);
    const held = Boolean(this._trigHeld) || fireEl.classList.contains('hold');
    const gx = 16;
    const gt = 34;
    const gb = Math.max(gt + 76, h - 48);
    const Y = (v) => gt + (gb - gt) * v;
    const bar = (a, b, col, wd = 6) => {
      g.fillStyle = col;
      g.fillRect(gx - wd / 2, Y(a), wd, Y(b) - Y(a));
    };

    bar(0, 1, 'rgba(255,255,255,0.08)');
    bar(0, f.wallAt, 'rgba(255,255,255,0.13)');
    bar(f.wallAt, f.breakFrom, 'rgba(244,196,90,0.42)');
    bar(f.breakFrom, f.breakTo, 'rgba(248,113,113,0.68)', 10);
    g.fillStyle = '#f4c45a';
    g.fillRect(gx - 9, Y(f.wallAt) - 1, 18, 2.5);
    if (held || (this._trigPtr && this._trigPtr.fromReset)) {
      g.fillStyle = '#4ade80';
      g.fillRect(gx - 9, Y(f.resetAt) - 1, 18, 2.5);
    }
    g.font = '800 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.textAlign = 'left';
    g.fillStyle = 'rgba(226,232,240,0.72)';
    g.fillText('WALL', gx + 10, Y(f.wallAt) + 3);
    g.fillText('BREAK', gx + 10, Y((f.breakFrom + f.breakTo) / 2) + 3);
    if (held || (this._trigPtr && this._trigPtr.fromReset)) {
      g.fillStyle = '#86efac';
      g.fillText('RESET', gx + 10, Y(f.resetAt) + 3);
    }
    g.beginPath();
    g.arc(gx, Y(Math.min(1, y)), 5.2, 0, Math.PI * 2);
    g.fillStyle = held ? '#4ade80' : live ? '#fef08a' : '#e2e8f0';
    g.fill();

    // Side-view receiver, trigger guard & swinging curved/flat trigger blade
    const gl = 58;
    const px = gl + (w - gl - 10) * 0.52;
    const py = 50;
    const ang = Math.min(y, 1) * 0.42;
    const bl = Math.max(44, gb - py - 10);
    const k = bl / 82;
    const isFlatShoe = stats?.parts?.shoe?.id === 'flat';

    g.fillStyle = '#1e293b';
    g.beginPath();
    if (g.roundRect) g.roundRect(gl - 4, 30, w - gl - 4, 20, 4);
    else g.rect(gl - 4, 30, w - gl - 4, 20);
    g.fill();

    g.strokeStyle = '#475569';
    g.lineWidth = 4.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(gl, 50);
    g.quadraticCurveTo(gl - 2, gb + 6, gl + 16, gb + 8);
    g.lineTo(w - 20, gb + 8);
    g.quadraticCurveTo(w - 9, gb + 6, w - 10, 50);
    g.stroke();

    g.save();
    g.translate(px, py);
    g.rotate(-ang);
    g.scale(k, k);
    const gr = g.createLinearGradient(-14, 0, 10, 0);
    const c1 = held ? '#bbf7d0' : live ? '#fef08a' : '#e2e8f0';
    const c2 = held ? '#22c55e' : live ? '#d97706' : '#94a3b8';
    gr.addColorStop(0, c1);
    gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.shadowColor = live ? 'rgba(244,196,90,0.45)' : 'transparent';
    g.shadowBlur = live ? 9 : 0;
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

    g.fillStyle = '#0f172a';
    g.beginPath();
    g.arc(px, py, 3.4, 0, Math.PI * 2);
    g.fill();

    const base = fireEl.querySelector('#lr-trig-knob')?.textContent || 'PRESS';
    const lab = live
      ? (this._trigPtr?.atWall ? 'WALL' : y < f.wallAt - 0.01 ? 'SLACK' : 'PRESS')
      : this._trigHeld
        ? (this._followThrough && this._followThrough.done ? 'EASE OUT' : 'HOLD')
        : base;
    g.textAlign = 'center';
    g.font = '900 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.fillStyle = held ? '#86efac' : live ? '#fef08a' : '#f8fafc';
    g.fillText(lab, w / 2, gb + 24);

    g.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.fillStyle = '#94a3b8';
    const trigShort = stats?.parts?.trigger?.shortName || '';
    g.fillText(
      this._trigHeld ? 'ease to green reset' : this._gp.on ? 'RT trigger' : (trigShort ? trigShort.slice(0, 16) : 'slide or tap'),
      w / 2,
      gb + 38
    );
  }

  pressInfo() {
    const { stats } = this.getBuildAndStats();
    if (!this._trigTrack) this._trigTrack = triggerTrack(stats, this._trackRng);
    if (!this._trigFeel) this._trigFeel = triggerFeel(stats, this._trigTrack);
    return {
      isTrain: this._isTrainMode(),
      needPx: Math.ceil(this._slideNeed(stats) * this._trigTrack.lengthPx * 0.48),
      inPause: breathState(this.breathPhase).inPause,
      lastPress: this._lastPressResult,
      feel: this._trigFeel ? { wallAt: this._trigFeel.wallAt, resetAt: this._trigFeel.resetAt, stages: this._trigFeel.stages, grit: this._trigFeel.grit } : null,
      provingState: this._provingMagState,
      zeroActive: Boolean(this.zeroUI?.active),
    };
  }

  _playSubtleTick(freq = 820, dur = 0.04) {
    try {
      navigator.vibrate?.(8);
      if (this.audio?.playTriggerWallTick) {
        this.audio.playTriggerWallTick(freq, dur, 0.09);
        return;
      }
      const ctx = this.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.005);
    } catch (_) {}
  }

  _drawPressSparkline(samples) {
    const cv = this.hudEl?.querySelector('#lr-press-trace');
    if (!cv || !samples || samples.length < 2) return;
    const g = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    const T = Math.max(0.05, samples[samples.length - 1].t - samples[0].t);
    const t0 = samples[0].t;
    const at = (t) => {
      let i = 1;
      while (i < samples.length - 1 && samples[i].t < t0 + t) i++;
      const a = samples[i - 1], b = samples[i];
      const u = Math.min(1, Math.max(0, (t0 + t - a.t) / Math.max(1e-4, b.t - a.t)));
      return a.y + (b.y - a.y) * u;
    };
    const sp = [];
    for (let k = 0; k < 14; k++) sp.push((at(((k + 1) * T) / 14) - at((k * T) / 14)) / (T / 14));
    const mx = Math.max(0.5, ...sp);
    g.strokeStyle = '#f4c45a';
    g.lineWidth = 1.6;
    g.beginPath();
    sp.forEach((v, i) => {
      const x = 1 + (i / (sp.length - 1)) * (w - 2);
      const y = h - 2 - (Math.max(0, v) / mx) * (h - 4);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.stroke();
  }

  _finishFollowThrough(heldSec) {
    if (!this._followThrough || this._followThrough.done) return;
    this._followThrough.done = true;
    const f = evaluateFollowThrough(heldSec);
    this._followThroughPenaltyMult = f.recoveryMult;
    if (!f.ok) {
      const qEl = this.hudEl?.querySelector('#lr-press-qual');
      if (qEl && this._lastPressResult) {
        qEl.textContent = String(Math.max(0, this._lastPressResult.quality - f.qualityPenalty));
      }
      if (!this._cardOpen()) {
        this._showShotBanner(f.line, false, 'mid');
      }
    } else {
      this._playSubtleTick(540, 0.04);
    }
  }

  _pressProgress(stats, t = this._trigPtr) {
    if (!t || !this._trigTrack) return { y: 0, x: 0, xPx: 0, squash: 0 };
    if (!this._trigFeel) this._trigFeel = triggerFeel(stats, this._trigTrack);
    const f = this._trigFeel;
    const wall = f.wallAt;
    const stop = this._wallStop();
    const stiff = 0.06 + 0.08 * (stats.parts.trigger.pull_rel ?? 1);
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
        this._playSubtleTick(920, 0.045);
      }
    } else if (raw >= rw + stop) {
      raw -= stop;
      if (!t.through) {
        t.through = true;
        this._playSubtleTick(620, 0.035);
      }
    }
    const y = Math.min(1, Math.max(0, raw - stiff * raw * raw));
    if (t === this._trigPtr && y > wall + 0.01) {
      const step = Math.floor((y - wall) / Math.max(0.02, (f.breakTo - wall) / f.creepTicks));
      if (t.grit != null && step > t.grit) {
        this.audio?.playCreepGrit?.(f.grit);
        try { navigator.vibrate?.(3); } catch (_) {}
      }
      t.grit = step;
    }
    return {
      y,
      x: t.gp ? 0 : -(t.x - t.x0) / len,
      xPx: t.gp ? 0 : Math.max(-18, Math.min(18, t.x - t.x0)),
      squash,
    };
  }

  _liftTrigger() {
    if (this._followThrough && !this._followThrough.done) {
      this._finishFollowThrough((performance.now() - this._followThrough.t0) / 1000);
      this._playTriggerResetClick();
    } else if (this._trigHeld || this._trigMustLift) {
      this._playTriggerResetClick();
    }
    this._trigPtr = null;
    this._trigHeld = null;
    this._trigMustLift = false;
    this.audio?.setTriggerTakeupSpeed?.(0);
    const fireEl = this.hudEl?.querySelector('#lr-btn-fire');
    fireEl?.classList.remove('live', 'hold', 'pressed');
    const knob = fireEl?.querySelector('#lr-trig-knob');
    if (knob) knob.textContent = 'PRESS';
    this._trigKnob.ty = 0;
    this._trigKnob.tx = 0;
    this._trigKnob.squash = 0;
  }

  handleViewportClick() {
    if (!this.active || this._cardOpen()) return;
    if (this._isTrainMode()) {
      this._showShotBanner('Train mode: slide the trigger pad down (or hold Space) to squeeze.', false, 'mid');
      return;
    }
    this._trigKnob.y = 0.88;
    this._trigKnob.ty = 0;
    this.fireShot(null);
  }

  handleSpaceKeyDown(isRepeat = false) {
    if (!this.active || this._cardOpen() || isRepeat) return;
    const { stats } = this.getBuildAndStats();
    if (!this._trigTrack) this._newTriggerTrack(stats);
    if (this._followThrough && !this._followThrough.done) {
      this._finishFollowThrough((performance.now() - this._followThrough.t0) / 1000);
    }
    this._spaceSqueeze = { t0: performance.now(), samples: [], fired: false };
    const fireEl = this.hudEl?.querySelector('#lr-btn-fire');
    fireEl?.classList.add('live');
    const knob = this.hudEl?.querySelector('#lr-trig-knob');
    if (knob) knob.textContent = 'PRESS';
  }

  handleSpaceKeyUp() {
    if (!this.active) return;
    if (this._spaceSqueeze) {
      if (!this._spaceSqueeze.fired) {
        this._trigKnob.y = 0.88;
        this.fireShot(null);
      }
      this._spaceSqueeze = null;
    }
    this._liftTrigger();
  }

  _applyInputDeviceCopy() {
    if (!this.hudEl) return;
    const touch = this._isTouchUI();
    const help = this.hudEl.querySelector('#lr-help-copy');
    if (help) {
      help.textContent = touch
        ? 'Drag anywhere to aim · Tap posture pill for Stand/Kneel/Prone/Bags · Hold Breath pad · Slide trigger down'
        : 'Move to aim · RMB Low Ready/ADS · C Stand/Kneel/Prone · F Sandbags · Shift Breath · R Reload · Tab Armory';
    }
    const exitBtn = this.hudEl.querySelector('#lr-btn-doors');
    if (exitBtn) {
      exitBtn.innerHTML = '&larr; Armory';
    }
  }

  setMuzzleConfig(deviceOrSuppressorId = 'muzzle_brake_3chamber') {
    const raw = String(deviceOrSuppressorId || 'muzzle_brake_3chamber').toLowerCase();
    if (raw.includes('supp')) {
      this.v4MuzzleDeviceId = 'muzzle_qd_mount';
      this.v4SuppressorId = 'supp_qd_556';
    } else if (raw.includes('flash') || raw.includes('a2')) {
      this.v4MuzzleDeviceId = 'muzzle_a2_flash_hider';
      this.v4SuppressorId = null;
    } else if (raw.includes('qd')) {
      this.v4MuzzleDeviceId = 'muzzle_qd_mount';
      this.v4SuppressorId = null;
    } else {
      this.v4MuzzleDeviceId = 'muzzle_brake_3chamber';
      this.v4SuppressorId = null;
    }
    this._reticleKey = '';
    // Propagate sculpted Blender V4 muzzle/suppressor onto both Bay 02 M4A1 and Layer-2 FP rifle!
    this.world?.arCycle3D?.setMuzzleConfig?.(deviceOrSuppressorId);
    if (this._fpExternalRig) {
      const curBuild = this.getBuildAndStats?.()?.build || {};
      window.SpeedTacPbrRifle?.syncV4HardwareOnRifle?.(this._fpExternalRig, {
        ...curBuild,
        muzzleDevice: this.v4MuzzleDeviceId,
        suppressor: this.v4SuppressorId,
      });
    }
    const blast = this.getLiveMuzzleBlast();
    if (this.active && !this._cardOpen()) {
      this._showShotBanner(
        blast.suppressed
          ? `<b>QD 5.56 Suppressor</b> · ${blast.acousticImpulseDb} dB · Clean prone glass`
          : `<b>${blast.deviceName}</b> · ${blast.acousticImpulseDb} dB · Prone dust ×${blast.proneDustCoeff.toFixed(2)}`,
        true,
        blast.suppressed ? 'good' : 'mid'
      );
    }
    return blast;
  }

  getLiveAssemblyGraph(buildOverride = null) {
    const build = buildOverride || this.getBuildAndStats().build;
    let g = graphFromBuild(build);
    if (this.v4MuzzleDeviceId) {
      const mRes = swapPart(g, 'muzzle_device', this.v4MuzzleDeviceId, { autoDetachIncompatible: true });
      if (mRes.ok) g = mRes.graph;
    }
    if (this.v4SuppressorId) {
      const sRes = swapPart(g, 'suppressor', this.v4SuppressorId, { autoDetachIncompatible: true });
      if (sRes.ok) g = sRes.graph;
    }
    return g;
  }

  getLiveOpticSpec(buildOverride = null) {
    const build = buildOverride || this.getBuildAndStats().build;
    const g = this.getLiveAssemblyGraph(build);
    const solar = this.world?.rangeAtmosphere?.getSolarTelemetry?.();
    const sunElevationDeg = solar ? solar.sunElevationDeg : 58;
    const ambientLux = solar
      ? (solar.phaseId === 'dusk' ? 1200 : Math.round(solar.sunlightFactor * 100000))
      : 88000;
    return getOpticSpec(g, {
      sunElevationDeg,
      ambientLux,
      lpvoZoom: build?.lpvoZoom ?? null,
    });
  }

  getLiveMuzzleBlast(buildOverride = null, postureOverride = null) {
    const g = this.getLiveAssemblyGraph(buildOverride);
    return getMuzzleDustFactor(g, postureOverride || this.postureId || 'standing');
  }

  setPosture(postureId, { silent = false } = {}) {
    const baseDef = TACTICAL_POSTURES[postureId] || TACTICAL_POSTURES.standing;
    const bio = getPostureBiomechanics(baseDef.id);
    const def = {
      ...baseDef,
      heightM: bio.eyeHeightM,
      swayMult: bio.swayMult,
      recoilRecoveryMult: bio.recoilRecoveryRate,
      breathHoldStability: bio.breathHoldStability,
      proneDustSusceptibility: bio.proneDustSusceptibility,
    };
    if (def.id !== 'sandbag_rest') this._prevNonBagPostureId = def.id;
    this.postureId = def.id;
    this.positionId = def.enginePosId;
    this.supportedPosition = def.id === 'sandbag_rest';
    if (silent) {
      this._postureEyeOffsetY = baseDef.eyeDeltaY;
      this._postureEyeOffsetZ = baseDef.eyeDeltaZ || 0.0;
    }

    if (this._fpSandbagRest) {
      this._fpSandbagRest.visible = def.id === 'sandbag_rest';
    }
    this._setFiringBenchVisibility(def.id !== 'prone');
    const postBtn = this.hudEl?.querySelector('#lr-btn-posture');
    if (postBtn) {
      postBtn.textContent = def.shortLabel;
      postBtn.classList.toggle('rested', def.id === 'sandbag_rest');
    }
    const bagBtn = this.hudEl?.querySelector('#lr-btn-sandbags');
    if (bagBtn) {
      bagBtn.textContent = def.id === 'sandbag_rest' ? 'Sandbags: ON' : 'Sandbags: OFF';
      bagBtn.classList.toggle('active', def.id === 'sandbag_rest');
    }
    const selPos = this.hudEl?.querySelector('#lr-sel-pos');
    if (selPos && SHOOTER.positions[this.positionId]) {
      selPos.value = this.positionId;
    }
    if (!silent) {
      this._showShotBanner(
        `<b>${def.label} (${def.heightM.toFixed(2)}m)</b> · Sway ×${def.swayMult.toFixed(2)} · Recoil recovery ×${def.recoilRecoveryMult.toFixed(2)}`,
        true,
        def.id === 'sandbag_rest' || def.id === 'prone' ? 'good' : 'mid'
      );
    }
    return def;
  }

  _setFiringBenchVisibility(visible) {
    if (this.world?.rangeAtmosphere?.benchSandbagsGroup) {
      this.world.rangeAtmosphere.benchSandbagsGroup.visible = visible;
    }
    const rangeGrp = this.world?.desertRangeGroup;
    if (!rangeGrp) return;
    const firingBenches = rangeGrp.getObjectByName('DesertRange_ShooterFiringBenches');
    if (firingBenches) firingBenches.visible = visible;
    const pbrProps = rangeGrp.getObjectByName('DesertRange_PBRPropsV3');
    if (pbrProps) {
      for (const child of pbrProps.children) {
        if (child.name && child.name.includes('AZRange_Bench')) {
          child.visible = visible;
        }
      }
    }
  }

  cyclePosture() {
    const idx = POSTURE_CYCLE_ORDER.indexOf(this.postureId);
    const nextId = idx >= 0
      ? POSTURE_CYCLE_ORDER[(idx + 1) % POSTURE_CYCLE_ORDER.length]
      : 'standing';
    return this.setPosture(nextId);
  }

  cycleAllPosturesTouch() {
    const order = ['standing', 'kneeling', 'prone', 'sandbag_rest'];
    const idx = order.indexOf(this.postureId);
    return this.setPosture(order[(idx + 1) % order.length]);
  }

  toggleSandbagRest() {
    if (this.postureId === 'sandbag_rest') {
      return this.setPosture(this._prevNonBagPostureId || 'standing');
    }
    return this.setPosture('sandbag_rest');
  }

  toggleAds(force = null) {
    this.adsActive = force !== null ? Boolean(force) : !this.adsActive;
    const retCv = this.hudEl?.querySelector('#lr-reticle');
    if (retCv) {
      retCv.style.opacity = this.adsActive ? '1' : '0.18';
    }
    this._showShotBanner(
      this.adsActive
        ? '<b>ADS Active</b> · Cheek weld locked on optic centerline'
        : '<b>Low Ready</b> · Wide desert peripheral scan',
      true,
      'mid'
    );
    return this.adsActive;
  }

  _triggerProneBrakeDust(build, stats) {
    const blast = this.getLiveMuzzleBlast(build, this.postureId);
    this._lastMuzzleBlast = blast;
    if (this.postureId !== 'prone') return false;
    // Engine WeaponAssemblyGraph drives prone dust: 3-chamber brake (0.95) blasts dry caliche
    // across optic glass, whereas A2 flash hider (0.22) and QD 5.56 suppressor (0.06) stay clean!
    if (blast.effectiveDustBlast < 0.45) return false;

    this._proneDustAlpha = Math.min(0.95, Math.max(0.68, blast.glassObscuration01 * 1.05));
    this._proneDustBlastCount += 1;
    const blastEl = this.hudEl?.querySelector('#lr-prone-dust-blast');
    if (blastEl) blastEl.style.opacity = String(this._proneDustAlpha);

    // Also kick a low-altitude caliche dust puff right in front of the prone muzzle!
    if (this.camera && this.world?.rangeAtmosphere) {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const blastPos = this.camera.position.clone().addScaledVector(fwd, 2.2);
      blastPos.y = 0.14;
      this.world.rangeAtmosphere.spawnCalicheDirtGeyser(blastPos, this.currentWindMph, 0.55 * blast.proneDustCoeff);
    }
    return true;
  }

  _playTriggerResetClick() {
    if (this.audio?.playTriggerReset) {
      try { navigator.vibrate?.(8); } catch (_) {}
      this.audio.playTriggerReset(null);
      return;
    }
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

  _fireFromTriggerSlide(samples) {
    if (!this._trigTrack) return;
    const { stats } = this.getBuildAndStats();
    if (!this._trigFeel) this._trigFeel = triggerFeel(stats, this._trigTrack);
    const heldTp = this._trigPtr;
    const press = evaluatePress(samples, this._trigFeel.judgeTrack, { fromReset: Boolean(heldTp && heldTp.fromReset) });
    this._lastPressResult = press;
    const qEl = this.hudEl?.querySelector('#lr-press-qual');
    if (qEl) qEl.textContent = String(press.quality);
    this._drawPressSparkline(samples);

    const fireEl = this.hudEl?.querySelector('#lr-btn-fire');
    const knob = this.hudEl?.querySelector('#lr-trig-knob');
    fireEl?.classList.remove('live');
    fireEl?.classList.add('hold');
    if (knob) knob.textContent = 'HOLD';
    this._trigKnob.ty = Math.min(1, this._trigTrack.breakAt + 0.1);
    this._trigKnob.tx = 0;
    this._trigKnob.squash = 0;
    this._trigPtr = null;
    this._trigMustLift = true;
    this._trigHeld = heldTp ? { ...heldTp, reset: false, moved: false } : null;
    this._followThrough = { t0: performance.now(), done: false };
    this._followThroughPenaltyMult = 1.0;

    this.fireShot(press);
    const latest = this.getBuildAndStats().stats;
    this._trigTrack = triggerTrack(latest, this._trackRng);
    this._trigFeel = triggerFeel(latest, this._trigTrack);
  }

  _bindHudEvents() {
    this.hudEl.querySelectorAll('[data-lr-lane]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.rangeMode === 'dueling_tree' || this.rangeMode === 'texas_star' || this.zeroUI?.active) {
          this.setRangeMode('free_chrono', { skipBanner: true });
        }
        this.selectTargetLane(Number(btn.dataset.lrLane));
      });
    });
    this.hudEl.querySelector('#lr-btn-zero')?.addEventListener('click', () => this.zeroUI.open());

    this.hudEl.querySelectorAll('[data-lr-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setRangeMode(btn.dataset.lrMode);
      });
    });

    this.hudEl.querySelectorAll('[data-lr-ammo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectAmmoLoad(btn.dataset.lrAmmo);
      });
    });

    this.hudEl.querySelector('#lr-btn-ride-cam')?.addEventListener('click', () => {
      if (this._lastShotReplay && !this.rideBulletAuto) {
        this.toggleRideBulletAuto(true);
        this.startBulletReplay();
      } else {
        this.toggleRideBulletAuto(!this.rideBulletAuto);
      }
    });

    this.hudEl.querySelector('#lr-btn-turrets-toggle')?.addEventListener('click', () => {
      if (this.zeroUI) {
        this.zeroUI.turretPodVisible = !this.zeroUI.turretPodVisible;
        this.zeroUI.syncLiveTurretPod();
        this.hudEl.querySelector('#lr-btn-turrets-toggle')?.classList.toggle('active', Boolean(this.zeroUI.turretPodVisible || this.zeroUI.active));
      }
    });

    this.hudEl.querySelector('#lr-btn-reset-target')?.addEventListener('click', () => {
      this.resetReactiveTargets();
    });

    this.hudEl.querySelectorAll('[data-lr-setmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.lrSetmode;
        this._setSetupDrawerOpen(false);
        if (m === 'zero') {
          this.zeroUI.open();
          return;
        }
        this.setRangeMode(m === 'group_5' ? 'group_5' : 'steel_run');
      });
    });

    const coachStrip = this.hudEl.querySelector('#lr-coach-strip');
    coachStrip?.addEventListener('click', () => {
      if (this._lastShotWhy?.line) {
        this._showShotBanner(this._lastShotWhy.line, this._lastShotWhy.cause === 'hit');
      }
    });

    const fireBtn = this.hudEl.querySelector('#lr-btn-fire');
    const breathBtn = this.hudEl.querySelector('#lr-btn-breath');
    for (const el of [fireBtn, breathBtn]) {
      if (!el) continue;
      for (const ev of ['touchstart', 'touchmove']) {
        el.addEventListener(ev, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
      }
    }

    fireBtn?.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this._sawTouchEvent = true;
        this._applyInputDeviceCopy();
      }
      this.audio?.ensureRunning?.();
      this._lastFirePointerDownTs = performance.now();
      const { stats } = this.getBuildAndStats();
      if (!this._trigTrack) this._newTriggerTrack(stats);
      if (this._followThrough && !this._followThrough.done) {
        this._finishFollowThrough((performance.now() - this._followThrough.t0) / 1000);
      }
      this._trigMustLift = false;
      this._trigHeld = null;
      fireBtn.classList.remove('hold', 'pressed');
      const knob = fireBtn.querySelector('#lr-trig-knob');
      if (knob) knob.textContent = 'PRESS';
      this._trigPtr = {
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
        len: this._slideLen(e.clientY, stats),
      };
      try { fireBtn.setPointerCapture(e.pointerId); } catch (_) {}
      fireBtn.classList.add('live');
    });

    fireBtn?.addEventListener('pointermove', (e) => {
      const t = (this._trigPtr && e.pointerId === this._trigPtr.id)
        ? this._trigPtr
        : (this._trigHeld && e.pointerId === this._trigHeld.id)
          ? this._trigHeld
          : null;
      if (!t) return;
      t.x = e.clientX;
      t.y = e.clientY;
      t.moved = true;
    });

    const endTriggerGesture = (e) => {
      this._lastFirePointerUpTs = performance.now();
      const mine = (this._trigPtr && (!e || e.pointerId === undefined || e.pointerId === this._trigPtr.id))
        || (this._trigHeld && (!e || e.pointerId === undefined || e.pointerId === this._trigHeld.id));
      if (!mine && !(this._trigMustLift && !this._trigPtr && !this._trigHeld)) return;
      const hadTap = this._trigPtr && !this._trigPtr.fromReset && Math.abs(this._trigPtr.y - this._trigPtr.y0) < 14;
      if (hadTap && !this._cardOpen()) {
        if (this._isTrainMode()) {
          this._showShotBanner('<b>Slide it down. Do not tap.</b>', false, 'mid');
        } else {
          // Rapid Steel Run / Free-Shoot quick tap fires immediately while sliding gives full Engine 3.2 squeeze & reset
          this._trigKnob.y = 0.88;
          this.fireShot(null);
        }
      }
      this._liftTrigger();
    };
    fireBtn?.addEventListener('pointerup', endTriggerGesture);
    fireBtn?.addEventListener('pointercancel', endTriggerGesture);
    fireBtn?.addEventListener('lostpointercapture', endTriggerGesture);
    fireBtn?.addEventListener('click', () => {
      const now = performance.now();
      if (now - this._lastFirePointerDownTs > 350 && now - (this._lastFirePointerUpTs || 0) > 350) {
        if (this._isTrainMode()) {
          this._showShotBanner('<b>Slide it down. Do not tap.</b>', false, 'mid');
        } else {
          this._trigKnob.y = 0.88;
          this.fireShot(null);
        }
      }
    });

    // Breath pad: holds breath immediately AND drags aim like a smooth trackpad
    breathBtn?.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this._sawTouchEvent = true;
        this._applyInputDeviceCopy();
      }
      this.audio?.ensureRunning?.();
      this.breathHolding = true;
      this._breathPadPtr = e.pointerId;
      this._breathPadLast = [e.clientX, e.clientY];
      try { breathBtn.setPointerCapture(e.pointerId); } catch (_) {}
    });
    breathBtn?.addEventListener('pointermove', (e) => {
      if (this._breathPadPtr === e.pointerId && this._breathPadLast) {
        const dx = e.clientX - this._breathPadLast[0];
        const dy = e.clientY - this._breathPadLast[1];
        this._breathPadLast = [e.clientX, e.clientY];
        this.handlePointerAim(dx, dy, e.pointerType === 'touch');
      }
    });
    const endBreath = (e) => {
      if (!e || e.pointerId === undefined || e.pointerId === this._breathPadPtr) {
        this._breathPadPtr = null;
        this._breathPadLast = null;
      }
      if (this.breathHolding && !this._shiftKeyDown) this.breathHolding = false;
    };
    breathBtn?.addEventListener('pointerup', endBreath);
    breathBtn?.addEventListener('pointercancel', endBreath);
    window.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      if (e.target && e.target.tagName === 'CANVAS' && !e.target.closest('.lr-top-bar, #lr-coach-strip, .lr-gauges, .lr-thumb-left, .lr-thumb-right')) {
        this._dismissAimHint(true);
        this._rangeDragging = true;
        this._lastAimMoveT = this.rangeElapsed;
      }
    });
    window.addEventListener('pointerup', () => {
      this._rangeDragging = false;
      if (this._breathPadPtr === null && this.breathHolding && !this._shiftKeyDown && !this._gp.hold) {
        this.breathHolding = false;
      }
    });

    // 1-Tap Closed-Bolt 30-Rd Reload Proving Widget handlers
    this.hudEl.querySelector('#lr-prove-drop')?.addEventListener('click', () => this.proveDropMag());
    this.hudEl.querySelector('#lr-prove-seat')?.addEventListener('click', () => this.proveSeatClosedBolt());
    this.hudEl.querySelector('#lr-prove-slap')?.addEventListener('click', () => this.proveSlapHome());

    // Posture Badge (tap cycles Stand -> Kneel -> Prone -> Sandbags on mobile or desktop)
    this.hudEl.querySelector('#lr-btn-posture')?.addEventListener('click', () => {
      this.cycleAllPosturesTouch();
    });
    this.hudEl.querySelector('#lr-btn-sandbags')?.addEventListener('click', () => {
      this.toggleSandbagRest();
    });
    this.hudEl.querySelector('#lr-btn-solar')?.addEventListener('click', () => {
      const tel = this.world?.rangeAtmosphere?.cycleSolarPreset?.();
      if (tel) {
        const btn = this.hudEl?.querySelector('#lr-btn-solar');
        if (btn) btn.textContent = `${tel.floodlightsOn ? '🌙' : '☀️'} ${tel.phaseName}`;
        this._showShotBanner(`<b>Maricopa Solar: ${tel.phaseName} (${tel.clockStr})</b>${tel.floodlightsOn ? ' · Canopy floodlights ON' : ''}`, true, 'mid');
      }
    });

    const detBtn = this.hudEl.querySelector('#lr-btn-details');
    detBtn?.addEventListener('click', () => this._setSetupDrawerOpen(!this.detailsOpen));
    this.hudEl.querySelector('#lr-btn-setup-done')?.addEventListener('click', () => this._setSetupDrawerOpen(false));

    const selPos = this.hudEl.querySelector('#lr-sel-pos');
    selPos?.addEventListener('change', (e) => {
      this.positionId = e.target.value;
      this.supportedPosition = this.positionId === 'prone_supported';
      const posDef = SHOOTER.positions[this.positionId];
      if (posDef) this._showShotBanner(`<b>${posDef.name}</b> · Sway ×${posDef.sway_mult.toFixed(2)}`, true, 'good');
    });

    const selBreath = this.hudEl.querySelector('#lr-sel-breath');
    selBreath?.addEventListener('change', (e) => {
      this.shooterProfile = { ...this.shooterProfile, breathPattern: e.target.value };
      const bDef = SHOOTER.breath_patterns[e.target.value];
      if (bDef) this._showShotBanner(`<b>Breathing: ${bDef.name}</b>`, true, 'mid');
    });

    const handBtn = this.hudEl.querySelector('#lr-btn-hand');
    handBtn?.addEventListener('click', () => {
      const nextHand = this.shooterProfile.hand === 'right' ? 'left' : 'right';
      this.shooterProfile = { ...this.shooterProfile, hand: nextHand };
      handBtn.textContent = nextHand === 'right' ? '✋ Right' : '🤚 Left';
    });

    const heatToggle = this.hudEl.querySelector('#lr-btn-toggle-heat');
    const heatRow = this.hudEl.querySelector('#lr-heat-row');
    heatToggle?.addEventListener('click', () => {
      this.showHeatGauge = !this.showHeatGauge;
      heatRow?.classList.toggle('hidden', !this.showHeatGauge);
      heatToggle.classList.toggle('active', this.showHeatGauge);
      heatToggle.textContent = this.showHeatGauge ? 'Heat: ON' : 'Heat: OFF';
    });

    const shadesBtn = this.hudEl.querySelector('#lr-btn-shades');
    shadesBtn?.addEventListener('click', () => {
      const order = ['off', 'smoke', 'amber'];
      this.shadesMode = order[(order.indexOf(this.shadesMode) + 1) % order.length];
      this._syncShadesVisuals();
    });

    this.hudEl.querySelector('#lr-btn-reload')?.addEventListener('click', () => {
      this._setSetupDrawerOpen(false);
      this.performTacticalReload();
    });
    this.hudEl.querySelector('#lr-btn-quick-reload')?.addEventListener('click', () => this.performTacticalReload());
    this.hudEl.querySelector('#lr-btn-follow-round')?.addEventListener('click', () => {
      this._setSetupDrawerOpen(false);
      this.startBulletReplay();
    });

    this.hudEl.querySelector('#lr-btn-results')?.addEventListener('click', () => {
      this._setSetupDrawerOpen(false);
      this.showResultsCard();
    });
    this.hudEl.querySelector('#lr-btn-bench')?.addEventListener('click', () => {
      this._setSetupDrawerOpen(false);
      this.exit();
      this.onReturnToBench?.();
    });
    this.hudEl.querySelector('#lr-btn-doors')?.addEventListener('click', () => {
      this.exit();
      if (this.onReturnToDoors) this.onReturnToDoors();
      else this.onReturnToBench?.();
    });
  }

  _setSetupDrawerOpen(open) {
    this.detailsOpen = Boolean(open);
    this.hudEl?.querySelector('#lr-details-drawer')?.classList.toggle('hidden', !this.detailsOpen);
    const detBtn = this.hudEl?.querySelector('#lr-btn-details');
    if (detBtn) {
      detBtn.classList.toggle('active', this.detailsOpen);
      detBtn.setAttribute('aria-expanded', String(this.detailsOpen));
    }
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

  _getEffectiveStats(rawStats = null) {
    const base = rawStats || this.getBuildAndStats().stats;
    const load = AMMO_LOADS[this.ammoId] || AMMO_LOADS.m193_55;
    const barrelDelta = (base.muzzleVelFps || 2970) - 2970;
    const effMv = Math.round(load.baseMvFps + barrelDelta * 0.92);
    if (this.ammoId === 'm193_55') return base;
    return {
      ...base,
      muzzleVelFps: effMv,
      coldMoa: Number((base.coldMoa * load.dispMult).toFixed(2)),
    };
  }

  _computeChronoSummary(rawStats = null) {
    const eff = this._getEffectiveStats(rawStats);
    const load = AMMO_LOADS[this.ammoId] || AMMO_LOADS.m193_55;
    const matching = this.chronoShots.filter((s) => s.ammoId === this.ammoId);
    if (matching.length === 0) {
      const lane = this.targetNodes[this.selectedLaneIdx]?.def || TARGET_LANES[1];
      const ext = evaluateExternalBallistics(lane.distanceYd, eff.muzzleVelFps);
      const ke = Math.round((load.grain * eff.muzzleVelFps * eff.muzzleVelFps) / 450437);
      return {
        ammoId: load.id,
        ammoLabel: load.shortName,
        grain: load.grain,
        shotsCount: 0,
        lastMvFps: eff.muzzleVelFps,
        avgMvFps: eff.muzzleVelFps,
        sdFps: 0.0,
        esFps: 0,
        energyFtLb: ke,
        lastTofMs: Math.round(ext.tofSec * 1000),
      };
    }
    const last = matching[matching.length - 1];
    const mvs = matching.map((s) => s.mvFps);
    const avg = mvs.reduce((a, b) => a + b, 0) / mvs.length;
    const minMv = Math.min(...mvs);
    const maxMv = Math.max(...mvs);
    const variance = mvs.length > 1
      ? mvs.reduce((acc, v) => acc + (v - avg) * (v - avg), 0) / (mvs.length - 1)
      : 0;
    return {
      ammoId: load.id,
      ammoLabel: load.shortName,
      grain: load.grain,
      shotsCount: matching.length,
      lastMvFps: last.mvFps,
      avgMvFps: Math.round(avg),
      sdFps: Number(Math.sqrt(variance).toFixed(1)),
      esFps: Math.round(maxMv - minMv),
      energyFtLb: last.energyFtLb,
      lastTofMs: last.tofMs,
    };
  }

  selectAmmoLoad(ammoId) {
    if (!AMMO_LOADS[ammoId]) return;
    this.ammoId = ammoId;
    const load = AMMO_LOADS[ammoId];
    this._reticleKey = '';
    this._syncHudLabels();
    const { stats } = this.getBuildAndStats();
    const eff = this._getEffectiveStats(stats);
    this._showShotBanner(
      `<b>Ammo Loaded: ${load.label}</b> · Nominal MV ${eff.muzzleVelFps} fps`,
      true,
      'mid'
    );
  }

  setWindMph(mph) {
    const v = THREE.MathUtils.clamp(Number(mph) || 0, -18, 18);
    this.baseWindMph = v;
    this.currentWindMph = v;
    this._syncHudLabels();
  }

  toggleRideBulletAuto(force = null) {
    this.rideBulletAuto = force !== null ? Boolean(force) : !this.rideBulletAuto;
    this.hudEl?.querySelector('#lr-btn-ride-cam')?.classList.toggle('active', this.rideBulletAuto);
    this._showShotBanner(
      this.rideBulletAuto
        ? '<b>🎥 Ride the Bullet Cam: ON</b> · Next shot launches slow-mo 5.56 bullet chase!'
        : '<b>🎥 Ride the Bullet Cam: OFF</b> · Real-time downrange vapor trace active',
      true,
      'mid'
    );
    return this.rideBulletAuto;
  }

  clickTurret(dir = 'up', steps = 1) {
    return this.zeroUI?.clickLiveTurret?.(dir, steps) || null;
  }

  resetReactiveTargets() {
    if (this.rangeMode === 'dueling_tree') {
      this.duelingTreePaddles.forEach((p) => {
        p.side = -1;
        p.ang = 0;
        p.angVel = 0;
        while (p.marksGrp.children.length > 0) {
          const m = p.marksGrp.children.pop();
          m.geometry?.dispose?.();
          m.material?.dispose?.();
        }
      });
      this.duelingTreeState = {
        ...this.duelingTreeState,
        active: true,
        started: false,
        startT: this.rangeElapsed,
        elapsedSec: 0,
        cleared: false,
      };
      this._showShotBanner('<b>Dueling Tree Reset</b> · Flip all 6 AR500 paddles from Left to Right against 5.5s Par!', true, 'mid');
    } else if (this.rangeMode === 'texas_star') {
      while (this._fallingStarPlates.length > 0) {
        const fp = this._fallingStarPlates.pop();
        this.fxGroup?.remove(fp.mesh);
        fp.mesh.geometry?.dispose?.();
        fp.mesh.material?.dispose?.();
      }
      this.texasStarPlates.forEach((p) => {
        p.attached = true;
        p.plateHolder.visible = true;
      });
      this.texasStarState = {
        ...this.texasStarState,
        active: true,
        started: false,
        startT: this.rangeElapsed,
        elapsedSec: 0,
        cleared: false,
        hubAngle: 0,
        hubOmega: 0,
      };
      if (this.texasStarHub) this.texasStarHub.rotation.z = 0;
      this._showShotBanner('<b>Texas Star Latched (5/5)</b> · Shoot 1 plate to unbalance gravity &amp; spin the star!', true, 'mid');
    } else if (this.rangeMode === 'reload_drill') {
      this.reloadDrillState = {
        ...this.reloadDrillState,
        stage: 'ready_shot1',
        started: false,
        startT: this.rangeElapsed,
        shot1Split: null,
        reloadSplit: null,
        platesHitAfterReload: 0,
        totalSec: null,
      };
      this.magRoundsLeft = 1;
      this._provingMagState = 'latched';
      this._provingAnimPct = 100;
      this._showShotBanner('<b>Closed-Bolt Reload Drill</b> · 1 rd chambered -> Fire -> Drop Mag -> Seat Full 30-Rd on Closed Bolt -> Hit 3 Plates!', true, 'good');
    }
    this._syncHudLabels();
  }

  setRangeMode(mode, opts = {}) {
    const valid = ['free_chrono', 'precision_zero', 'dueling_tree', 'texas_star', 'reload_drill', 'steel_run', 'group_5'];
    const next = valid.includes(mode) ? mode : 'free_chrono';
    if (next === 'precision_zero') {
      this.rangeMode = 'precision_zero';
      if (this.duelingTreeGroup) this.duelingTreeGroup.visible = false;
      if (this.texasStarGroup) this.texasStarGroup.visible = false;
      this.zeroUI?.openDirect('25m');
      this._syncHudLabels();
      return;
    }

    if (this.zeroUI?.active) this.zeroUI.leave();
    this.rangeMode = next;

    const showStandardLanes = next === 'free_chrono' || next === 'reload_drill' || next === 'steel_run' || next === 'group_5';
    for (const n of this.targetNodes) n.group.visible = showStandardLanes;
    if (this.duelingTreeGroup) this.duelingTreeGroup.visible = next === 'dueling_tree';
    if (this.texasStarGroup) this.texasStarGroup.visible = next === 'texas_star';

    if (next === 'dueling_tree' || next === 'texas_star') {
      this.userYawRad = 0;
      this.userPitchRad = 0;
    }

    this.startNewString();
    if (next === 'dueling_tree' || next === 'texas_star' || next === 'reload_drill') {
      this.resetReactiveTargets();
    } else if (!opts.skipBanner) {
      const banners = {
        free_chrono: '<b>Free Shoot &amp; Chrono</b> · 25m-300m AR500 steel, live MV/SD/ES chrono, vapor trace &amp; wind flags',
        steel_run: '<b>Steel Run 60s</b> · Hit plates &amp; switch distances for streak multiplier',
        group_5: '<b>5-Shot Precision</b> · Breathe out, pause, squeeze trigger smoothly',
      };
      this._showShotBanner(banners[next] || banners.free_chrono, true, 'good');
    }
    this._syncHudLabels();
  }

  _getScopeLensRadiusPx(w, h) {
    return Math.min(w * 0.39, h * 0.322);
  }

  _ensureScopeRenderTarget(renderer) {
    if (!renderer) return null;
    const size = new THREE.Vector2();
    renderer.getDrawingBufferSize(size);
    const rw = Math.max(256, Math.min(2048, Math.round(size.x)));
    const rh = Math.max(256, Math.min(2048, Math.round(size.y)));
    if (!this._scopeLensRT || this._scopeLensRT.width !== rw || this._scopeLensRT.height !== rh) {
      this._scopeLensRT?.dispose?.();
      this._scopeLensRT = new THREE.WebGLRenderTarget(rw, rh, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false,
      });
    }
    return this._scopeLensRT;
  }

  _updatePipLensQuad(w, h) {
    if (!this._pipLensMesh || !this._pipOrthoCam) return;
    this._pipOrthoCam.left = -w * 0.5;
    this._pipOrthoCam.right = w * 0.5;
    this._pipOrthoCam.top = h * 0.5;
    this._pipOrthoCam.bottom = -h * 0.5;
    this._pipOrthoCam.updateProjectionMatrix();

    const r = this._getScopeLensRadiusPx(w, h);
    this._pipLensMesh.scale.set(r, r, 1);
    if (this._pipLensUniforms) {
      this._pipLensUniforms.uUvScale.value.set(r / Math.max(1, w), r / Math.max(1, h));
    }
  }

  _installPipAfterRenderHook() {
    if (this._afterRenderInstalled || !this.scene) return;
    this._prevSceneOnAfterRender = this.scene.onAfterRender;
    this._afterRenderInstalled = true;

    // Ensure all scene lights also illuminate Layer 2 (3D First-Person Modded AR-15 Rig & Spinning Brass)
    this.scene.traverse((obj) => {
      if (obj.isLight) obj.layers.enable(2);
    });
    if (this.fpRifleGroup && !this._fpDedicatedSun) {
      const fpSun = new THREE.DirectionalLight(0xfff4d6, 3.8);
      fpSun.position.set(3.5, 6.5, 2.0);
      fpSun.layers.set(2);
      const fpRim = new THREE.DirectionalLight(0x93c5fd, 1.6);
      fpRim.position.set(-4.0, 4.0, -2.0);
      fpRim.layers.set(2);
      const fpHemi = new THREE.HemisphereLight(0xdbeafe, 0xd4a373, 1.85);
      fpHemi.layers.set(2);
      this.fpRifleGroup.add(fpSun, fpRim, fpHemi);
      this._fpDedicatedSun = fpSun;
    }

    this.scene.onAfterRender = (renderer, scn, cam) => {
      if (typeof this._prevSceneOnAfterRender === 'function') {
        try { this._prevSceneOnAfterRender(renderer, scn, cam); } catch (_) {}
      }
      if (!this.active || this._inCustomPass || this._bulletReplay?.active || cam !== this.camera) return;
      const { stats } = this.getBuildAndStats();
      const spec = reticleSpec(stats, 0);
      const magnified = (spec.kind === 'chevron' || spec.kind === 'ffp_cross') && stats.activeMag > 1.08;
      const w = window.innerWidth || 1440;
      const h = window.innerHeight || 900;
      const aspect = w / Math.max(1, h);

      this._inCustomPass = true;
      const prevAutoClear = renderer.autoClear;
      try {
        if (this._fpCam) {
          this._fpCam.aspect = aspect;
          this._fpCam.position.copy(this.camera.position);
          this._fpCam.quaternion.copy(this.camera.quaternion);
          this._fpCam.updateProjectionMatrix();
        }

        if (magnified && this._scopeLensRT && this._periphCam && this._pipLensMesh) {
          // 1. Render Both-Eyes-Open 48-deg Peripheral Arizona Desert Range from clear outdoor position
          //    (or forward Prone Shooting Mat at Z=26.85m!) so 100% of peripheral surround has unobstructed desert sightlines!
          this._periphCam.fov = 48;
          this._periphCam.aspect = aspect;
          const periphZ = Math.max(19.2, this.camera.position.z);
          const periphY = this.postureId === 'prone'
            ? Math.max(0.88, this.camera.position.y)
            : 2.65;
          this._periphCam.position.set(0, periphY, periphZ);
          this._periphCam.quaternion.copy(this.camera.quaternion);
          this._periphCam.updateProjectionMatrix();
          renderer.autoClear = true;
          renderer.render(this.scene, this._periphCam);

          // 2. Composite razor-sharp magnified optical view via custom GLSL Schott shader (zero per-frame shader recompile!)
          renderer.autoClear = false;
          if (this._pipLensUniforms) {
            this._pipLensUniforms.tDiffuse.value = this._scopeLensRT.texture;
            this._pipLensUniforms.uEyeOffset.value.set(
              -(this._eyeShadowX || 0) - (this.recoilYawRad || 0) * 6.5,
              -(this._eyeShadowY || 0) + (this.recoilPitchRad || 0) * 6.5
            );
            const isAcogOptic = spec.kind === 'chevron';
            this._pipLensUniforms.uEyeBoxTightness.value = isAcogOptic ? 1.55 : (0.55 + 0.75 * Math.max(0, (stats.activeMag - 1.0) / 5.0));
            const heatNorm = THREE.MathUtils.clamp((this.barrelTempF - 245.0) / 140.0, 0.0, 1.0);
            this._pipLensUniforms.uBarrelHeat.value = Math.max(heatNorm, Math.max(0, (this.barrelHeat || 0) - 0.55) * 1.4);
            this._pipLensUniforms.uTime.value = this.rangeElapsed || 0.0;
          }
          this._updatePipLensQuad(w, h);
          renderer.clearDepth();
          renderer.render(this._pipOrthoScene, this._pipOrthoCam);

          // 3. Render Layer-2 3D First-Person Modded AR-15 Rig, Bench Chrono & Ejecting Brass in right shoulder!
          //    Temporarily clear scene.background so WebGLBackground does NOT wipe the peripheral desert & PiP lens!
          const savedBg = this.scene.background;
          this.scene.background = null;
          try {
            renderer.clearDepth();
            renderer.render(this.scene, this._fpCam);
          } finally {
            this.scene.background = savedBg;
          }
        } else if (this._fpCam) {
          // 1x Optics (Red Dot, Irons, LPVO @ 1x): main pass rendered 1x world; overlay 3D First-Person Rifle Rig!
          const savedBg = this.scene.background;
          this.scene.background = null;
          try {
            renderer.autoClear = false;
            renderer.clearDepth();
            renderer.render(this.scene, this._fpCam);
          } finally {
            this.scene.background = savedBg;
          }
        }
      } finally {
        renderer.autoClear = prevAutoClear;
        this._inCustomPass = false;
      }
    };
  }

  _removePipAfterRenderHook() {
    if (!this._afterRenderInstalled || !this.scene) return;
    this.scene.onAfterRender = this._prevSceneOnAfterRender || (() => {});
    this._afterRenderInstalled = false;
  }

  enter(laneIdx = null) {
    if (laneIdx !== null) this.selectedLaneIdx = THREE.MathUtils.clamp(laneIdx, 0, TARGET_LANES.length - 1);
    const startCamPos = this.camera.position.clone();
    const startCamQuat = this.camera.quaternion.clone();

    this.active = true;
    this.world?.armoryStations?.hidePopover?.();
    document.body.classList.add('range-mode-active');
    this._applyInputDeviceCopy();
    this._syncShadesVisuals();

    // Physical Bench-to-Shoulder Transition: step out onto firing line & open Sonoran canyon acoustic IR!
    if (typeof window.SpeedTacPortal?.stepToFiringLine === 'function') {
      window.SpeedTacPortal.stepToFiringLine({ source: 'liveRange', instant: true });
    } else {
      window.SpeedTacPortal?.openDoor?.({ source: 'liveRange', instant: true });
    }
    // Ensure renderer matches full window size even if booted in fixed audit resolution
    if (this.world?.renderer) {
      const ren = this.world.renderer;
      if (ren.domElement.width !== Math.round(window.innerWidth * ren.getPixelRatio())) {
        ren.setSize(window.innerWidth, window.innerHeight);
      }
      this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    }
    this.audio?.setReverbEnvironment?.('sonoran_canyon');
    this._shoulderGlide = {
      t0: performance.now(),
      durMs: 620,
      fromPos: startCamPos,
      fromQuat: startCamQuat,
    };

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
      this.scene.fog = null;
    }
    this._savedCamFar = this.camera.far;
    this.camera.near = 0.25;
    this.camera.far = 330;
    this.camera.updateProjectionMatrix();
    this._lastUpdateWallMs = performance.now();

    if (this.world?.arCycle3D?.group) {
      this._savedRigVisible = this.world.arCycle3D.group.visible;
      this.world.arCycle3D.group.visible = false;
    }
    this._reticleKey = '';
    this._installPipAfterRenderHook();

    const { build, stats } = this.getBuildAndStats();
    this._syncFirstPersonRifleBuild(build, stats);

    if (this.corridorGroup) this.corridorGroup.visible = true;
    this.hudEl?.classList.remove('hidden');
    this.resultsModalEl?.classList.add('hidden');

    if (this.world?.arCycle3D) {
      this.world.arCycle3D.setMode('cycle');
      this.world.arCycle3D.setExactCycleFraction(0.375);
    }

    if (this.rangeMode === 'dueling_tree' || this.rangeMode === 'texas_star' || this.rangeMode === 'reload_drill') {
      this.setRangeMode(this.rangeMode);
    } else {
      for (const n of this.targetNodes) n.group.visible = true;
      if (this.duelingTreeGroup) this.duelingTreeGroup.visible = false;
      if (this.texasStarGroup) this.texasStarGroup.visible = false;
      this.startNewString();
      this.selectTargetLane(this.selectedLaneIdx, false);
    }
    this.zeroUI?.syncLiveTurretPod?.();
  }

  exit() {
    if (!this.active) return;
    this._removePipAfterRenderHook();
    this._shoulderGlide = null;
    this._clearBulletReplay3D();
    document.getElementById('lr-trajectory-modal')?.remove();
    this.zeroUI?.leave();
    this.active = false;
    this.audio?.setReverbEnvironment?.('indoor_bay');
    document.body.classList.remove('range-mode-active', 'range-irons-focus', 'range-shades-smoke', 'range-shades-amber');
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.breathHolding = false;
    this._shiftKeyDown = false;
    this._setFiringBenchVisibility(true);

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
    this.camera.far = Math.max(this._savedCamFar || 520, 520);
    this.camera.updateProjectionMatrix();

    if (this.corridorGroup) this.corridorGroup.visible = false;
    this.hudEl?.classList.add('hidden');
    this.resultsModalEl?.classList.add('hidden');
    this._clearAimHintTimers();
    this._publishCorkboardTelemetry();
  }

  _clearAimHintTimers() {
    if (this._aimHintTimer) {
      clearTimeout(this._aimHintTimer);
      this._aimHintTimer = null;
    }
    if (this._aimHintFadeTimer) {
      clearTimeout(this._aimHintFadeTimer);
      this._aimHintFadeTimer = null;
    }
  }

  _dismissAimHint(immediate = false) {
    this._clearAimHintTimers();
    const ah = this.hudEl?.querySelector('#lr-aim-hint');
    if (!ah || ah.classList.contains('hidden')) return;
    try { localStorage.setItem('speedtac.lrAimHint.v1', '1'); } catch (_) {}
    if (immediate) {
      ah.classList.remove('fading');
      ah.classList.add('hidden');
      return;
    }
    ah.classList.add('fading');
    this._aimHintFadeTimer = setTimeout(() => {
      ah.classList.add('hidden');
      ah.classList.remove('fading');
      this._aimHintFadeTimer = null;
    }, 460);
  }

  _scheduleAimHintAutoFade(delayMs = 2200) {
    this._clearAimHintTimers();
    const ah = this.hudEl?.querySelector('#lr-aim-hint');
    if (!ah || ah.classList.contains('hidden')) return;
    ah.classList.remove('fading');
    this._aimHintTimer = setTimeout(() => {
      this._aimHintTimer = null;
      this._dismissAimHint(false);
    }, delayMs);
  }

  _publishCorkboardTelemetry() {
    const stations = this.world?.armoryStations;
    if (!stations || typeof stations.updateShotGroupCorkboard !== 'function') return null;
    const { build, stats } = this.getBuildAndStats();
    const opticSpec = this.getLiveOpticSpec(build);
    const posture = TACTICAL_POSTURES[this.postureId] || TACTICAL_POSTURES.standing;
    const blast = this.getLiveMuzzleBlast(build);
    const ammo = AMMO_LOADS[this.ammoId] || AMMO_LOADS.m193_55;
    let groupMoa = null;
    const recent = this._corkboardShots.slice(-20);
    if (recent.length >= 2) {
      let maxDist = 0;
      for (let i = 0; i < recent.length; i++) {
        for (let j = i + 1; j < recent.length; j++) {
          const d = Math.hypot((recent[i].dxMoa || 0) - (recent[j].dxMoa || 0), (recent[i].dyMoa || 0) - (recent[j].dyMoa || 0));
          if (d > maxDist) maxDist = d;
        }
      }
      groupMoa = Number(maxDist.toFixed(2));
    }
    return stations.updateShotGroupCorkboard({
      shots: recent,
      totalShots: this._corkboardTotalShots,
      totalHits: this._corkboardTotalHits,
      bestDistYd: this._corkboardBestDistYd,
      groupMoa,
      opticLabel: opticSpec?.shortName || opticSpec?.name || stats?.parts?.optic?.shortName || 'TA31 4x32 ACOG',
      muzzleLabel: blast?.suppressed ? 'QD 5.56 Suppressor' : (blast?.deviceName || '3-Chamber Brake'),
      postureLabel: posture?.shortLabel || posture?.label || 'Stand 1.62m',
      ammoLabel: ammo?.shortName || '55gr M193',
    });
  }

  startNewString() {
    const { build, stats } = this.getBuildAndStats();
    this.stringIndex += 1;
    // In Zero Range, each 5-round group must draw fresh dispersion rather than replaying Group 1!
    const salt = this.zeroUI?.active
      ? `zero_a${this.zeroUI._attempt || 1}_g${this.stringIndex}`
      : 'range_v1';
    this._rng = createSeededRng(hashBuildSeed(build, salt));
    this._trackRng = createSeededRng(hashBuildSeed(build, `${salt}_trk`));
    this.shots = [];
    this.recoilPitchRad = 0.0;
    this.recoilYawRad = 0.0;
    this.recoilBackZ = 0.0;
    this._trigPtr = null;
    this._trigHeld = null;
    this._trigMustLift = false;
    this._spaceSqueeze = null;
    this._followThrough = null;
    this._followThroughPenaltyMult = 1.0;
    this._glide = null;
    this._aimTravel = 0;
    this._aimMovedInString = false;
    this._steelRunFinished = false;
    this.magRoundsLeft = stats.parts.mag.capacity || 30;
    this._provingMagState = 'latched';
    this._provingAnimPct = 100;
    const ah = this.hudEl?.querySelector('#lr-aim-hint');
    let seenHint = false;
    try { seenHint = localStorage.getItem('speedtac.lrAimHint.v1') === '1'; } catch (_) {}
    if (ah) {
      ah.classList.remove('fading');
      const shouldHide = seenHint || Boolean(this.zeroUI?.active);
      ah.classList.toggle('hidden', shouldHide);
      if (!shouldHide) this._scheduleAimHintAutoFade(2200);
    }
    this.stringStartTime = this.rangeElapsed;
    this.lastShotTime = null;
    this.zoomPenaltyAccumSec = 0.0;
    this.reloadPenaltyAccumSec = 0.0;
    this.didTacReload = false;
    this.tacReloadLatched = stats.seating.latched;
    this.fatigueAccum = 0.0;
    this.lungStamina = 1.0;
    this.holdElapsed = 0.0;
    this.breathPhase = 0.72; // Start settled in natural respiratory exhale pause
    this.resultsModalEl?.classList.add('hidden');
    this._clearSplatters();
    this._newTriggerTrack(stats);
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
    const moveMag = Math.hypot(dxPx, dyPx);
    if (moveMag > 1.2) {
      this._lastAimMoveT = this.rangeElapsed;
    }
    if (!this._aimMovedInString && moveMag > 0.4) {
      this._aimMovedInString = true;
      this._dismissAimHint(true);
      if (this.shots.length === 0) {
        this.stringStartTime = this.rangeElapsed;
      }
    }
    this._aimTravel += moveMag;
    if (this._aimTravel > 120) {
      this._dismissAimHint(true);
    }
    if (this._glide) return;

    const nowMs = performance.now();
    const dtm = Math.max(4, Math.min(60, nowMs - (this._lastAimPtrTs || nowMs - 16)));
    this._lastAimPtrTs = nowMs;
    const v = moveMag / dtm;
    const { stats } = this.getBuildAndStats();
    const ppm = pixelsPerMoa(window.innerHeight, viewFovDeg(stats));
    let sens = (MOA_TO_RAD / ppm) * (isTouch ? 0.68 : 0.5);

    // Flick-to-target glide: quick flick toward a steel lane swings to it and stops ~1.5 target widths short
    if (!this.zeroUI?.active && v > 0.65 && moveMag > 6) {
      const ux = -dxPx / moveMag;
      const uy = -dyPx / moveMag;
      let best = null;
      let bestScore = 0;
      for (let i = 0; i < this.targetNodes.length; i++) {
        const n = this.targetNodes[i];
        const dYawMoa = (n.yawRad - this.userYawRad) * RAD_TO_MOA;
        const dPitchMoa = (0 - this.userPitchRad) * RAD_TO_MOA;
        const dMoa = Math.hypot(dYawMoa, dPitchMoa);
        if (dMoa < n.radiusMoa * 3.2) continue;
        const cosA = (dYawMoa * ux + dPitchMoa * uy) / dMoa;
        const sc = cosA / (1 + dMoa / 240);
        if (cosA > 0.78 && sc > bestScore) {
          bestScore = sc;
          best = { idx: i, node: n, dYawRad: n.yawRad - this.userYawRad, dPitchRad: -this.userPitchRad, dMoa };
        }
      }
      if (best) {
        const stopShortMoa = best.node.radiusMoa * 3.0; // ~1.5 full target widths short
        const k = 1 - Math.min(0.5, stopShortMoa / best.dMoa);
        this._glide = {
          fYaw: this.userYawRad,
          fPitch: this.userPitchRad,
          tYaw: THREE.MathUtils.clamp(this.userYawRad + best.dYawRad * k, -0.14, 0.14),
          tPitch: THREE.MathUtils.clamp(this.userPitchRad + best.dPitchRad * k, -0.06, 0.06),
          t0: this.rangeElapsed,
          dur: 0.14 + Math.min(0.10, best.dMoa / 1600),
        };
        this.selectedLaneIdx = best.idx;
        this.hudEl?.querySelectorAll('[data-lr-lane]').forEach((b, idx) => b.classList.toggle('active', idx === best.idx));
        return;
      }
    }

    // Slow-drag settle damping: lose half speed inside target silhouette
    if (!this.zeroUI?.active && v < 0.32) {
      for (const n of this.targetNodes) {
        const dYawMoa = Math.abs(this.userYawRad - n.yawRad) * RAD_TO_MOA;
        const dPitchMoa = Math.abs(this.userPitchRad) * RAD_TO_MOA;
        const d = Math.hypot(dYawMoa, dPitchMoa) / Math.max(1, n.radiusMoa);
        if (d < 2.5) {
          sens *= d < 1.0 ? 0.5 : 0.5 + (0.5 * (d - 1.0)) / 1.5;
          break;
        }
      }
    }

    this.userYawRad = THREE.MathUtils.clamp(this.userYawRad - dxPx * sens, -0.14, 0.14);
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

  proveDropMag() {
    if (!this.active) return;
    this.audio?.ensureRunning?.();
    this._provingMagState = 'dropped';
    this._provingAnimPct = 0;
    this.magRoundsLeft = 0;
    if (this.audio?.playMagDetach) this.audio.playMagDetach(null);
    if (this.rangeMode === 'reload_drill' && this.reloadDrillState.stage === 'need_drop') {
      this.reloadDrillState.stage = 'need_seat';
      this._showShotBanner('<b>Step 2: Empty Mag Dropped!</b> · Bolt is CLOSED · Now tap <b>2 · Seat 30-Rd</b>!', true, 'mid');
    } else {
      this._showShotBanner('<b>Mag Dropped</b> · Bolt remains CLOSED in battery · Tap <b>2 · Seat 30-Rd</b>', true, 'mid');
    }
    this._syncHudLabels();
  }

  proveSeatClosedBolt() {
    if (!this.active) return;
    this.audio?.ensureRunning?.();
    const { build, stats } = this.getBuildAndStats();
    const reload = resolveTacReload(stats);
    const cap = stats.parts.mag.capacity || 30;
    this.didTacReload = true;
    this.tacReloadLatched = reload.latched;

    if (reload.latched) {
      this._provingMagState = 'latched';
      this._provingAnimPct = 100;
      this.magRoundsLeft = cap;
      if (this.audio?.playMagInsert) this.audio.playMagInsert(true, null);
      else this.audio?.playMagSeatClick?.();
      const patNote = build.carrier === 'carrier_speedtac' ? ' · Speed-Tac Dual-Relief (U.S. Pat. 11,204,208 B1)' : '';
      if (this.rangeMode === 'reload_drill' && (this.reloadDrillState.stage === 'need_seat' || this.reloadDrillState.stage === 'need_drop')) {
        this.reloadDrillState.reloadSplit = Number(Math.max(0.15, this.rangeElapsed - this.reloadDrillState.startT + this.reloadPenaltyAccumSec).toFixed(2));
        this.reloadDrillState.stage = 'hit_3_plates';
        this.reloadDrillState.platesHitAfterReload = 0;
        this._showShotBanner(
          `<b>CLICK! 30-RD SEATED ON CLOSED BOLT (0.00s STALL)</b>${patNote} · <b>HIT 3 PLATES NOW!</b>`,
          true,
          'good'
        );
      } else {
        this._showShotBanner(
          `<b>CLICK! ${stats.seating.roundsSeated}/${cap} LATCHED ON CLOSED BOLT</b> (${stats.seating.peakForceLbf} lbf · +0.00s)${patNote}`,
          true,
          'good'
        );
      }
    } else {
      this._provingMagState = 'stalled';
      this._provingAnimPct = reload.stopPct;
      this.magRoundsLeft = 0;
      if ((this._isSteelRunActive() || this.rangeMode === 'reload_drill') && (this.shots.length > 0 || this.reloadDrillState.started)) {
        this.reloadPenaltyAccumSec += reload.penaltySec;
      }
      if (this.audio?.playMagInsert) this.audio.playMagInsert(false, null);
      else this.audio?.playFlatStackBind?.();
      this._showShotBanner(
        `<b>STALLED AT ${reload.stopPct}%!</b> ${stats.parts.carrier.shortName} blocks full ${cap}-rd mag on closed bolt (+${reload.penaltySec.toFixed(2)}s slap penalty)`,
        false,
        'miss'
      );
    }
    this._syncHudLabels();
  }

  proveSlapHome() {
    if (!this.active) return;
    this.audio?.ensureRunning?.();
    const { stats } = this.getBuildAndStats();
    const cap = stats.parts.mag.capacity || 30;
    this._provingMagState = 'latched';
    this._provingAnimPct = 100;
    this.magRoundsLeft = cap;
    if (this.audio?.playPalmTap) this.audio.playPalmTap(true, null);
    else this.audio?.playMagSeatClick?.();
    if (this.rangeMode === 'reload_drill' && (this.reloadDrillState.stage === 'need_seat' || this.reloadDrillState.stage === 'need_drop')) {
      this.reloadDrillState.reloadSplit = Number(Math.max(0.25, this.rangeElapsed - this.reloadDrillState.startT + this.reloadPenaltyAccumSec).toFixed(2));
      this.reloadDrillState.stage = 'hit_3_plates';
      this.reloadDrillState.platesHitAfterReload = 0;
      this._showShotBanner(
        `<b>Double-Slap Seated (+${RANGE.reload_stall_penalty_s.toFixed(2)}s stall)</b> · <b>NOW HIT 3 PLATES!</b>`,
        true,
        'mid'
      );
    } else {
      this._showShotBanner(`<b>Double-Slap Seated</b> · Forced latch after +${RANGE.reload_stall_penalty_s.toFixed(2)}s stall penalty`, true, 'mid');
    }
    this._syncHudLabels();
  }

  _syncProvingWidget(stats) {
    if (!this.hudEl || !stats) return;
    const { build } = this.getBuildAndStats();
    const proveCard = this.hudEl.querySelector('#lr-proving-widget');
    const badge = this.hudEl.querySelector('#lr-prove-badge');
    const partsEl = this.hudEl.querySelector('#lr-prove-parts');
    const barEl = this.hudEl.querySelector('#lr-prove-bar');
    const statusEl = this.hudEl.querySelector('#lr-prove-status');
    const slapBtn = this.hudEl.querySelector('#lr-prove-slap');
    const dropBtn = this.hudEl.querySelector('#lr-prove-drop');
    const seatBtn = this.hudEl.querySelector('#lr-prove-seat');

    const shouldExpand = this.rangeMode === 'reload_drill' || this._provingMagState !== 'latched';
    proveCard?.classList.toggle('compact', !shouldExpand);
    if (dropBtn) {
      dropBtn.textContent = shouldExpand ? '1 · Drop Mag' : 'Drop Mag';
    }

    const isSpeedTac = build?.carrier === 'carrier_speedtac';
    if (badge) {
      badge.className = `lr-proving-badge ${isSpeedTac ? 'verified' : 'modeled'}`;
      badge.textContent = isSpeedTac ? 'VERIFIED SLOT · PAT. 11,204,208 B1' : 'MODELED';
    }
    if (partsEl) {
      partsEl.textContent = `${stats.parts.carrier.shortName} · ${stats.parts.mag.shortName} · ${stats.parts.trigger.shortName}`;
    }
    const cap = stats.parts.mag.capacity || 30;
    if (seatBtn) {
      seatBtn.textContent = `2 · Seat ${cap}-Rd`;
    }
    if (barEl && statusEl) {
      if (this._provingMagState === 'dropped') {
        barEl.style.width = '0%';
        barEl.style.background = '#64748b';
        statusEl.style.color = '#cbd5e1';
        statusEl.textContent = `MAG OUT · BOLT CLOSED · TAP SEAT ${cap}-RD`;
        if (slapBtn) slapBtn.style.display = 'none';
      } else if (this._provingMagState === 'stalled') {
        barEl.style.width = `${stats.seating.stopPct}%`;
        barEl.style.background = 'linear-gradient(90deg, #f59e0b, #ef4444)';
        statusEl.style.color = '#fca5a5';
        statusEl.textContent = `${stats.seating.statusText.replace(/\u2014/g, '-')} (+${RANGE.reload_stall_penalty_s.toFixed(2)}s)`;
        if (slapBtn) slapBtn.style.display = 'inline-flex';
      } else {
        const readyText = stats.seating.latched
          ? `${stats.seating.statusText.replace(/\u2014/g, '-')}${isSpeedTac ? ' · Stripped carrier only · Fit depends on your magazine.' : ''}`
          : `READY (${this.magRoundsLeft}/${cap}) · CLOSED-BOLT RELOAD STALLS AT ${stats.seating.stopPct}%`;
        barEl.style.width = '100%';
        barEl.style.background = stats.seating.latched ? 'linear-gradient(90deg, #22c55e, #4ade80)' : 'linear-gradient(90deg, #38bdf8, #fbbf24)';
        statusEl.style.color = stats.seating.latched ? '#86efac' : '#fde68a';
        statusEl.textContent = readyText;
        if (slapBtn) slapBtn.style.display = 'none';
      }
    }
    this.hudEl.querySelectorAll('[data-lr-qcarrier]').forEach((b) => {
      b.classList.toggle('active', b.dataset.lrQcarrier === build?.carrier);
    });
    this.hudEl.querySelectorAll('[data-lr-qtrig]').forEach((b) => {
      b.classList.toggle('active', b.dataset.lrQtrig === build?.trigger);
    });
  }

  performTacticalReload() {
    if (!this.active) return;
    const { stats } = this.getBuildAndStats();
    const wasBoltLockedOpen = this.magRoundsLeft <= 0 && this._provingMagState !== 'dropped' && this._provingMagState !== 'stalled';

    if (wasBoltLockedOpen) {
      // Empty magazine reload on an open bolt: any in-spec mag seats, costs a standard bolt-release beat (0.85s)
      this.magRoundsLeft = stats.parts.mag.capacity || 30;
      this._provingMagState = 'latched';
      this._provingAnimPct = 100;
      this.reloadPenaltyAccumSec += 0.85;
      this._showShotBanner(`BOLT-RELEASE RELOAD · ${this.magRoundsLeft} RDS LOADED (+0.85s)`, true);
      if (this.audio?.playBoltDrop) this.audio.playBoltDrop(null);
      else this.audio?.playMagSeatClick?.();
      this._syncHudLabels();
      return;
    }

    this.proveSeatClosedBolt();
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

  _playOutdoorGunshot(recoilIdx = 1.0, buildOverride = null) {
    const blast = this.getLiveMuzzleBlast(buildOverride, this.postureId);
    this._lastMuzzleBlast = blast;
    if (this.audio?.playShot556) {
      this.audio.playShot556({
        hit: false,
        recoilIdx,
        pos: null,
        suppressed: blast.suppressed,
        overpressureMult: blast.overpressureMult,
        acousticImpulseDb: blast.acousticImpulseDb,
      });
      return;
    }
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

  _ensureFxTextures() {
    if (this._cloudPuffTex && this._leadSplatTex) return;
    // 1. Soft multi-lobe volumetric dust/smoke puff sprite texture (replaces hard 3D spheres!)
    const pc = document.createElement('canvas');
    pc.width = 128; pc.height = 128;
    const pg = pc.getContext('2d');
    for (const [ox, oy, r, a] of [[64, 64, 56, 0.55], [46, 58, 38, 0.35], [82, 60, 36, 0.35], [64, 44, 34, 0.32], [62, 80, 34, 0.28]]) {
      const gr = pg.createRadialGradient(ox, oy, 2, ox, oy, r);
      gr.addColorStop(0.0, `rgba(255,255,255,${a})`);
      gr.addColorStop(0.55, `rgba(245,242,236,${(a * 0.45).toFixed(3)})`);
      gr.addColorStop(1.0, 'rgba(255,255,255,0)');
      pg.fillStyle = gr;
      pg.fillRect(0, 0, 128, 128);
    }
    this._cloudPuffTex = new THREE.CanvasTexture(pc);

    // 2. Realistic 5.56mm starred lead-splash petal mark on white AR500 steel
    const lc = document.createElement('canvas');
    lc.width = 128; lc.height = 128;
    const lg = lc.getContext('2d');
    // Outer pulverized grey lead-dust halo
    const hg = lg.createRadialGradient(64, 64, 6, 64, 64, 58);
    hg.addColorStop(0.0, 'rgba(30, 35, 44, 0.96)');
    hg.addColorStop(0.38, 'rgba(64, 72, 84, 0.85)');
    hg.addColorStop(0.72, 'rgba(94, 104, 118, 0.32)');
    hg.addColorStop(1.0, 'rgba(94, 104, 118, 0)');
    lg.fillStyle = hg;
    lg.fillRect(0, 0, 128, 128);
    // 16 jagged radial molten-lead splash rays
    lg.strokeStyle = 'rgba(51, 58, 69, 0.78)';
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * Math.PI * 2 + (k % 3) * 0.11;
      const len = 34 + (k % 4) * 6.5;
      lg.lineWidth = 2.6 - (k % 2) * 0.9;
      lg.beginPath();
      lg.moveTo(64, 64);
      lg.lineTo(64 + Math.cos(ang) * len, 64 + Math.sin(ang) * len);
      lg.stroke();
    }
    // Dark bare-steel impact core + bright silver copper/lead jacket fleck
    lg.fillStyle = '#181c24';
    lg.beginPath(); lg.arc(64, 64, 14, 0, Math.PI * 2); lg.fill();
    lg.fillStyle = '#94a3b8';
    lg.beginPath(); lg.arc(61, 61, 4.5, 0, Math.PI * 2); lg.fill();
    this._leadSplatTex = new THREE.CanvasTexture(lc);
    this._leadSplatTex.colorSpace = THREE.SRGBColorSpace;
  }

  _spawnSteelSparks(worldX, worldY, worldZ, count = 14) {
    if (!this.fxGroup) return;
    for (let i = 0; i < count; i++) {
      const sGeo = new THREE.BoxGeometry(0.014, 0.014, 0.09);
      const sMat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : (i % 2 === 0 ? 0xfef08a : 0xf97316),
        transparent: true,
        opacity: 1.0,
        fog: false,
      });
      const sm = new THREE.Mesh(sGeo, sMat);
      sm.position.set(worldX, worldY, worldZ - 0.04);
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = 2.6 + Math.random() * 4.8;
      const vel = new THREE.Vector3(
        Math.cos(ang) * spd,
        Math.sin(ang) * spd + 1.4,
        -0.8 - Math.random() * 1.8
      );
      this.fxGroup.add(sm);
      this._sparks.push({ mesh: sm, vel, age: 0, life: 0.22 + Math.random() * 0.18 });
    }
  }

  _spawnBermDustPuff(worldX, worldY, worldZ, scaleRef = 0.25) {
    if (!this.fxGroup) return;
    this._ensureFxTextures();
    // Wind-drifting caliche dust plume: drifts horizontally at exact currentWindMph (1 mph = 0.44704 m/s; +mph -> +X Left!)
    const windVelX = (this.currentWindMph || 0) * 0.44704;
    const puffCount = 12;
    for (let i = 0; i < puffCount; i++) {
      const r = Math.max(0.18, scaleRef * (0.85 + Math.random() * 1.35));
      const mat = new THREE.SpriteMaterial({
        map: this._cloudPuffTex,
        color: i % 3 === 0 ? 0xe5cca8 : (i % 3 === 1 ? 0xcab089 : 0xae8f67),
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        fog: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.scale.setScalar(r * 2.3);
      sp.position.set(
        worldX + (Math.random() - 0.5) * r * 0.85,
        Math.max(0.22, worldY + (Math.random() - 0.22) * r * 0.7),
        worldZ - 0.25 + (Math.random() - 0.5) * 0.35
      );
      mat.rotation = Math.random() * Math.PI * 2;
      this.fxGroup.add(sp);
      this._dustPuffs.push({
        mesh: sp,
        baseScale: r * 2.3,
        vx: windVelX * (0.78 + Math.random() * 0.45) + (Math.random() - 0.5) * 0.28,
        vy: 0.65 + Math.random() * 1.05,
        vz: -0.14 + Math.random() * 0.22,
        baseOpacity: 0.86,
        age: 0,
        life: 1.65 + Math.random() * 0.85,
      });
    }
  }

  _spawnProjectileAndVaporTrace({ effStats, distanceYd, zDist, targetWorldPos, impactXMoa, impactYMoa, tofSec, onArrival = null }) {
    if (!this.fxGroup || !this.camera) {
      onArrival?.();
      return;
    }
    this._ensureFxTextures();
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);

    // 1. Muzzle & Ejection-Port Cordite Propellant Smoke Wisps
    for (let i = 0; i < 4; i++) {
      const isPort = i === 3;
      const smMat = new THREE.SpriteMaterial({
        map: this._cloudPuffTex,
        color: isPort ? 0xdbeafe : (i === 0 ? 0xe2e8f0 : 0x94a3b8),
        transparent: true,
        opacity: isPort ? 0.24 : 0.22,
        depthWrite: false,
        fog: false,
      });
      const sp = new THREE.Sprite(smMat);
      const bSc = isPort ? 0.16 : (0.28 + i * 0.11);
      sp.scale.setScalar(bSc);
      sp.position.copy(this.camera.position)
        .addScaledVector(camFwd, isPort ? 0.56 : (1.35 + i * 0.35))
        .addScaledVector(camUp, isPort ? -0.11 : (-0.18 + i * 0.03))
        .addScaledVector(camRight, isPort ? 0.16 : ((i - 1) * 0.08));
      smMat.rotation = Math.random() * Math.PI * 2;
      this.fxGroup.add(sp);
      this._dustPuffs.push({
        mesh: sp,
        baseScale: bSc,
        vx: (this.currentWindMph || 0) * 0.18 + 0.25,
        vy: 0.18 + Math.random() * 0.12,
        vz: 0.08,
        baseOpacity: isPort ? 0.24 : 0.22,
        age: 0,
        life: 1.05 + i * 0.22,
      });
    }

    // 2. Build True E.trajectoryPath(...) + Crosswind 3D Flight Curve from Muzzle to Impact!
    const zeroShift = this.zeroUI?.shiftFor(effStats) || { x: 0, y: 0 };
    const traj = trajectoryPath({
      stats: effStats,
      distanceYd: Math.max(25, Math.round(distanceYd)),
      zeroShift,
      stepYd: distanceYd > 120 ? 5 : 2.5,
    });
    const startP = this.camera.position.clone()
      .addScaledVector(camFwd, 1.35)
      .addScaledVector(camRight, 0.03)
      .addScaledVector(camUp, -0.065);
    const worldDx = zDist * Math.tan(impactXMoa * MOA_TO_RAD);
    const worldDy = zDist * Math.tan(impactYMoa * MOA_TO_RAD);
    const endP = new THREE.Vector3(targetWorldPos.x + worldDx, targetWorldPos.y + worldDy, targetWorldPos.z - 0.05);

    const endHeightIn = traj.atTarget.heightIn || 0;
    const pts = traj.samples.map((s) => {
      const u = THREE.MathUtils.clamp(s.distanceYd / Math.max(1, traj.atTarget.distanceYd), 0, 1);
      const base = startP.clone().lerp(endP, u);
      // Add true mid-flight parabolic trajectory rise above chord (exaggerated 3.2x visually so bullet swirl arc reads clearly in glass!)
      const chordH = endHeightIn * u;
      const riseAboveChordIn = (s.heightIn - chordH);
      base.y += riseAboveChordIn * 0.0254 * 3.2;
      // Add quadratic lag-time wind curvature bow along flight
      const windBowM = (this.currentWindMph || 0) * 0.012 * u * (1 - u) * (distanceYd / 100);
      base.x -= windBowM;
      return base;
    });
    const flightCurve = new THREE.CatmullRomCurve3(pts.length >= 2 ? pts : [startP, endP]);

    // 3. Visible Supersonic Bullet Vapor Trace ("Bullet Swirl / Air Wake") downrange!
    const traceRadius = distanceYd >= 200 ? 0.016 : (distanceYd >= 80 ? 0.011 : 0.007);
    const trGeo = new THREE.TubeGeometry(flightCurve, 28, traceRadius, 6, false);
    const trMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      fog: false,
    });
    const trMesh = new THREE.Mesh(trGeo, trMat);
    this.fxGroup.add(trMesh);
    this._totalVaporTracesSpawned += 1;
    this._vaporTraces.push({
      mesh: trMesh,
      age: 0,
      life: Math.max(0.85, (tofSec || 0.12) + 0.95),
      baseOpacity: 0.38,
      windVx: (this.currentWindMph || 0) * 0.22,
    });

    // 4. Real Frame-Stepped 5.56 Copper-Jacketed Projectile + Supersonic Wake Ring!
    const projGrp = new THREE.Group();
    const copperMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, fog: false });
    const slug = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.14, 10), copperMat);
    slug.rotation.x = Math.PI * 0.5;
    const wakeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.032, 0.062, 16),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.65, side: THREE.DoubleSide, fog: false })
    );
    projGrp.add(slug, wakeRing);
    projGrp.position.copy(startP);
    this.fxGroup.add(projGrp);

    this._totalProjectilesSpawned += 1;
    this._inFlightProjectiles.push({
      mesh: projGrp,
      curve: flightCurve,
      elapsed: 0,
      tofSec: Math.max(0.035, tofSec || 0.11),
      distanceYd,
      arrived: false,
      onArrival,
    });
  }

  _spawnCornerBrass(stats) {
    const cyc = stats.cycle || {};
    // Ejection clock: 12:00 = forward, 3:00 = shooter's right (+X in _fpCam), 1:30 = overgassed forward-right!
    const clockHr = cyc.shortStroke ? 5.0 : (cyc.ejectionClock ?? 3.75);
    const thetaFromFwd = (clockHr / 12.0) * Math.PI * 2;
    const speedScale = cyc.shortStroke ? 0.36 : THREE.MathUtils.clamp((cyc.launchVelocityMps || 3.8) / 3.8, 0.60, 1.65);

    this._totalBrassSpawned += 1;

    // Schedule stereo-panned multi-bounce brass-on-concrete clink in spatial audio!
    this.audio?.playBrassConcreteClink?.({ clockHours: clockHr, delaySec: 0.34, bounces: 3 });

    // Spawn Layer-2 3D Bottlenecked 5.56x45mm Brass Casing only when external PBR rig isn't already ejecting 3D brass!
    if (this._fpBrassGroup && !this._fpExternalRig) {
      const caseGrp = new THREE.Group();
      caseGrp.name = 'LiveRange_BrassCasing_556';
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0x78350f,
        emissiveIntensity: 0.28,
        roughness: 0.24,
        metalness: 0.90,
        fog: false,
      });
      const neckMat = new THREE.MeshStandardMaterial({
        color: 0xb45309,
        roughness: 0.34,
        metalness: 0.85,
        fog: false,
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0056, 0.034, 10), brassMat);
      body.rotation.z = Math.PI * 0.5;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0048, 0.011, 10), neckMat);
      neck.rotation.z = Math.PI * 0.5;
      neck.position.x = -0.021;
      caseGrp.add(body, neck);
      caseGrp.scale.setScalar(1.22);
      this._setObjectLayerRecursive(caseGrp, 2);

      // Start right at the 3D rifle's open ejection port in _fpCam space!
      const handSign = this.shooterProfile.hand === 'left' ? -1 : 1;
      caseGrp.position.set(0.155 * handSign, -0.088, -0.48);

      const horizSpeed = 0.68 * speedScale;
      const vel = new THREE.Vector3(
        Math.sin(thetaFromFwd) * horizSpeed * handSign,
        (cyc.shortStroke ? 0.38 : 0.96) * speedScale,
        -Math.cos(thetaFromFwd) * horizSpeed // -Z is forward in _fpCam!
      );

      this._fpBrassGroup.add(caseGrp);
      this._brassCases.push({
        mesh: caseGrp,
        parentGrp: this._fpBrassGroup,
        vel,
        floorY: -0.34, // Concrete bench/pad bounce plane!
        bounced: false,
        spin: new THREE.Vector3(16 * speedScale, 26 * speedScale, 21 * speedScale),
        age: 0,
        life: 1.35,
      });
    }
  }

  _showShotBanner(text, isHit = true, tone = null) {
    const el = this.hudEl?.querySelector('#lr-shot-banner');
    const strip = this.hudEl?.querySelector('#lr-coach-strip');
    if (!el) return;
    if (String(text).includes('<')) el.innerHTML = text;
    else el.textContent = text;
    if (strip) {
      strip.classList.remove('good', 'mid', 'miss');
      strip.classList.add(tone || (isHit ? 'good' : 'miss'));
    }
    this._lastCalloutTimer = 4.5;
  }

  fireShot(pressResult = null) {
    if (!this.active || this._cardOpen()) return;
    if (this._isSteelRunActive() && this._steelRunFinished) return;
    const { build, stats } = this.getBuildAndStats();
    const effStats = this._getEffectiveStats(stats);

    if (this._provingMagState === 'dropped' || this._provingMagState === 'stalled') {
      this.audio?.playDryFire?.(null);
      this._showShotBanner(
        this._provingMagState === 'stalled'
          ? '<b>Magazine not latched!</b> · Tap <b>Slap Home</b> or swap to Speed-Tac Dual-Relief'
          : '<b>Magazine out!</b> · Tap <b>2 · Seat 30-Rd</b> on closed bolt',
        false,
        'miss'
      );
      return;
    }
    if ((this._isSteelRunActive() || this.rangeMode === 'reload_drill') && this.magRoundsLeft <= 0) {
      if (this.audio?.playDryFire) this.audio.playDryFire(null);
      else this._playTriggerResetClick();
      this._showShotBanner(
        this.rangeMode === 'reload_drill' && this.reloadDrillState.stage === 'need_drop'
          ? '<b>Chamber empty · Bolt CLOSED!</b> · Tap <b>1 · Drop Mag</b> -> <b>2 · Seat 30-Rd</b>!'
          : '<b>Magazine empty</b> · Tap 🔋 Reload or Seat 30-Rd',
        false,
        'miss'
      );
      return;
    }
    if (this._isSteelRunActive() || this.rangeMode === 'reload_drill') {
      this.magRoundsLeft = Math.max(0, this.magRoundsLeft - 1);
    } else if (this.magRoundsLeft > 0) {
      this.magRoundsLeft = this.magRoundsLeft > 1 ? this.magRoundsLeft - 1 : (stats.parts.mag.capacity || 30);
    }

    this._dismissAimHint(true);
    try {
      const vib = this._gp?.pad?.vibrationActuator;
      if (vib?.playEffect) vib.playEffect('dual-rumble', { duration: 150, strongMagnitude: 0.85, weakMagnitude: 0.5 });
    } catch (_) {}

    // 1. Trigger outdoor gunshot crack, buffer bottom-out thump, 3D carrier reciprocation & 3D brass along ejectionClock!
    this._playOutdoorGunshot(stats.recoilIndex);
    this.audio?.playSearHammerSnap?.();
    this.audio?.playBufferBottomThump?.(stats.cycle?.bufferImpactJ ?? 1.0);
    this._spawnCornerBrass(stats);
    this._shotCycleAnimT = 0.001;
    this._fpMuzzleFlashAlpha = 0.92;
    if (this._fpExternalRig) {
      window.SpeedTacPbrRifle?.triggerShotImpulse?.(this._fpExternalRig, stats);
      this._fpBoltCarrierZ = 0;
      this._fpRecoilKickZ = 0;
      this._fpRecoilPitch = 0;
      this._fpRecoilRoll = 0;
    } else {
      this._fpBoltCarrierZ = 0.088; // Fallback procedural 3D carrier reciprocation
      this._fpRecoilKickZ = Math.min(0.085, 0.042 * stats.recoilIndex);
      this._fpRecoilPitch = 0.038 * stats.recoilIndex;
      this._fpRecoilRoll = (Math.random() - 0.35) * 0.035 * stats.recoilIndex;
    }

    // 2. Step recoil, breath & sway to exact wall-clock instant of sear break
    const nowShotWallMs = performance.now();
    if (this._lastUpdateWallMs) {
      const preDt = Math.min(0.65, Math.max(0, (nowShotWallMs - this._lastUpdateWallMs) / 1000));
      if (preDt > 0.002) {
        this._lastUpdateWallMs = nowShotWallMs;
        this.rangeElapsed += Math.min(0.15, preDt);
        const canHoldPre = this.breathHolding && this.exhaustedTimer <= 0.01;
        this.breathPhase = breathPhaseStep(this.breathPhase, preDt * (this.exhaustedTimer > 0.01 ? 1.8 : 1.0), canHoldPre);
        this.barrelHeat = decayBarrelHeat(this.barrelHeat, preDt);
        const baseSettle = (this.zeroUI?.active || this._effectivePosition() === 'prone_supported')
          ? 14.0
          : (8.5 / Math.max(0.55, stats.recoilIndex));
        const ftMult = Math.max(1.0, this._followThroughPenaltyMult || 1.0);
        const recDecay = Math.exp(-preDt * (baseSettle / ftMult));
        this.recoilPitchRad *= recDecay;
        this.recoilYawRad *= recDecay;
        this.recoilBackZ *= Math.exp(-preDt * 14.0);
        this._lastSway = computeSwayAndBreathMoa(this.rangeElapsed, stats, {
          holding: canHoldPre,
          holdElapsed: this.holdElapsed,
          exhausted: this.exhaustedTimer,
          fatigueAccum: this.fatigueAccum,
          breathPhase: this.breathPhase,
          position: this._effectivePosition(),
          shooter: this.shooterProfile,
        });
      }
    }
    const curSway = this._lastSway || { swayXMoa: 0, swayYMoa: 0 };
    const totalAimYawRad = this.userYawRad + this.recoilYawRad + curSway.swayXMoa * MOA_TO_RAD;
    const totalAimPitchRad = this.userPitchRad + this.recoilPitchRad + curSway.swayYMoa * MOA_TO_RAD;

    const zeroing = Boolean(this.zeroUI?.active);
    const activeWindMph = (zeroing && this.zeroUI?.zeroDistanceMode === '25m') ? 0 : this.currentWindMph;
    const sightY = (this.world?.arCycle3D?.boreY ?? 2.40) + 0.96;

    // 3. Mode-aware Target Selection & Engine Shot Resolution
    let bestNode = this.targetNodes[this.selectedLaneIdx];
    let shot = null;
    let reactiveHandled = false;

    if (this.rangeMode === 'dueling_tree' && !zeroing) {
      reactiveHandled = true;
      if (!this.duelingTreeState.started) {
        this.duelingTreeState.started = true;
        this.duelingTreeState.startT = this.rangeElapsed;
      }
      const zDist = this._duelingTreeZDist || 26.0;
      const worldZ = this._duelingTreeWorldZ || 30.29;
      const centerLane = { id: 'duel35m', distanceYd: 35, plateRadiusIn: 3.4, zDistFromEye: zDist, label: '35 M DUEL' };
      shot = resolveShot({
        stats: effStats,
        lane: centerLane,
        aimOffsetXMoa: totalAimYawRad * RAD_TO_MOA,
        aimOffsetYMoa: totalAimPitchRad * RAD_TO_MOA,
        barrelHeat: this.barrelHeat,
        rng: this._rng,
        zeroShift: this.zeroUI.shiftFor(effStats),
        shooter: this.shooterProfile,
        press: pressResult,
        windMph: activeWindMph,
      });
      const impX = zDist * Math.tan(shot.impactXMoa * MOA_TO_RAD);
      const impY = sightY + zDist * Math.tan(shot.impactYMoa * MOA_TO_RAD);
      let hitPaddle = null;
      let bestDist = Infinity;
      for (const p of this.duelingTreePaddles) {
        const px = Math.cos(p.ang) * p.armLen;
        const py = sightY + p.yOffset;
        const d = Math.hypot(impX - px, impY - py);
        if (d <= p.worldRadius * 1.18 && d < bestDist) {
          bestDist = d;
          hitPaddle = { p, px, py };
        }
      }
      shot.hit = Boolean(hitPaddle);
      bestNode = { def: centerLane, worldPos: new THREE.Vector3(0, sightY, worldZ), worldRadius: 0.16, yawRad: 0 };

      if (hitPaddle) {
        const { p, px, py } = hitPaddle;
        p.side = p.side === -1 ? 1 : -1;
        p.angVel = p.side === 1 ? 12.5 : -12.5;
        this._spawnSteelSparks(px, py, worldZ, 12);
        this._ensureFxTextures();
        const sm = new THREE.Mesh(
          new THREE.PlaneGeometry(p.worldRadius * 0.65, p.worldRadius * 0.65),
          new THREE.MeshBasicMaterial({ map: this._leadSplatTex, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, fog: false })
        );
        sm.rotation.z = Math.random() * Math.PI * 2;
        p.marksGrp.add(sm);
      }

      this._spawnProjectileAndVaporTrace({
        effStats,
        distanceYd: 35,
        zDist,
        targetWorldPos: bestNode.worldPos,
        impactXMoa: shot.impactXMoa,
        impactYMoa: shot.impactYMoa,
        tofSec: shot.tofSec,
        onArrival: () => {
          if (!hitPaddle) {
            this._spawnBermDustPuff(impX, impY, worldZ + 3.2, 0.24);
          }
        },
      });
      this.audio?.scheduleDownrangeImpact?.({
        hit: Boolean(hitPaddle),
        steel: true,
        distanceM: 35,
        tofSec: shot.tofSec,
        pan: THREE.MathUtils.clamp(-impX * 0.18, -0.7, 0.7),
      });

      const rightCount = this.duelingTreePaddles.filter((p) => p.side === 1).length;
      if (hitPaddle) {
        if (rightCount >= 6 && !this.duelingTreeState.cleared) {
          this.duelingTreeState.cleared = true;
          this.duelingTreeState.elapsedSec = Number(Math.max(0.45, this.rangeElapsed - this.duelingTreeState.startT).toFixed(2));
          try {
            const prevB = Number(localStorage.getItem(DUEL_BEST_KEY) || '0');
            if (!prevB || this.duelingTreeState.elapsedSec < prevB) {
              localStorage.setItem(DUEL_BEST_KEY, String(this.duelingTreeState.elapsedSec));
              this.duelingTreeState.bestSec = this.duelingTreeState.elapsedSec;
            }
          } catch (_) {}
          this._showShotBanner(
            `<b>🏆 DUELING TREE CLEARED IN ${this.duelingTreeState.elapsedSec}s!</b> (Par ${this.duelingTreeState.parSec}s) · Tap 🔄 Reset to run again!`,
            true,
            'good'
          );
        } else {
          this._showShotBanner(`<b>CLANG! Paddle #${hitPaddle.p.index + 1} Flipped!</b> · ${Math.max(0, rightCount)}/6 on Right`, true, 'good');
        }
      } else {
        this._showShotBanner('<b>Missed Paddle</b> · Read caliche dust drift &amp; swing onto orange/white steel!', false, 'miss');
      }
    } else if (this.rangeMode === 'texas_star' && !zeroing) {
      reactiveHandled = true;
      if (!this.texasStarState.started) {
        this.texasStarState.started = true;
        this.texasStarState.startT = this.rangeElapsed;
      }
      const zDist = this._texasStarZDist || 30.0;
      const worldZ = this._texasStarWorldZ || 34.29;
      const starLane = { id: 'star40m', distanceYd: 40, plateRadiusIn: 4.1, zDistFromEye: zDist, label: '40 M STAR' };
      shot = resolveShot({
        stats: effStats,
        lane: starLane,
        aimOffsetXMoa: totalAimYawRad * RAD_TO_MOA,
        aimOffsetYMoa: totalAimPitchRad * RAD_TO_MOA,
        barrelHeat: this.barrelHeat,
        rng: this._rng,
        zeroShift: this.zeroUI.shiftFor(effStats),
        shooter: this.shooterProfile,
        press: pressResult,
        windMph: activeWindMph,
      });
      const impX = zDist * Math.tan(shot.impactXMoa * MOA_TO_RAD);
      const impY = sightY + zDist * Math.tan(shot.impactYMoa * MOA_TO_RAD);
      let hitStar = null;
      let bestDist = Infinity;
      for (const p of this.texasStarPlates) {
        if (!p.attached) continue;
        const th = this.texasStarState.hubAngle + p.baseAngle;
        const px = Math.cos(th) * p.armRadius;
        const py = sightY + Math.sin(th) * p.armRadius;
        const d = Math.hypot(impX - px, impY - py);
        if (d <= p.worldRadius * 1.22 && d < bestDist) {
          bestDist = d;
          hitStar = { p, px, py };
        }
      }
      shot.hit = Boolean(hitStar);
      bestNode = { def: starLane, worldPos: new THREE.Vector3(0, sightY, worldZ), worldRadius: 0.17, yawRad: 0 };

      if (hitStar) {
        // Knock plate off its spring latch immediately so unbalanced gravity starts spinning the star!
        hitStar.p.attached = false;
        hitStar.p.plateHolder.visible = false;
        const fallDisc = new THREE.Mesh(
          new THREE.CylinderGeometry(hitStar.p.worldRadius, hitStar.p.worldRadius, 0.03, 24),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.2, fog: false })
        );
        fallDisc.rotation.x = Math.PI * 0.5;
        fallDisc.position.set(hitStar.px, hitStar.py, worldZ - 0.02);
        this.fxGroup?.add(fallDisc);
        this._fallingStarPlates.push({
          mesh: fallDisc,
          vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.9, 1.4),
          spin: new THREE.Vector3(6.5, 3.2, 5.1),
          landed: false,
          age: 0,
        });
        this._spawnSteelSparks(hitStar.px, hitStar.py, worldZ, 16);
      }

      this._spawnProjectileAndVaporTrace({
        effStats,
        distanceYd: 40,
        zDist,
        targetWorldPos: bestNode.worldPos,
        impactXMoa: shot.impactXMoa,
        impactYMoa: shot.impactYMoa,
        tofSec: shot.tofSec,
        onArrival: () => {
          if (!hitStar) this._spawnBermDustPuff(impX, impY, worldZ + 3.4, 0.26);
        },
      });
      this.audio?.scheduleDownrangeImpact?.({
        hit: Boolean(hitStar),
        steel: true,
        distanceM: 40,
        tofSec: shot.tofSec,
        pan: THREE.MathUtils.clamp(-impX * 0.16, -0.7, 0.7),
      });

      const remPlates = this.texasStarPlates.filter((p) => p.attached).length;
      if (hitStar) {
        if (remPlates === 0 && !this.texasStarState.cleared) {
          this.texasStarState.cleared = true;
          this.texasStarState.elapsedSec = Number(Math.max(0.65, this.rangeElapsed - this.texasStarState.startT).toFixed(2));
          try {
            const prevB = Number(localStorage.getItem(STAR_BEST_KEY) || '0');
            if (!prevB || this.texasStarState.elapsedSec < prevB) {
              localStorage.setItem(STAR_BEST_KEY, String(this.texasStarState.elapsedSec));
              this.texasStarState.bestSec = this.texasStarState.elapsedSec;
            }
          } catch (_) {}
          this._showShotBanner(`<b>⭐ TEXAS STAR CLEARED IN ${this.texasStarState.elapsedSec}s!</b> · Tap 🔄 Reset to run again!`, true, 'good');
        } else {
          this._showShotBanner(`<b>STAR PLATE DETACHED!</b> · Gravity unbalanced · ${remPlates}/5 spinning plates left!`, true, 'good');
        }
      } else {
        this._showShotBanner('<b>Missed Star Plate</b> · Lead the spinning arm &amp; squeeze clean!', false, 'miss');
      }
    } else {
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

      shot = resolveShot({
        stats: effStats,
        lane: bestNode.def,
        aimOffsetXMoa: (totalAimYawRad - bestNode.yawRad) * RAD_TO_MOA,
        aimOffsetYMoa: totalAimPitchRad * RAD_TO_MOA,
        barrelHeat: this.barrelHeat,
        rng: this._rng,
        zeroShift: this.zeroUI.shiftFor(effStats),
        shooter: this.shooterProfile,
        press: pressResult,
        windMph: activeWindMph,
      });
    }

    const { hit, impactXMoa, impactYMoa, missInches } = shot;
    const why = explainShot(shot, pressResult);
    this._lastShotWhy = why;
    const bs = breathState(this.breathPhase);
    const breathHint = bs.inPause ? '' : (this.breathHolding ? ' · Lungs full' : ' · Wait for pause');

    // Record Garmin Bench Chronograph Shot Telemetry (MV, SD, ES, Energy ft-lb, Time-of-Flight ms)
    const loadDef = AMMO_LOADS[this.ammoId] || AMMO_LOADS.m193_55;
    const u1 = Math.max(1e-6, this._chronoRng());
    const u2 = this._chronoRng();
    const zNorm = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    const shotMv = Math.round(effStats.muzzleVelFps + THREE.MathUtils.clamp(zNorm, -2.4, 2.4) * loadDef.sdFps);
    const shotKe = Math.round((loadDef.grain * shotMv * shotMv) / 450437);
    const shotTofMs = Math.round((shot.tofSec || 0.1) * 1000);
    this.chronoShots.push({
      ammoId: loadDef.id,
      mvFps: shotMv,
      energyFtLb: shotKe,
      tofMs: shotTofMs,
      distanceYd: bestNode.def.distanceYd,
    });
    if (this.chronoShots.length > 40) this.chronoShots.shift();

    // Record persistent spent brass on concrete firing pad & trickle burlap sandbag grains on recoil!
    this.world?.rangeAtmosphere?.recordSpentBrass?.();
    if (this.postureId === 'sandbag_rest') {
      this.world?.rangeAtmosphere?.triggerSandbagTrickle?.(1.15, this.fpRifleGroup);
    } else {
      this.world?.rangeAtmosphere?.triggerSandbagTrickle?.(0.45, null);
    }
    this._triggerProneBrakeDust(build, effStats);

    // 4. Standard Lane / Zero Paper / Reload Drill Visuals & Speed-of-Sound Acoustic Scheduling
    if (!reactiveHandled) {
      const worldDx = bestNode.def.zDistFromEye * Math.tan(impactXMoa * MOA_TO_RAD);
      const worldDy = bestNode.def.zDistFromEye * Math.tan(impactYMoa * MOA_TO_RAD);
      const distMeters = Math.round(bestNode.def.distanceYd * 0.9144);
      const stereoPan = THREE.MathUtils.clamp(-(bestNode.worldPos.x + worldDx) * 0.06, -0.75, 0.75);

      this.audio?.scheduleDownrangeImpact?.({
        hit: Boolean(hit || zeroing),
        steel: !zeroing && Boolean(hit),
        distanceM: Math.max(25, bestNode.def.distanceYd),
        tofSec: shot.tofSec,
        pan: stereoPan,
      });

      this._spawnProjectileAndVaporTrace({
        effStats,
        distanceYd: bestNode.def.distanceYd,
        zDist: bestNode.currentZDist || bestNode.def.zDistFromEye,
        targetWorldPos: bestNode.worldPos,
        impactXMoa,
        impactYMoa,
        tofSec: shot.tofSec,
        onArrival: () => {
          if (!zeroing && hit) {
            this._spawnSteelSparks(bestNode.worldPos.x + worldDx, bestNode.worldPos.y + worldDy, bestNode.worldPos.z, 14);
            bestNode.swingVel = 0.95 + (300 / Math.max(25, bestNode.def.distanceYd)) * 0.18;
          } else if (!zeroing && !hit) {
            // Everywhere-dirt 3D raycast into desert floor, berm slopes, or props for supersonic caliche dirt geyser!
            const aimDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
            const dirtHit = this.world?.rangeAtmosphere?.raycastEverywhereDirt?.(this.camera.position, aimDir);
            if (dirtHit?.point) {
              this._everywhereDirtHits += 1;
              this.world.rangeAtmosphere.spawnCalicheDirtGeyser(dirtHit.point, this.currentWindMph, 1.0);
            } else {
              const bermZ = bestNode.worldPos.z + 3.4;
              const bermScale = Math.max(0.20, bestNode.worldRadius * 0.76);
              this._spawnBermDustPuff(
                bestNode.worldPos.x + worldDx * 1.04,
                bestNode.worldPos.y + worldDy,
                bermZ,
                bermScale
              );
            }
          }
        },
      });

      if (zeroing) {
        const splatR = Math.max(0.018, bestNode.worldRadius * 0.09);
        const hole = new THREE.Mesh(
          new THREE.CircleGeometry(splatR, 12),
          new THREE.MeshBasicMaterial({ color: 0x111827, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, fog: false })
        );
        hole.position.set(bestNode.worldPos.x + worldDx, bestNode.worldPos.y + worldDy, bestNode.worldPos.z - 0.032);
        this.splatterGroup.add(hole);
        const pTxt = pressResult ? `<b>${pressResult.line}</b>` : `<b>Round ${this.shots.length + 1}/${ZERO.rounds_per_group}</b>`;
        this._showShotBanner(
          `${pTxt}${breathHint}`,
          !pressResult || pressResult.quality >= 80,
          !pressResult || (pressResult.quality >= 80 && bs.inPause) ? 'good' : 'mid'
        );
      } else if (hit) {
        this._ensureFxTextures();
        const splatR = Math.max(0.032, bestNode.worldRadius * 0.22);
        const splatMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(splatR * 2.2, splatR * 2.2),
          new THREE.MeshBasicMaterial({
            map: this._leadSplatTex,
            transparent: true,
            opacity: 0.94,
            depthWrite: false,
            side: THREE.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -6,
            polygonOffsetUnits: -6,
            fog: false,
          })
        );
        splatMesh.rotation.z = Math.random() * Math.PI * 2;
        splatMesh.position.set(worldDx, worldDy, -0.036);
        (bestNode.plateMarksGroup || this.splatterGroup).add(splatMesh);
        this._spawnBermDustPuff(bestNode.worldPos.x + worldDx, Math.max(0.15, bestNode.worldPos.y - bestNode.worldRadius * 1.4), bestNode.worldPos.z + 0.3, Math.max(0.10, bestNode.worldRadius * 0.32));
        bestNode.swingVel = Math.max(bestNode.swingVel || 0, 0.45);

        const pingMs = Math.round((shot.tofSec + distMeters / 343.0) * 1000);
        if (pressResult) {
          this._showShotBanner(
            `<b>${why.line}</b> · ${bestNode.def.distanceYd}m (${missInches.toFixed(1)}" off · Ping ${pingMs}ms)`,
            true,
            pressResult.quality >= 80 ? 'good' : 'mid'
          );
        } else {
          this._showShotBanner(`<b>HIT ${bestNode.def.distanceYd}m</b> · ${shotMv} fps · Acoustic return ${pingMs}ms`, true, 'good');
        }
      } else {
        this._showShotBanner(`<b>${why.line}</b> · Read caliche dust wind (${this.currentWindMph.toFixed(1)} mph)`, false, 'miss');
      }
    }

    // 5. Timing & Mode 5 Closed-Bolt Reload Drill Progression
    const nowT = this.rangeElapsed;
    const sincePrev = this.shots.length === 0
      ? nowT - this.stringStartTime
      : nowT - (this.lastShotTime ?? nowT);
    const splitSec = recordSplit({ stats, shotIndex: this.shots.length, secondsSincePrev: sincePrev });
    this.lastShotTime = nowT;

    this.shots.push({ ...shot, splitSec });
    const shotDistYd = Number(bestNode?.def?.distanceYd ?? shot.distanceYd ?? shot.distYd ?? 100);
    this._corkboardTotalShots += 1;
    if (shot.hit) {
      this._corkboardTotalHits += 1;
      if (Number.isFinite(shotDistYd) && shotDistYd > this._corkboardBestDistYd) {
        this._corkboardBestDistYd = shotDistYd;
      }
    }
    this._corkboardShots.push({
      hit: Boolean(shot.hit),
      distYd: shotDistYd,
      dxMoa: shot.impactXMoa ?? shot.dxMoa ?? 0,
      dyMoa: shot.impactYMoa ?? shot.dyMoa ?? 0,
      laneId: bestNode?.def?.id || shot.laneId || null,
    });
    if (this._corkboardShots.length > 24) this._corkboardShots.shift();
    this._publishCorkboardTelemetry();
    if (zeroing) {
      this.zeroUI?.stampLivePaper?.(this.shots);
    }

    if (this.rangeMode === 'reload_drill' && !zeroing) {
      const rd = this.reloadDrillState;
      if (!rd.started) {
        rd.started = true;
        rd.startT = nowT;
      }
      if (rd.stage === 'ready_shot1') {
        rd.shot1Split = 0.0;
        rd.stage = 'need_drop';
        this.magRoundsLeft = 0; // 1 chambered round fired; bolt cycled & locked CLOSED on empty mag!
        this._showShotBanner(
          `<b>Shot 1 ${hit ? 'HIT' : 'FIRED'} · BOLT CLOSED!</b> · Tap <b>1 · Drop Mag</b> -> <b>2 · Seat 30-Rd</b>!`,
          true,
          'mid'
        );
      } else if (rd.stage === 'hit_3_plates' && hit) {
        rd.platesHitAfterReload += 1;
        if (rd.platesHitAfterReload >= 3) {
          rd.stage = 'complete';
          rd.totalSec = Number(Math.max(1.10, nowT - rd.startT + this.reloadPenaltyAccumSec).toFixed(2));
          const cKey = build.carrier || 'carrier_standard';
          if (!rd.bestByCarrier[cKey] || rd.totalSec < rd.bestByCarrier[cKey]) {
            rd.bestByCarrier[cKey] = rd.totalSec;
          }
          const patTag = cKey === 'carrier_speedtac' ? 'Speed-Tac Dual-Relief (U.S. Pat. 11,204,208 B1)' : stats.parts.carrier.shortName;
          this._showShotBanner(
            `<b>🏁 DRILL COMPLETE: ${rd.totalSec}s!</b> (${patTag} · Reload ${rd.reloadSplit ?? '--'}s) · Swap carrier to compare!`,
            true,
            'good'
          );
        } else {
          this._showShotBanner(
            `<b>PLATE ${rd.platesHitAfterReload}/3 HIT!</b> · ${3 - rd.platesHitAfterReload} more to stop clock!`,
            true,
            'good'
          );
        }
      }
    }

    if (this._isSteelRunActive() && hit) {
      const sr = scoreSteelRun({
        shots: this.shots,
        zoomPenaltySec: this.zoomPenaltyAccumSec,
        reloadPenaltySec: this.reloadPenaltyAccumSec,
      });
      const lastEv = sr.events[sr.events.length - 1];
      if (lastEv) {
        const trTxt = lastEv.isTransition ? ' · TRANSITION!' : '';
        const stTxt = lastEv.streak >= 2 ? ` · 🔥${lastEv.streak}x` : '';
        this._showShotBanner(`<b>+${lastEv.pts} PTS</b> @ ${bestNode.def.distanceYd}m${stTxt}${trTxt}`, true, 'good');
      }
    }

    this._lastShotReplay = {
      stats: effStats,
      distanceYd: Math.round(bestNode.def.distanceYd),
      node: bestNode,
      zeroShift: this.zeroUI.shiftFor(effStats),
      shot,
    };

    // 6. Update Barrel Heat H_{n+1}, Barrel Temp (°F) & Visual Recoil Kick
    this.barrelHeat = addShotHeat(this.barrelHeat);
    this.barrelTempF = Math.min(680, this.barrelTempF + 14.5 * (stats.heatProfile || 1.0));
    const kick = stats.recoilIndex;
    this.recoilPitchRad += (5.2 + Math.random() * 1.6) * kick * MOA_TO_RAD;
    this.recoilYawRad += ((Math.random() - 0.62) * 3.4) * kick * MOA_TO_RAD;
    this.recoilBackZ = Math.min(0.14, this.recoilBackZ + 0.065 * kick);

    this._syncHudLabels();

    if (this.rideBulletAuto && !zeroing) {
      setTimeout(() => {
        if (this.active && this.rideBulletAuto && !this._cardOpen()) {
          this.startBulletReplay();
        }
      }, 110);
    }

    if ((zeroing || this.rangeMode === 'group_5') && this.shots.length >= this.targetShotsPerString) {
      setTimeout(() => {
        if (this.active && (this.zeroUI.active || this.rangeMode === 'group_5') && this.shots.length >= this.targetShotsPerString && !this._cardOpen()) {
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

    const vig = this.hudEl.querySelector('#lr-vignette');
    if (vig) {
      vig.classList.add('wide-view');
      vig.style.opacity = '1';
    }

    const activeHangoutMode = this.zeroUI?.active ? 'precision_zero' : this.rangeMode;
    this.hudEl.querySelectorAll('[data-lr-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.lrMode === activeHangoutMode);
    });
    const resetBtn = this.hudEl.querySelector('#lr-btn-reset-target');
    if (resetBtn) {
      const isReactive = activeHangoutMode === 'dueling_tree' || activeHangoutMode === 'texas_star' || activeHangoutMode === 'reload_drill';
      resetBtn.style.display = isReactive ? 'inline-flex' : 'none';
    }
    this.hudEl.querySelector('#lr-btn-turrets-toggle')?.classList.toggle('active', Boolean(this.zeroUI?.active || this.zeroUI?.turretPodVisible));

    const curMode = this.zeroUI?.active ? 'zero' : this.rangeMode;
    this.hudEl.querySelectorAll('[data-lr-setmode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.lrSetmode === curMode);
    });
    const selPos = this.hudEl.querySelector('#lr-sel-pos');
    if (selPos) {
      selPos.value = this._effectivePosition();
      selPos.disabled = Boolean(this.zeroUI?.active);
    }

    // Sync Garmin Digital Bench Chronograph & Ammo Pills
    const chrono = this._computeChronoSummary(stats);
    const mvEl = this.hudEl.querySelector('#lr-chrono-mv');
    const sdEl = this.hudEl.querySelector('#lr-chrono-sd');
    const esEl = this.hudEl.querySelector('#lr-chrono-es');
    const keEl = this.hudEl.querySelector('#lr-chrono-ke');
    const tofEl = this.hudEl.querySelector('#lr-chrono-tof');
    const windEl = this.hudEl.querySelector('#lr-chrono-wind');
    const tempEl = this.hudEl.querySelector('#lr-chrono-temp');
    if (mvEl) mvEl.textContent = String(chrono.lastMvFps);
    if (sdEl) sdEl.textContent = chrono.sdFps.toFixed(1);
    if (esEl) esEl.textContent = String(chrono.esFps);
    if (keEl) keEl.textContent = `${chrono.energyFtLb} ft·lb`;
    if (tofEl) tofEl.textContent = `${chrono.lastTofMs} ms`;
    if (windEl) {
      const wDir = Math.abs(this.currentWindMph) < 0.2 ? 'CALM' : (this.currentWindMph > 0 ? '<- L' : 'R ->');
      windEl.textContent = `💨 ${Math.abs(this.currentWindMph).toFixed(1)} MPH ${wDir}`;
    }
    if (tempEl) {
      const tf = Math.round(this.barrelTempF);
      tempEl.textContent = `🌡️ ${tf}°F${tf >= 270 ? ' MIRAGE' : ''}`;
      tempEl.style.color = tf >= 270 ? '#fb923c' : '#86efac';
    }
    this.hudEl.querySelectorAll('[data-lr-ammo]').forEach((b) => {
      b.classList.toggle('active', b.dataset.lrAmmo === this.ammoId);
    });
    this._updateGarminChronoScreen3D(stats);

    const magEl = this.hudEl.querySelector('#lr-lbl-mag');
    if (magEl) {
      const cap = stats.parts.mag.capacity || 30;
      magEl.textContent = `${this.magRoundsLeft}/${cap}`;
      magEl.style.color = this.magRoundsLeft <= 5 ? '#f87171' : '#e2e8f0';
    }
    const quickReload = this.hudEl.querySelector('#lr-btn-quick-reload');
    if (quickReload) {
      const showReload = (this._isSteelRunActive() || this.rangeMode === 'reload_drill') && this.magRoundsLeft <= 8;
      quickReload.style.display = showReload ? 'inline-flex' : 'none';
      if (showReload) quickReload.textContent = `🔋 Reload (${this.magRoundsLeft})`;
    }

    const tallyEl = this.hudEl.querySelector('#lr-live-tally');
    if (tallyEl) {
      if (this._isSteelRunActive()) {
        const sr = scoreSteelRun({
          shots: this.shots,
          zoomPenaltySec: this.zoomPenaltyAccumSec,
          reloadPenaltySec: this.reloadPenaltyAccumSec,
        });
        const rem = Math.ceil(this._steelRunRemainingSec());
        tallyEl.textContent = `${rem}s · ${sr.score.toLocaleString()}`;
        tallyEl.style.color = rem <= 10 ? '#f87171' : '#fef08a';
      } else if (this.zeroUI?.active) {
        const z = this.zeroUI.zeroFor(stats);
        const n = Math.min(ZERO.rounds_per_group, grp.shots);
        const totalZeroRds = this.zeroUI.modal?.classList.contains('hidden') ? (z.roundsFired + grp.shots) : z.roundsFired;
        tallyEl.textContent = `${'●'.repeat(n)}${'○'.repeat(ZERO.rounds_per_group - n)} ${totalZeroRds}/${ZERO.round_budget}`;
        tallyEl.style.color = '#f8fafc';
      } else if (this.rangeMode === 'dueling_tree') {
        const rightCnt = this.duelingTreePaddles.filter((p) => p.side === 1).length;
        const dtSec = this.duelingTreeState.cleared
          ? this.duelingTreeState.elapsedSec
          : (this.duelingTreeState.started ? Math.max(0, this.rangeElapsed - this.duelingTreeState.startT) : 0);
        tallyEl.textContent = `DUEL ${rightCnt}/6 · ${dtSec.toFixed(1)}s`;
        tallyEl.style.color = this.duelingTreeState.cleared ? '#4ade80' : '#fef08a';
      } else if (this.rangeMode === 'texas_star') {
        const remCnt = this.texasStarPlates.filter((p) => p.attached).length;
        const tsSec = this.texasStarState.cleared
          ? this.texasStarState.elapsedSec
          : (this.texasStarState.started ? Math.max(0, this.rangeElapsed - this.texasStarState.startT) : 0);
        tallyEl.textContent = `STAR ${5 - remCnt}/5 · ${tsSec.toFixed(1)}s`;
        tallyEl.style.color = this.texasStarState.cleared ? '#4ade80' : '#fef08a';
      } else if (this.rangeMode === 'reload_drill') {
        const rd = this.reloadDrillState;
        const rdSec = rd.totalSec != null
          ? rd.totalSec
          : (rd.started ? Math.max(0, this.rangeElapsed - rd.startT + this.reloadPenaltyAccumSec) : 0);
        tallyEl.textContent = `DRILL ${rd.platesHitAfterReload}/3 · ${rdSec.toFixed(2)}s`;
        tallyEl.style.color = rd.stage === 'complete' ? '#4ade80' : '#fef08a';
      } else if (this.rangeMode === 'group_5') {
        tallyEl.textContent = `${grp.hits}/${grp.shots} (${grp.shots}/${this.targetShotsPerString})`;
        tallyEl.style.color = '#f8fafc';
      } else {
        tallyEl.textContent = `FREE · ${grp.hits}/${grp.shots} HIT`;
        tallyEl.style.color = '#fef08a';
      }
    }

    const splitEl = this.hudEl.querySelector('#lr-lbl-split');
    if (splitEl) {
      splitEl.textContent = grp.shots > 1 ? `${this.shots[grp.shots - 1].splitSec.toFixed(2)}s` : '--';
    }

    const zeroEl = this.hudEl.querySelector('#lr-lbl-zero');
    if (zeroEl) {
      zeroEl.textContent = this.zeroUI.statusText(stats);
      zeroEl.style.color = this.zeroUI.zeroFor(stats).confirmed ? '' : '#fca5a5';
    }

    const grpEl = this.hudEl.querySelector('#lr-lbl-group');
    if (grpEl) {
      grpEl.textContent = grp.shots >= 2 ? `${grp.groupMoa.toFixed(2)} MOA` : (grp.shots === 1 ? `${grp.hits}/1 HIT` : '-- MOA');
    }

    this._syncTriggerModeVisuals(stats);
    this._syncFirstPersonRifleBuild(build, stats);
    this.zeroUI?.syncLiveTurretPod?.();
  }

  getTelemetry() {
    const { build, stats } = this.getBuildAndStats();
    let fpMeshes = 0;
    this.fpRifleGroup?.traverse((n) => { if (n.isMesh && n.visible) fpMeshes += 1; });
    return {
      active: Boolean(this.active),
      rangeMode: this.zeroUI?.active ? 'precision_zero' : this.rangeMode,
      peripheralSeeThrough: true,
      fpRifleActive: Boolean(this.fpRifleGroup && fpMeshes > 0),
      fpRifleSource: this._fpExternalRig ? 'SpeedTacPbrRifle' : 'BuiltinMetallicPBR',
      fpRifleMeshes: fpMeshes,
      barrelTempF: Number(this.barrelTempF.toFixed(1)),
      barrelHeat: Number(this.barrelHeat.toFixed(3)),
      mirageActive: this.barrelTempF >= 270 || this.barrelHeat >= 0.72,
      chrono: this._computeChronoSummary(stats),
      windMph: Number(this.currentWindMph.toFixed(2)),
      windFlagsCount: this._rangeWindFlags.length,
      inFlightProjectiles: this._inFlightProjectiles.length,
      totalProjectilesSpawned: this._totalProjectilesSpawned,
      activeVaporTraces: this._vaporTraces.length,
      totalVaporTracesSpawned: this._totalVaporTracesSpawned,
      activeBrassCases: this._brassCases.length,
      totalBrassSpawned: this._totalBrassSpawned,
      activeDustPlumes: this._dustPuffs.length,
      scheduledAcousticImpacts: this.audio?.scheduledImpacts?.slice(-8) || [],
      reverbEnvironment: this.audio?.getReverbEnvironment?.() || 'sonoran_canyon',
      duelingTree: {
        paddlesRight: this.duelingTreePaddles.filter((p) => p.side === 1).length,
        paddlesLeft: this.duelingTreePaddles.filter((p) => p.side === -1).length,
        cleared: this.duelingTreeState.cleared,
        elapsedSec: this.duelingTreeState.elapsedSec,
      },
      texasStar: {
        platesRemaining: this.texasStarPlates.filter((p) => p.attached).length,
        hubAngleRad: Number(this.texasStarState.hubAngle.toFixed(3)),
        hubOmegaRadSec: Number(this.texasStarState.hubOmega.toFixed(3)),
        cleared: this.texasStarState.cleared,
        elapsedSec: this.texasStarState.elapsedSec,
      },
      reloadDrill: { ...this.reloadDrillState },
      zero: this.zeroUI?.getTelemetry?.(stats) || null,
      carrier: build.carrier,
      optic: build.optic,
      muzzleDevice: this.v4MuzzleDeviceId,
      suppressor: this.v4SuppressorId,
      opticSpec: this.getLiveOpticSpec(build),
      muzzleBlast: this.getLiveMuzzleBlast(build, this.postureId),
      assemblyPhysics: (() => {
        const g = this.getLiveAssemblyGraph(build);
        const solar = this.world?.rangeAtmosphere?.getSolarTelemetry?.();
        const p = evaluateAssemblyPhysics(g, {
          posture: this.postureId,
          sunElevationDeg: solar ? solar.sunElevationDeg : 58,
          ambientLux: solar ? (solar.phaseId === 'dusk' ? 1200 : Math.round(solar.sunlightFactor * 100000)) : 88000,
          lpvoZoom: build.lpvoZoom,
        });
        return {
          totalMassLb: p.totalMassLb,
          rotationalInertiaKgM2: p.rotationalInertiaKgM2,
          dwellMarginMs: p.dwell.dwellMarginMs,
          muzzleVelFps: p.muzzleVelFps,
          suppressed: Boolean(this.v4SuppressorId),
        };
      })(),
      lastShotAudio: this.audio?.lastShotTelemetry || null,
      postureId: this.postureId,
      postureHeightM: getPostureBiomechanics(this.postureId).eyeHeightM,
      adsActive: Boolean(this.adsActive),
      proneDustBlastCount: this._proneDustBlastCount,
      everywhereDirtHits: this._everywhereDirtHits,
      solar: this.world?.rangeAtmosphere?.getSolarTelemetry?.() || null,
    };
  }

  // ===========================================================================
  // SIGHT PICTURE: 2D reticle overlay drawn at true angular size (engine reticleSpec).
  // Models the four issued archetypes: Iron Sights, 1x Red Dot (M68 style),
  // 4x32 Chevron Optic (M150 style), and 1-6x24 Variable Optic (DVO style),
  // plus out-of-focus first-person handguard/FSB on 1x views & dynamic scope shadow.
  // ===========================================================================
  _drawFirstPerson1xLayer(g, w, h, cx, cy, kind, ppm) {
    g.save();
    // Subtle optical out-of-focus depth-of-field on the near handguard & lower-1/3 FSB (never a blocky shadow!)
    try { g.filter = 'blur(2.2px)'; } catch (_) {}

    // 1. Lower-1/3 Co-Witness Forged A2 Front Sight Base (only visible in lower window of 1x Red Dot)
    if (kind === 'dot') {
      const fsbTopY = cy + Math.min(h * 0.20, ppm * 72);
      const fsbBotY = h * 0.88;
      const earW = Math.max(20, ppm * 22);
      const fsbGrad = g.createLinearGradient(cx - earW, fsbTopY, cx + earW, fsbTopY);
      fsbGrad.addColorStop(0.0, 'rgba(38, 44, 52, 0.74)'); // sunlit left forging bevel
      fsbGrad.addColorStop(0.35, 'rgba(18, 22, 29, 0.80)');
      fsbGrad.addColorStop(1.0, 'rgba(10, 13, 18, 0.84)');
      g.fillStyle = fsbGrad;
      g.beginPath();
      g.moveTo(cx - earW * 1.25, fsbBotY);
      g.quadraticCurveTo(cx - earW * 1.15, fsbTopY + 18, cx - earW * 0.82, fsbTopY);
      g.lineTo(cx - earW * 0.62, fsbTopY);
      g.lineTo(cx - earW * 0.44, fsbTopY + 24);
      g.lineTo(cx - 3.5, fsbTopY + 24);
      g.lineTo(cx - 3.5, fsbTopY + 5);
      g.lineTo(cx + 3.5, fsbTopY + 5);
      g.lineTo(cx + 3.5, fsbTopY + 24);
      g.lineTo(cx + earW * 0.44, fsbTopY + 24);
      g.lineTo(cx + earW * 0.62, fsbTopY);
      g.lineTo(cx + earW * 0.82, fsbTopY);
      g.quadraticCurveTo(cx + earW * 1.15, fsbTopY + 18, cx + earW * 1.25, fsbBotY);
      g.closePath();
      g.fill();
    }

    // 2. Anodized 7075-T6 M-LOK Handguard Top & MIL-STD-1913 Picatinny Rail Receding Forward
    // Only visible below the ocular tube on Irons & 1x Red Dot (on LPVO 1x, the scope body sits above the rail!)
    if (kind === 'irons' || kind === 'dot') {
      const railTopY = h * 0.835;
      const topHalfW = Math.max(26, w * 0.038);
      const botHalfW = Math.max(88, w * 0.145);

      // Outer octagonal M-LOK handguard upper bevels catching warm desert sun on left cheek
      const hgGrad = g.createLinearGradient(cx - botHalfW * 1.45, railTopY, cx + botHalfW * 1.45, h);
      hgGrad.addColorStop(0.0, 'rgba(54, 58, 64, 0.88)');
      hgGrad.addColorStop(0.32, 'rgba(26, 31, 38, 0.95)');
      hgGrad.addColorStop(0.75, 'rgba(14, 18, 24, 0.97)');
      hgGrad.addColorStop(1.0, 'rgba(8, 11, 16, 0.98)');
      g.fillStyle = hgGrad;
      g.beginPath();
      g.moveTo(cx - botHalfW * 1.48, h);
      g.lineTo(cx - topHalfW * 1.42, railTopY + 8);
      g.lineTo(cx + topHalfW * 1.42, railTopY + 8);
      g.lineTo(cx + botHalfW * 1.48, h);
      g.closePath();
      g.fill();

      // Raised center Picatinny 1913 rail spine + sunlit chamfer edges + recessed cross-slots
      const spineGrad = g.createLinearGradient(cx - botHalfW, railTopY, cx + botHalfW, railTopY);
      spineGrad.addColorStop(0.0, '#3a424e');
      spineGrad.addColorStop(0.18, '#1e242e');
      spineGrad.addColorStop(0.85, '#131720');
      spineGrad.addColorStop(1.0, '#0b0e14');
      g.fillStyle = spineGrad;
      g.beginPath();
      g.moveTo(cx - botHalfW, h);
      g.lineTo(cx - topHalfW, railTopY);
      g.lineTo(cx + topHalfW, railTopY);
      g.lineTo(cx + botHalfW, h);
      g.closePath();
      g.fill();

      for (let i = 1; i <= 7; i++) {
        const u0 = (i - 0.35) / 7.5;
        const u1 = i / 7.5;
        const y0 = railTopY + (h - railTopY) * (u0 * u0);
        const y1 = railTopY + (h - railTopY) * (u1 * u1);
        const w0 = topHalfW + (botHalfW - topHalfW) * (u0 * u0);
        const w1 = topHalfW + (botHalfW - topHalfW) * (u1 * u1);
        // Dark machined recoil-lug slot
        g.fillStyle = 'rgba(5, 7, 11, 0.88)';
        g.beginPath();
        g.moveTo(cx - w0 * 0.94, y0);
        g.lineTo(cx + w0 * 0.94, y0);
        g.lineTo(cx + w1 * 0.94, y1);
        g.lineTo(cx - w1 * 0.94, y1);
        g.closePath();
        g.fill();
        // Crisp sunlit rear lug edge highlight
        g.strokeStyle = 'rgba(148, 163, 184, 0.34)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(cx - w1 * 0.92, y1 + 0.8);
        g.lineTo(cx + w1 * 0.92, y1 + 0.8);
        g.stroke();
      }
    }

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
    const mirageOn = this.barrelTempF >= 270 || this.barrelHeat >= 0.72;
    const heatQ = mirageOn ? Math.round((this.rangeElapsed * 12) % 64) : 0;
    const fineDotQ = (this.zeroUI?.active || this.fineRedDot) ? 1 : 0;
    const effStats = this._getEffectiveStats(stats);
    const liveBuild = this.getBuildAndStats().build;
    const opticSpecV4 = this.getLiveOpticSpec(liveBuild);
    const solarTel = this.world?.rangeAtmosphere?.getSolarTelemetry?.() || null;
    const bloomQ = Math.round((opticSpecV4.effectiveBloom || 0) * 100);
    const key = `${stats.parts.optic.id}|${fovDeg.toFixed(3)}|${w}x${h}|${effStats.muzzleVelFps}|${schemeShiftY.toFixed(2)}|${sxQ},${syQ},${stQ},${heatQ},${fineDotQ}|${solarTel?.phaseId || 'noon'}|${bloomQ}`;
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
    const specEff = reticleSpec(effStats, schemeShiftY);
    const magnified = specEff.kind === 'chevron' || specEff.kind === 'ffp_cross';

    // Skip duplicate 2D ghost front-sight silhouette whenever the real Layer-2 3D M4A1 rig is visible!
    if (!magnified && specEff.kind === 'dot' && !this._fpExternalRig?.visible) {
      this._drawFirstPerson1xLayer(g, w, h, cx, cy, 'dot', ppm);
    }

    // Rising Barrel Heat Mirage Shimmer in 4x/6x glass after 15+ rapid rounds (barrelTempF >= 270°F)
    if (mirageOn) {
      const mirAlpha = Math.min(0.22, Math.max(0.04, (this.barrelTempF - 255) * 0.0009 + (this.barrelHeat - 0.65) * 0.09));
      g.save();
      const rMir = this._getScopeLensRadiusPx(w, h);
      if (magnified) {
        g.beginPath(); g.arc(cx, cy, rMir, 0, Math.PI * 2); g.clip();
      }
      for (let m = 0; m < 6; m++) {
        const wy = cy + rMir * 0.65 - ((this.rangeElapsed * 44 + m * 42) % (rMir * 1.4));
        const wx = cx + Math.sin(this.rangeElapsed * 6.2 + m * 1.4) * (rMir * 0.28);
        const mg = g.createRadialGradient(wx, wy, 4, wx, wy, 86);
        mg.addColorStop(0, `rgba(255, 244, 214, ${mirAlpha.toFixed(3)})`);
        mg.addColorStop(0.5, `rgba(254, 215, 170, ${(mirAlpha * 0.45).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(255, 244, 214, 0)');
        g.fillStyle = mg;
        g.fillRect(wx - 90, wy - 32, 180, 64);
      }
      g.restore();
    }

    // Photorealistic 3D-shaded Type-III Anodized Ocular Housing floating over BOTH-EYES-OPEN Peripheral View!
    if (magnified) {
      const r = this._getScopeLensRadiusPx(w, h);
      const bezelW = specEff.kind === 'chevron' ? Math.max(20, r * 0.085) : Math.max(14, r * 0.052);
      const outerR = r + bezelW;

      // Soft natural ocular housing contact drop-shadow ONLY (ZERO opaque black walls hiding peripheral desert & 3D rifle!)
      const dropR = outerR + 34;
      const surGrad = g.createRadialGradient(cx, cy, outerR - 1, cx, cy, dropR);
      surGrad.addColorStop(0.0, 'rgba(3, 6, 12, 0.58)');
      surGrad.addColorStop(0.45, 'rgba(3, 6, 12, 0.18)');
      surGrad.addColorStop(1.0, 'rgba(3, 6, 12, 0.0)');
      g.fillStyle = surGrad;
      g.beginPath();
      g.arc(cx, cy, dropR, 0, Math.PI * 2, false);
      g.arc(cx, cy, outerR - 1, 0, Math.PI * 2, true);
      g.fill('evenodd');

      // Optic-specific exterior hardware silhouettes on the ocular housing
      if (spec.kind === 'chevron') {
        // Forged TA31 4x32 ACOG top passive fiber-optic collector boss + tethered windage turret cap
        const fibBloom = THREE.MathUtils.clamp(opticSpecV4.effectiveBloom || 0.25, 0.08, 1.0);
        const fibW = r * 0.26, fibH = bezelW * 1.05;
        g.fillStyle = '#141922';
        g.beginPath();
        g.roundRect?.(cx - fibW * 0.5, cy - outerR - fibH * 0.72, fibW, fibH, 6);
        if (!g.roundRect) g.rect(cx - fibW * 0.5, cy - outerR - fibH * 0.72, fibW, fibH);
        g.fill();
        // Sunlight-reactive translucent red fiber-optic collector rib atop the TA31 ACOG!
        g.save();
        g.shadowColor = `rgba(255, 42, 24, ${(0.25 + fibBloom * 0.75).toFixed(2)})`;
        g.shadowBlur = 4 + fibBloom * 16;
        const pipeG = g.createLinearGradient(cx - fibW * 0.36, 0, cx + fibW * 0.36, 0);
        pipeG.addColorStop(0, fibBloom > 0.5 ? '#b91c1c' : '#6b1414');
        pipeG.addColorStop(0.5, fibBloom > 0.5 ? '#ff5533' : '#dc2626');
        pipeG.addColorStop(1, fibBloom > 0.5 ? '#b91c1c' : '#6b1414');
        g.fillStyle = pipeG;
        g.fillRect(cx - fibW * 0.36, cy - outerR - fibH * 0.52, fibW * 0.72, Math.max(5, fibH * 0.32));
        g.restore();
        // 3 o'clock windage cap boss
        g.fillStyle = '#181e29';
        g.fillRect(cx + outerR - 4, cy - r * 0.14, bezelW * 0.75, r * 0.28);
      } else {
        // 1-6x24 DVO / Razor Rotating Machined Throw-Lever Tab synced to stats.activeMag!
        const magFrac = THREE.MathUtils.clamp((stats.activeMag - 1.0) / 5.0, 0, 1);
        const leverAng = THREE.MathUtils.lerp(-Math.PI * 0.78, -Math.PI * 0.22, magFrac);
        g.save();
        g.translate(cx, cy);
        g.rotate(leverAng);
        const lvGrad = g.createLinearGradient(outerR - 4, -12, outerR + bezelW * 1.45, 12);
        lvGrad.addColorStop(0, '#1e2530');
        lvGrad.addColorStop(0.5, '#333d4d');
        lvGrad.addColorStop(1, '#11161f');
        g.fillStyle = lvGrad;
        g.beginPath();
        g.moveTo(outerR - 4, -11);
        g.lineTo(outerR + bezelW * 1.45, -7);
        g.lineTo(outerR + bezelW * 1.45, 7);
        g.lineTo(outerR - 4, 11);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(148,163,184,0.35)';
        g.lineWidth = 1.2;
        g.stroke();
        g.restore();
      }

      // 3D-shaded Type-III Hardcoat Anodized Ocular Ring (warm desert sun highlight upper-left, deep shadow lower-right)
      const ringGrad = g.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
      if (spec.kind === 'ffp_cross') {
        // Burnt-bronze / dark DDC tactical anodized sheen on 1-6x DVO ocular ring
        ringGrad.addColorStop(0.0, '#4a4035');
        ringGrad.addColorStop(0.28, '#26221e');
        ringGrad.addColorStop(0.72, '#141312');
        ringGrad.addColorStop(1.0, '#09090b');
      } else {
        // Forged matte dark grey-black anodized ACOG housing
        ringGrad.addColorStop(0.0, '#3a424e');
        ringGrad.addColorStop(0.30, '#1c222b');
        ringGrad.addColorStop(0.75, '#0f1319');
        ringGrad.addColorStop(1.0, '#07090d');
      }
      g.fillStyle = ringGrad;
      g.beginPath();
      g.arc(cx, cy, outerR, 0, Math.PI * 2, false);
      g.arc(cx, cy, r, 0, Math.PI * 2, true);
      g.fill('evenodd');

      // Knurled diopter focus ring ticks around ocular perimeter + inner threaded lens retaining ring
      g.save();
      g.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      g.lineWidth = 1.4;
      for (let a = 0; a < 72; a++) {
        const th = (a / 72) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(th) * (outerR - 4), cy + Math.sin(th) * (outerR - 4));
        g.lineTo(cx + Math.cos(th) * (outerR - 1), cy + Math.sin(th) * (outerR - 1));
        g.stroke();
      }
      g.strokeStyle = 'rgba(148, 163, 184, 0.26)';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(cx, cy, r + 1.5, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      g.lineWidth = 2.5;
      g.beginPath(); g.arc(cx, cy, r + 3.5, 0, Math.PI * 2); g.stroke();
      g.restore();

      // Multi-coated Schott optical glass reflection crescent + dynamic eye-relief scope shadow
      // TA31 4x32 ACOG has a famously tight 1.5" eye relief (8.0 mm eye-box), producing a crisp edge vignette!
      const eyeBoxTightness = spec.kind === 'chevron'
        ? Math.max(1.85, 16.0 / Math.max(6.0, opticSpecV4.eyeBoxMm || 8.0))
        : (0.22 + 0.95 * Math.max(0, (stats.activeMag - 1.0) / 5.0));
      const offX = (this._eyeShadowX || 0) * r * 0.42 * eyeBoxTightness;
      const offY = (this._eyeShadowY || 0) * r * 0.42 * eyeBoxTightness;
      const offMag = Math.hypot(offX, offY);
      const baseVignette = spec.kind === 'chevron' ? 0.14 : 0.0;
      const tight = Math.min(0.38, baseVignette + (this._eyeShadowTight || 0) * 0.24 * eyeBoxTightness + (offMag / Math.max(1, r)) * 0.48);
      const clearR = r * (0.91 - tight);

      g.save();
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();

      // Faint emerald/magenta multi-coating crescent near upper-left lens edge
      g.strokeStyle = spec.kind === 'chevron' ? 'rgba(52, 211, 153, 0.08)' : 'rgba(167, 139, 250, 0.08)';
      g.lineWidth = r * 0.06;
      g.beginPath();
      g.arc(cx, cy, r * 0.94, -Math.PI * 0.86, -Math.PI * 0.42);
      g.stroke();

      const shadowGrad = g.createRadialGradient(
        cx - offX, cy - offY, Math.max(12, clearR * 0.74),
        cx - offX * 0.35, cy - offY * 0.35, r * 1.02
      );
      shadowGrad.addColorStop(0, 'rgba(2, 4, 8, 0)');
      shadowGrad.addColorStop(0.72, `rgba(2, 4, 8, ${(0.12 + tight * 1.05).toFixed(2)})`);
      shadowGrad.addColorStop(1, 'rgba(2, 4, 8, 0.94)');
      g.fillStyle = shadowGrad;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
      g.restore();
    }

    const drawZeroHoldMarks = (color, labelColor = color) => {
      g.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textBaseline = 'middle';
      for (const m of specEff.marks) {
        const y = cy + px(m.belowAimMoa);
        const half = Math.max(6, px(1.35));
        g.strokeStyle = color;
        g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(cx - half, y); g.lineTo(cx + half, y); g.stroke();
        g.fillStyle = labelColor;
        const right = specEff.marks.indexOf(m) % 2 === 0;
        g.textAlign = right ? 'left' : 'right';
        g.fillText(`${m.distanceYd}`, right ? cx + half + 5 : cx - half - 5, y);
      }
    };

    if (spec.kind === 'ffp_cross') {
      const reach = px(spec.hashEveryMoa * spec.hashCount);
      const hsR = Math.max(6, px(spec.horseshoeRadiusMoa));
      const outerGap = Math.max(hsR * 1.32, px(6.2));
      const rClip = this._getScopeLensRadiusPx(w, h);

      g.save();
      g.beginPath(); g.arc(cx, cy, rClip - 1, 0, Math.PI * 2); g.clip();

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
      const lowStart = cy + outerGap * 0.95;
      g.moveTo(cx, lowStart); g.lineTo(cx, cy + reach * 1.15);
      g.stroke();

      g.lineWidth = Math.max(3.0, px(0.64));
      g.beginPath();
      g.moveTo(cx - rClip, cy); g.lineTo(cx - reach, cy);
      g.moveTo(cx + reach, cy); g.lineTo(cx + rClip, cy);
      g.moveTo(cx, cy + reach * 1.15); g.lineTo(cx, cy + rClip);
      g.stroke();

      g.lineCap = 'butt';
      g.strokeStyle = 'rgba(8, 10, 16, 0.82)';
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

      drawZeroHoldMarks('#dc2626', '#fca5a5');
      g.restore();
    } else if (spec.kind === 'chevron') {
      const rClip = this._getScopeLensRadiusPx(w, h);
      g.save();
      g.beginPath(); g.arc(cx, cy, rClip - 1, 0, Math.PI * 2); g.clip();

      const hw = px(spec.chevronHalfWidthMoa);
      const chH = px(spec.chevronHeightMoa || 4.8);
      const crotchY = cy + Math.max(4, chH * 0.44);
      const baseY = cy + Math.max(8, chH);
      const legThick = Math.max(2.2, px(spec.strokeMoa || 0.52));

      g.strokeStyle = 'rgba(12, 15, 22, 0.88)';
      g.lineWidth = 1.3;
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

      // Authentic TA31 4x32 ACOG etched 200m-800m BDC stadia (19" shoulder-width bars)
      const stadia = (spec.bdcStadia && spec.bdcStadia.length >= 5)
        ? spec.bdcStadia
        : [
            { meters: 200, belowTipMoa: 1.8,  widthMoa: 9.0 },
            { meters: 300, belowTipMoa: 4.5,  widthMoa: 6.0 },
            { meters: 400, belowTipMoa: 8.6,  widthMoa: 4.5 },
            { meters: 500, belowTipMoa: 14.0, widthMoa: 3.6 },
            { meters: 600, belowTipMoa: 21.0, widthMoa: 3.0 },
            { meters: 700, belowTipMoa: 30.2, widthMoa: 2.6 },
            { meters: 800, belowTipMoa: 41.5, widthMoa: 2.25 },
          ];
      const maxDropMoa = stadia.length ? stadia[stadia.length - 1].belowTipMoa + 4 : 44;
      g.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      g.lineWidth = 3.0;
      g.beginPath(); g.moveTo(cx, crotchY + 2); g.lineTo(cx, cy + px(maxDropMoa)); g.stroke();

      g.strokeStyle = 'rgba(10, 12, 18, 0.95)';
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(cx, crotchY + 2); g.lineTo(cx, cy + px(maxDropMoa)); g.stroke();

      g.font = '800 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textBaseline = 'middle';
      for (let i = 0; i < stadia.length; i++) {
        const st = stadia[i];
        const sy = cy + px(st.belowTipMoa);
        const shw = Math.max(4, px(st.widthMoa / 2));
        g.strokeStyle = 'rgba(10, 12, 18, 0.95)';
        g.lineWidth = 1.65;
        g.beginPath(); g.moveTo(cx - shw, sy); g.lineTo(cx + shw, sy); g.stroke();

        const numTxt = String(Math.round(st.meters / 100));
        const onRight = i % 2 === 0;
        g.fillStyle = 'rgba(15, 18, 26, 0.96)';
        g.textAlign = onRight ? 'left' : 'right';
        g.fillText(numTxt, onRight ? cx + shw + 4 : cx - shw - 4, sy);
      }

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

      // Sunlight-reactive TA31 passive fiber-optic chevron bloom (bright Maricopa sun -> intense red halo; dusk -> subtle tritium)
      const fiberBloom = THREE.MathUtils.clamp(opticSpecV4.effectiveBloom || 0.20, 0.08, 1.0);
      if (fiberBloom > 0.35) {
        const haloR = Math.max(hw * 2.2, 18) * (0.75 + fiberBloom * 0.65);
        const haloG = g.createRadialGradient(cx, cy + chH * 0.35, 1, cx, cy + chH * 0.35, haloR);
        haloG.addColorStop(0.0, `rgba(255, 58, 36, ${(0.18 + fiberBloom * 0.28).toFixed(3)})`);
        haloG.addColorStop(0.55, `rgba(239, 36, 24, ${(0.06 + fiberBloom * 0.12).toFixed(3)})`);
        haloG.addColorStop(1.0, 'rgba(239, 36, 24, 0)');
        g.fillStyle = haloG;
        g.beginPath(); g.arc(cx, cy + chH * 0.35, haloR, 0, Math.PI * 2); g.fill();
      }

      g.shadowColor = `rgba(255, 36, 24, ${(0.45 + fiberBloom * 0.52).toFixed(2)})`;
      g.shadowBlur = 4 + fiberBloom * 16;
      g.fillStyle = fiberBloom > 0.55 ? '#ff3322' : (fiberBloom > 0.28 ? '#ef2a1e' : '#c81e1e');
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + hw, baseY);
      g.lineTo(cx + Math.max(1.5, hw - legThick), baseY);
      g.lineTo(cx, crotchY);
      g.lineTo(cx - Math.max(1.5, hw - legThick), baseY);
      g.lineTo(cx - hw, baseY);
      g.closePath();
      g.fill();

      g.shadowBlur = 0;
      g.strokeStyle = fiberBloom > 0.55 ? '#ffd2c8' : (fiberBloom > 0.28 ? '#ff9a8b' : '#dc685a');
      g.lineWidth = fiberBloom > 0.55 ? 1.35 : 0.95;
      g.beginPath();
      g.moveTo(cx - hw * 0.72, baseY - 1.5);
      g.lineTo(cx, cy + 1.6);
      g.lineTo(cx + hw * 0.72, baseY - 1.5);
      g.stroke();
      g.restore();
    } else if (spec.kind === 'dot') {
      // 1x Close Combat Red Dot (M68 CCO / Aimpoint CompM4 style):
      // 3D-shaded 30mm anodized tube, knurled turret caps w/ retention strap, AA battery housing,
      // QRP2 torque knob mount, bluish-emerald notch-filter glass, and 2 MOA LED diode dot.
      const win = Math.min(w * 0.35, h * 0.35, px(spec.windowRadiusMoa));
      const wall = Math.max(16, Math.min(30, px(spec.housingWallMoa || 24)));
      const outerR = win + wall;

      // QRP2 Lower-1/3 Riser & Rail Torque Knob below tube
      const mntTop = cy + win + wall * 0.58;
      const mntBot = Math.min(h * 0.88, mntTop + h * 0.14);
      const mntW = win * 0.54;
      const mntG = g.createLinearGradient(cx - mntW, mntTop, cx + mntW, mntBot);
      mntG.addColorStop(0, '#27303d');
      mntG.addColorStop(0.45, '#131821');
      mntG.addColorStop(1, '#090c12');
      g.fillStyle = mntG;
      g.beginPath();
      g.moveTo(cx - mntW * 0.76, mntTop - 6);
      g.lineTo(cx + mntW * 0.76, mntTop - 6);
      g.lineTo(cx + mntW, mntBot);
      g.lineTo(cx - mntW, mntBot);
      g.closePath();
      g.fill();
      // Knurled QRP2 torque knob on left side of mount
      g.fillStyle = '#1f2733';
      g.fillRect(cx - mntW * 1.24, mntBot - 26, mntW * 0.28, 20);
      g.strokeStyle = 'rgba(148,163,184,0.35)';
      g.lineWidth = 1.2;
      g.strokeRect(cx - mntW * 1.24, mntBot - 26, mntW * 0.28, 20);

      // Dichroic bluish-emerald notch-filter glass + subtle ruby AR reflection arc
      g.save();
      g.beginPath(); g.arc(cx, cy, win, 0, Math.PI * 2); g.clip();
      const tintGrad = g.createRadialGradient(cx - win * 0.25, cy - win * 0.25, win * 0.1, cx, cy, win);
      tintGrad.addColorStop(0, 'rgba(18, 72, 82, 0.08)');
      tintGrad.addColorStop(1, 'rgba(10, 44, 54, 0.16)');
      g.fillStyle = tintGrad;
      g.fillRect(cx - win, cy - win, win * 2, win * 2);
      g.strokeStyle = 'rgba(244, 63, 94, 0.10)';
      g.lineWidth = 4;
      g.beginPath(); g.arc(cx, cy, win * 0.89, -Math.PI * 0.82, -Math.PI * 0.34); g.stroke();
      g.restore();

      // Exterior M68 turret caps, rubber retention strap & 2 o'clock AA battery compartment
      const capG = g.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
      capG.addColorStop(0, '#363f4d');
      capG.addColorStop(0.5, '#171c26');
      capG.addColorStop(1, '#0b0e14');
      g.fillStyle = capG;
      // 12 o'clock elevation turret cap
      g.fillRect(cx - wall * 0.9, cy - outerR - wall * 0.62, wall * 1.8, wall * 0.72);
      // 3 o'clock windage turret cap
      g.fillRect(cx + outerR - 3, cy - wall * 0.9, wall * 0.72, wall * 1.8);
      // 2 o'clock cylindrical AA battery compartment + rotary switch
      g.beginPath();
      g.arc(cx + outerR * 0.73, cy - outerR * 0.63, wall * 1.15, 0, Math.PI * 2);
      g.fill();

      // 3D-shaded cylindrical aluminum tube wall + inner threaded step
      const tubeGrad = g.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
      tubeGrad.addColorStop(0.0, 'rgba(62, 70, 82, 0.96)');
      tubeGrad.addColorStop(0.28, 'rgba(24, 30, 39, 0.96)');
      tubeGrad.addColorStop(0.75, 'rgba(12, 16, 22, 0.96)');
      tubeGrad.addColorStop(1.0, 'rgba(6, 8, 12, 0.96)');
      g.fillStyle = tubeGrad;
      g.beginPath();
      g.arc(cx, cy, outerR, 0, Math.PI * 2, false);
      g.arc(cx, cy, win, 0, Math.PI * 2, true);
      g.fill('evenodd');

      g.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      g.lineWidth = 1.4;
      g.beginPath(); g.arc(cx, cy, win + 1.5, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(cx, cy, outerR - 0.8, 0, Math.PI * 2); g.stroke();

      // Crisp 2.0 MOA LED Ruby Red Dot (M68 CCO wide 28mm eye-box, zero harsh scope shadow)
      const fineZero = Boolean(this.zeroUI?.active || this.fineRedDot);
      const ccoDotMoa = opticSpecV4.dotMoa || spec.dotMoa || 2.0;
      const r = Math.max(fineZero ? 1.5 : 2.1, px((fineZero ? ccoDotMoa * 0.68 : ccoDotMoa) / 2));
      const bloomR = r * (fineZero ? 2.4 : 4.6);
      const bloom = g.createRadialGradient(cx, cy, r * 0.25, cx, cy, bloomR);
      bloom.addColorStop(0, fineZero ? 'rgba(255, 52, 38, 0.38)' : 'rgba(255, 52, 38, 0.62)');
      bloom.addColorStop(0.42, fineZero ? 'rgba(239, 68, 68, 0.10)' : 'rgba(239, 68, 68, 0.20)');
      bloom.addColorStop(1, 'rgba(239, 68, 68, 0)');
      g.fillStyle = bloom;
      g.beginPath(); g.arc(cx, cy, bloomR, 0, Math.PI * 2); g.fill();

      g.fillStyle = '#ff281e';
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff5f5';
      g.beginPath(); g.arc(cx, cy, Math.max(0.95, r * 0.46), 0, Math.PI * 2); g.fill();
    } else {
      // Backup Iron Sights (Matech / A2 Dual-Aperture):
      // Bokeh-blurred close rear ghost-ring peep + protective rear ears & windage knob,
      // framing a razor-sharp manganese-phosphate Parkerized steel ~7 MOA A2 front post & curved forged wings.
      const ring = Math.min(w * 0.37, h * 0.34, px(spec.apertureRadiusMoa));

      // 1. Out-of-focus rear peep aperture close to eye (true optical bokeh blur)
      g.save();
      try { g.filter = 'blur(9px)'; } catch (_) {}
      const ghostOuter = ring * 1.42;
      const ghostGrad = g.createRadialGradient(cx, cy, ring * 0.70, cx, cy, ghostOuter);
      ghostGrad.addColorStop(0.0, 'rgba(8, 10, 14, 0)');
      ghostGrad.addColorStop(0.36, 'rgba(14, 17, 23, 0.72)');
      ghostGrad.addColorStop(0.74, 'rgba(22, 27, 36, 0.82)');
      ghostGrad.addColorStop(1.0, 'rgba(8, 10, 14, 0)');
      g.fillStyle = ghostGrad;
      g.beginPath();
      g.arc(cx, cy, ghostOuter, 0, Math.PI * 2, false);
      g.arc(cx, cy, ring * 0.68, 0, Math.PI * 2, true);
      g.fill('evenodd');

      // Blurred rear sight protective side ears & right-hand windage drum close to eye
      g.fillStyle = 'rgba(12, 15, 22, 0.62)';
      g.fillRect(cx - ring * 1.52, cy - ring * 0.38, ring * 0.26, ring * 1.62);
      g.fillRect(cx + ring * 1.26, cy - ring * 0.38, ring * 0.26, ring * 1.62);
      g.fillRect(cx + ring * 1.48, cy + ring * 0.18, ring * 0.42, ring * 0.56); // windage knob
      g.fillRect(cx - ring * 1.52, cy + ring * 0.96, ring * 3.04, h - (cy + ring * 0.96));
      try { g.filter = 'none'; } catch (_) {}
      g.restore();

      // 2. Tack-sharp sunlit Parkerized steel A2 front sight post (~7 MOA wide; top center = POA!)
      const pw = Math.max(6.5, px(spec.postWidthMoa));
      const postBotY = cy + ring * 0.86;
      const postGrad = g.createLinearGradient(cx - pw / 2, cy, cx + pw / 2, cy);
      postGrad.addColorStop(0.0, '#2b333f'); // warm raking sunlight on left vertical edge
      postGrad.addColorStop(0.22, '#181e27');
      postGrad.addColorStop(0.78, '#0d1117');
      postGrad.addColorStop(1.0, '#07090d');
      g.fillStyle = postGrad;
      g.beginPath();
      g.moveTo(cx - pw / 2, cy);
      g.lineTo(cx + pw / 2, cy);
      g.lineTo(cx + pw / 2, cy + ring * 0.54);
      g.lineTo(cx + pw * 0.88, cy + ring * 0.60); // 4-notch elevation flange
      g.lineTo(cx + pw * 0.88, postBotY);
      g.lineTo(cx - pw * 0.88, postBotY);
      g.lineTo(cx - pw * 0.88, cy + ring * 0.60);
      g.lineTo(cx - pw / 2, cy + ring * 0.54);
      g.closePath();
      g.fill();

      // Fine horizontal anti-glare machining serrations on Parkerized front post + crisp top blade glint
      g.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      g.lineWidth = 1.0;
      for (let sy = cy + 4; sy < cy + ring * 0.52; sy += 3.5) {
        g.beginPath(); g.moveTo(cx - pw * 0.46, sy); g.lineTo(cx + pw * 0.46, sy); g.stroke();
      }
      g.strokeStyle = 'rgba(203, 213, 225, 0.58)';
      g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(cx - pw / 2 + 0.5, cy + 0.5); g.lineTo(cx + pw / 2 - 0.5, cy + 0.5); g.stroke();

      // 3. Forged curved A2 protective front sight wings with sunlit outer bevel & FSB base bridge
      const earX = pw * 3.2;
      const wingThick = Math.max(5.0, pw * 0.68);
      g.lineCap = 'round';
      // Sunlit outer highlight stroke on left & right forged wings
      g.lineWidth = wingThick + 1.6;
      g.strokeStyle = 'rgba(68, 78, 92, 0.55)';
      g.beginPath();
      g.moveTo(cx - earX * 0.94 - 1, postBotY);
      g.quadraticCurveTo(cx - earX * 1.26 - 1, cy + ring * 0.24, cx - earX * 0.82 - 1, cy - pw * 0.65);
      g.moveTo(cx + earX * 0.90 - 1, postBotY);
      g.quadraticCurveTo(cx + earX * 1.22 - 1, cy + ring * 0.24, cx + earX * 0.78 - 1, cy - pw * 0.65);
      g.stroke();

      g.lineWidth = wingThick;
      g.strokeStyle = '#121720';
      g.beginPath();
      g.moveTo(cx - earX * 0.92, postBotY);
      g.quadraticCurveTo(cx - earX * 1.24, cy + ring * 0.24, cx - earX * 0.80, cy - pw * 0.65);
      g.moveTo(cx + earX * 0.92, postBotY);
      g.quadraticCurveTo(cx + earX * 1.24, cy + ring * 0.24, cx + earX * 0.80, cy - pw * 0.65);
      g.stroke();

      // Forged FSB shelf connecting wings at base with recessed sight-detent pin
      const bridgeG = g.createLinearGradient(cx - earX, postBotY, cx + earX, postBotY + ring * 0.28);
      bridgeG.addColorStop(0, '#242c38');
      bridgeG.addColorStop(0.4, '#131821');
      bridgeG.addColorStop(1, '#090c12');
      g.fillStyle = bridgeG;
      g.fillRect(cx - earX * 1.08, postBotY - wingThick * 0.45, earX * 2.16, ring * 0.30);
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
        `★ <b>Speed-Tac Dual-Relief (U.S. Pat. 11,204,208 B1):</b> ${stats.seating.statusText.replace(/\u2014/g, '-')} - zero closed-bolt reload penalty.`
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
              <div class="rr-kpi-val" style="color:#38d6f5;">${sr.summary.shots > 0 ? `${sr.summary.avgSplitSec}s` : '--'}</div>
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

          <div class="rr-holiday-banner">
            HOLIDAY EVENT (DEC 7 - DEC 25) · FREE U.S. SHIPPING APPLIED AUTOMATICALLY AT SPEED-TAC.COM
          </div>

          <div class="rr-actions">
            <a class="rr-holiday-cta" href="https://speed-tac.com/?utm_source=speedtac_3d_range&amp;utm_medium=referral&amp;utm_campaign=dec7_holiday_free_shipping" target="_blank" rel="noopener noreferrer">Order Proven ST2 / ST3 Carrier · Free U.S. Shipping</a>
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
            <div class="rr-kpi-val">${grp.shots >= 2 ? `${grp.groupMoa} MOA` : '--'}</div>
            <div class="rr-kpi-sub">${grp.shots >= 2 ? (grp.mixedDistance ? 'mixed distances' : `${grp.groupInches}" @ ${grp.distanceYd} yd`) : 'Fire 2+ shots for group'}</div>
          </div>
          <div class="rr-kpi">
            <div class="rr-kpi-lbl"><span>Avg Split</span><span class="cred-badge modeled">MODELED</span></div>
            <div class="rr-kpi-val">${grp.shots > 0 ? `${grp.avgSplitSec}s` : '--'}</div>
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

        <div class="rr-holiday-banner">
          HOLIDAY EVENT (DEC 7 - DEC 25) · FREE U.S. SHIPPING APPLIED AUTOMATICALLY AT SPEED-TAC.COM
        </div>

        <div class="rr-actions">
          <a class="rr-holiday-cta" href="https://speed-tac.com/?utm_source=speedtac_3d_range&amp;utm_medium=referral&amp;utm_campaign=dec7_holiday_free_shipping" target="_blank" rel="noopener noreferrer">Order Proven ST2 / ST3 Carrier · Free U.S. Shipping</a>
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
    drawBox(76, 578, 448, 172, 'AVERAGE SPLIT', sr.summary.shots > 0 ? `${sr.summary.avgSplitSec}s` : '--', `${sr.summary.hitPct}% hit rate`, '#38d6f5');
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
  // P5: "RIDE THE BULLET" - 3D SLOW-MO BULLET CAM + SIDE-VIEW TRAJECTORY & MOA CARD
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
      const sc = Math.max(0.20, 0.15 + (dYd / maxD) * 0.32);
      sp.scale.set(sc * 2.1, sc * 0.58, 1);
      sp.position.set(p.x - 0.56, p.y + sc * 0.34 + 0.08, p.z);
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
      coachHeadline = `At ${endD}m the round is ${Math.abs(endH).toFixed(1)} in low - it leaves the barrel ${path.sightHeightIn.toFixed(1)} in below your sights. Hold slightly high.`;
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
            <span><b style="color:#38d6f5;">-- Line of Sight</b> (straight) &nbsp;·&nbsp; <b style="color:#f4c45a;">⌒ 5.56 Bullet Arc</b></span>
            <span style="color:#fbbf24;">⚠️ Vertical scale exaggerated so inches are visible over ${endD}m</span>
          </div>
          <canvas id="traj-side-canvas" width="720" height="230" style="width:100%;height:auto;display:block;border-radius:7px;"></canvas>
        </div>

        <div style="margin-top:10px;background:linear-gradient(135deg,rgba(56,214,245,0.12),rgba(15,23,42,0.92));border:1px solid rgba(56,214,245,0.38);border-radius:11px;padding:10px 12px;">
          <div style="font-family:var(--mono,monospace);font-size:10.5px;font-weight:900;color:#38d6f5;letter-spacing:0.05em;">
            🧠 THE "1–2–3 INCH" MOA RULE (REMEMBER IT FOREVER):
          </div>
          <div style="font-size:12.5px;color:#e2e8f0;margin-top:4px;line-height:1.45;">
            <b>1 MOA</b> spreads like a cone - about <b>one thumb-width at arm's length</b>:<br>
            <span style="font-family:var(--mono,monospace);color:#fef08a;font-weight:800;">
              ¼" @ 25m &nbsp;·&nbsp; 1" @ 100m &nbsp;·&nbsp; 2" @ 200m &nbsp;·&nbsp; 3" @ 300m
            </span>
            <span style="color:#94a3b8;"> - so ${Math.abs(endH).toFixed(1)}" at ${endD}m = ${Math.abs(holdMoa).toFixed(1)} MOA!</span>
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
  _pollGamepad(sdt, stats) {
    let gp = null;
    try {
      const list = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const x of list) {
        if (x && x.connected && x.buttons.length > 7) { gp = x; break; }
      }
    } catch (_) {}
    if (!gp) {
      if (this._gp.on) {
        this._gp.on = false;
        this._gp.pad = null;
        if (this._gp.hold && !this._shiftKeyDown && this._breathPadPtr === null) this.breathHolding = false;
        this._gp.hold = false;
      }
      return;
    }
    if (!this._gp.on) {
      this._gp.on = true;
      this.audio?.ensureRunning?.();
      this._showShotBanner('<b>Controller Connected</b> · LS aim · LT hold breath · RT trigger feel &amp; reset · D-pad reload', true, 'good');
    }
    this._gp.pad = gp;

    const dz = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88);
    const ax = dz(gp.axes[0] || 0);
    const ay = dz(gp.axes[1] || 0);
    if ((ax || ay) && !this._cardOpen()) {
      const fine = 1 / Math.max(1, (stats.activeMag || 1) * 0.65);
      const sp = (v) => Math.sign(v) * (6 * Math.abs(v) + 55 * Math.abs(v) ** 3) * fine * MOA_TO_RAD;
      this.userYawRad = THREE.MathUtils.clamp(this.userYawRad - sp(ax) * sdt, -0.14, 0.14);
      this.userPitchRad = THREE.MathUtils.clamp(this.userPitchRad - sp(ay) * sdt, -0.06, 0.06);
      this._aimMovedInString = true;
    }

    const hold = (gp.buttons[6]?.value || 0) > 0.3 || Boolean(gp.buttons[4]?.pressed);
    if (hold !== this._gp.hold) {
      this._gp.hold = hold;
      if (!this._shiftKeyDown && this._breathPadPtr === null) this.breathHolding = hold;
    }

    const rt = gp.buttons[7]?.value || 0;
    const fireEl = this.hudEl?.querySelector('#lr-btn-fire');
    if (!this._trigTrack) this._newTriggerTrack(stats);
    const raw = rt * this._slideNeed(stats) * 1.04;
    if (!this._trigPtr && !this._trigHeld && !this._trigMustLift && rt > 0.04 && !this._cardOpen()) {
      this._trigPtr = { id: 'gp', gp: true, raw, x0: 0, x: 0, y0: 0, y: 0, t0: performance.now(), samples: [], walled: false, through: false, moved: true, grit: null, len: 1 };
      fireEl?.classList.remove('hold');
      fireEl?.classList.add('live');
    }
    const t = (this._trigPtr && this._trigPtr.gp) ? this._trigPtr : (this._trigHeld && this._trigHeld.gp) ? this._trigHeld : null;
    if (t) {
      if (raw !== t.raw) { t.raw = raw; t.moved = true; }
      if (rt < 0.02) this._liftTrigger();
    } else if (this._trigMustLift && !this._trigPtr && !this._trigHeld && rt < 0.02 && this._gp.rt >= 0.02) {
      this._liftTrigger();
    }
    this._gp.rt = rt;

    const edge = (i) => {
      const nowP = Boolean(gp.buttons[i]?.pressed);
      const wasP = Boolean(this._gp.btn[i]);
      this._gp.btn[i] = nowP;
      return nowP && !wasP;
    };
    if (edge(13)) this.proveDropMag();
    if (edge(12)) this.proveSeatClosedBolt();
    if (edge(0) && this._provingMagState === 'stalled') this.proveSlapHome();
  }

  // ===========================================================================
  // 60-FPS LIVE RANGE CAMERA, SWAY, BREATH, RECOIL & TARGET PHYSICS UPDATE
  // ===========================================================================
  update(dt) {
    if (!this.active) return false;
    const nowWallMs = performance.now();
    const rawWallDt = this._lastUpdateWallMs
      ? Math.min(0.65, Math.max(0.001, (nowWallMs - this._lastUpdateWallMs) / 1000))
      : (dt || 0.016);
    this._lastUpdateWallMs = nowWallMs;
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

    // Live-sync Trigger Feel Gauge & Closed-Bolt Proving Widget whenever any bench/marketplace part changes
    const buildSig = `${build.carrier}|${build.carrierFinish}|${build.trigger}|${build.triggerShoe}|${build.optic}|${build.barrel}|${build.magazine}|${build.buffer}|${build.gasSystem}`;
    if (buildSig !== this._lastBuildSig) {
      this._lastBuildSig = buildSig;
      this._newTriggerTrack(stats);
      this._syncHudLabels();
    }

    // Flick-to-target glide & 0.18s auto-breath-hold when dragging on the range
    if (this._glide) {
      const u = Math.min(1, (this.rangeElapsed - this._glide.t0) / Math.max(0.05, this._glide.dur));
      const e2 = 1 - (1 - u) ** 3;
      this.userYawRad = this._glide.fYaw + (this._glide.tYaw - this._glide.fYaw) * e2;
      this.userPitchRad = this._glide.fPitch + (this._glide.tPitch - this._glide.fPitch) * e2;
      if (u >= 1) this._glide = null;
    }
    if (this._rangeDragging && this._breathPadPtr === null && !this._shiftKeyDown && !this._gp.hold) {
      this.breathHolding = !this._glide && (this.rangeElapsed - this._lastAimMoveT > 0.18);
    }

    // 1. Breath Cycle (6.5s with 2.5s natural pause), Hold Stamina & Rifle-Weight Fatigue
    const canHold = this.breathHolding && this.exhaustedTimer <= 0.01;
    if (canHold) {
      this.holdElapsed += sdt;
      this.lungStamina = Math.max(0.0, 1.0 - this.holdElapsed / (RANGE.breath_hold_steady_s + 2.6));
      if (this.holdElapsed > RANGE.breath_hold_steady_s + 2.6) {
        this.exhaustedTimer = 2.2;
        this.holdElapsed = 0.0;
        this.breathHolding = false;
      }
    } else {
      this.holdElapsed = 0.0;
      this.lungStamina = Math.min(1.0, this.lungStamina + sdt * 0.36);
      if (this.exhaustedTimer > 0) this.exhaustedTimer = Math.max(0, this.exhaustedTimer - sdt);
    }
    this.breathPhase = breathPhaseStep(this.breathPhase, sdt * (this.exhaustedTimer > 0.01 ? 1.8 : 1.0), canHold);
    const bs = breathState(this.breathPhase);

    // Keep first-shot / Steel Run timer parked until the shooter actually moves aim or fires!
    if (!this._aimMovedInString && this.shots.length === 0) {
      this.stringStartTime = this.rangeElapsed;
    } else if (this._isSteelRunActive()) {
      const rem = this._steelRunRemainingSec();
      const tallyEl = this.hudEl?.querySelector('#lr-live-tally');
      if (tallyEl) {
        const sr = scoreSteelRun({
          shots: this.shots,
          zoomPenaltySec: this.zoomPenaltyAccumSec,
          reloadPenaltySec: this.reloadPenaltyAccumSec,
        });
        tallyEl.textContent = `${Math.ceil(rem)}s · ${sr.score.toLocaleString()}`;
        tallyEl.style.color = rem <= 10 ? '#f87171' : '#fef08a';
      }
      if (rem <= 0 && !this._steelRunFinished) {
        this._steelRunFinished = true;
        this._playSteelRunBuzzer();
        this.showResultsCard();
      }
    }

    // Heavier builds accumulate shoulder hold fatigue faster over long strings!
    const weightFatigueRate = 0.008 * Math.pow(stats.weightOz / 112.0, 1.8);
    this.fatigueAccum = Math.min(0.85, this.fatigueAccum + sdt * weightFatigueRate);

    // 2. Barrel Heat Cooling H(t) (uses real wall-clock dt so low FPS never freezes heat)
    this.barrelHeat = decayBarrelHeat(this.barrelHeat, rawWallDt);

    // 3. Sway & Breath Angles (in MOA) from Engine 2.2 + V4 Posture Scaling
    const postureDef = TACTICAL_POSTURES[this.postureId] || TACTICAL_POSTURES.standing;
    const swayRaw = computeSwayAndBreathMoa(this.rangeElapsed, stats, {
      holding: canHold,
      holdElapsed: this.holdElapsed,
      exhausted: this.exhaustedTimer,
      fatigueAccum: this.fatigueAccum,
      breathPhase: this.breathPhase,
      position: this._effectivePosition(),
      shooter: this.shooterProfile,
    });
    const sway = {
      ...swayRaw,
      swayXMoa: swayRaw.swayXMoa * postureDef.swayMult,
      swayYMoa: swayRaw.swayYMoa * postureDef.swayMult,
    };
    this._lastSway = sway;

    // 4. Wall-Clock Exponential Recoil Recovery (scaled by biomechanical posture)
    const baseSettle = ((this.zeroUI?.active || this._effectivePosition() === 'prone_supported')
      ? 14.0
      : (8.5 / Math.max(0.55, stats.recoilIndex))) * postureDef.recoilRecoveryMult;
    const ftMult = Math.max(1.0, this._followThroughPenaltyMult || 1.0);
    const recDecay = Math.exp(-rawWallDt * (baseSettle / ftMult));
    this.recoilPitchRad *= recDecay;
    this.recoilYawRad *= recDecay;
    this.recoilBackZ *= Math.exp(-rawWallDt * 14.0);
    if (Math.abs(this.recoilPitchRad) < 1e-6) this.recoilPitchRad = 0;
    if (Math.abs(this.recoilYawRad) < 1e-6) this.recoilYawRad = 0;

    // 4b. Engine 3.2 Side-View Trigger Blade, Riding the Reset, Space Squeeze & Gamepad RT (ALL modes!)
    if (!this._trigTrack) this._newTriggerTrack(stats);
    if (!this._trigFeel) this._trigFeel = triggerFeel(stats, this._trigTrack);

    if (this._spaceSqueeze && !this._spaceSqueeze.fired && this._trigTrack) {
      const elSec = (nowWallMs - this._spaceSqueeze.t0) / 1000;
      const yProg = Math.min(1, elSec / Math.max(0.55, PRESS.good_press_s * 1.1));
      this._spaceSqueeze.samples.push({ t: elSec, y: yProg, x: 0 });
      this._trigKnob.ty = yProg;
      this._trigKnob.tx = 0;
      if (yProg >= this._trigTrack.breakAt) {
        this._spaceSqueeze.fired = true;
        this._fireFromTriggerSlide(this._spaceSqueeze.samples);
      }
    } else if (this._trigPtr && this._trigTrack) {
      const p = this._pressProgress(stats, this._trigPtr);
      if (this._trigPtr.fromReset && p.y <= (this._trigPtr.minY ?? p.y) + 0.008) {
        this._trigPtr.minY = Math.min(this._trigPtr.minY ?? p.y, p.y);
        this._trigPtr.samples = [];
        this._trigPtr.t0 = nowWallMs;
      }
      const tNow = (nowWallMs - this._trigPtr.t0) / 1000;
      if (this._trigPtr.moved || !this._trigPtr.samples.length) {
        this._trigPtr.samples.push({ t: tNow, y: p.y, x: p.x });
        this._trigPtr.moved = false;
      }
      this._trigKnob.ty = p.y;
      this._trigKnob.tx = p.xPx;
      this._trigKnob.squash = p.squash;
      this.audio?.setTriggerTakeupSpeed?.(Math.abs(p.y - (this._trigPtr.ly ?? p.y)) / Math.max(1e-3, sdt));
      this._trigPtr.ly = p.y;
      if (p.y >= this._trigTrack.breakAt) {
        this._fireFromTriggerSlide(this._trigPtr.samples);
      }
    } else {
      this.audio?.setTriggerTakeupSpeed?.(0);
    }

    // Riding the reset: hold through recoil, ease forward to the green RESET click, press again on the shorter clock!
    if (this._trigHeld && this._trigFeel) {
      const p = this._pressProgress(stats, this._trigHeld);
      this._trigKnob.ty = Math.min(this._trigFeel.overtravelTo, Math.max(p.y, 0));
      this._trigKnob.tx = p.xPx;
      this._trigKnob.squash = 0;
      if (!this._trigHeld.reset && this._trigHeld.moved && p.y <= this._trigFeel.resetAt) {
        this._trigHeld.reset = true;
        this._playTriggerResetClick();
        if (this._followThrough && !this._followThrough.done) {
          this._finishFollowThrough((nowWallMs - this._followThrough.t0) / 1000);
        }
        if (!this._cardOpen()) {
          this._trigPtr = {
            ...this._trigHeld,
            t0: nowWallMs,
            samples: [],
            minY: null,
            fromReset: true,
            walled: true,
            through: true,
            moved: true,
            grit: null,
            ly: null,
          };
          this._trigHeld = null;
          this._trigMustLift = false;
          const fireEl = this.hudEl?.querySelector('#lr-btn-fire');
          fireEl?.classList.remove('hold');
          fireEl?.classList.add('live');
        }
      }
    }

    if (this._followThrough && !this._followThrough.done) {
      const heldSec = (nowWallMs - this._followThrough.t0) / 1000;
      if (heldSec >= PRESS.follow_through_s) {
        this._finishFollowThrough(PRESS.follow_through_s);
        const knob = this.hudEl?.querySelector('#lr-trig-knob');
        if (knob) knob.textContent = 'RESET';
      }
    }

    this._pollGamepad(sdt, stats);

    const kAlpha = Math.min(1, sdt * (this._trigPtr || this._trigHeld || this._spaceSqueeze ? 30 : 14));
    this._trigKnob.y += (this._trigKnob.ty - this._trigKnob.y) * kAlpha;
    this._trigKnob.x += (this._trigKnob.tx - this._trigKnob.x) * kAlpha;
    this._drawTriggerBladeAndGauge(stats);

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

    // 6. Animate AR500 Steel Swing, Real-Time Projectiles, Vapor Trace, Sparks, Wind Flags, Dueling Tree & Texas Star!
    this.barrelTempF = 78.0 + (this.barrelTempF - 78.0) * Math.exp(-rawWallDt / 22.0);
    // Natural Sonoran breeze micro-gust around baseWindMph + sync RDR2 Living Range!
    this.currentWindMph = this.baseWindMph + Math.sin(this.rangeElapsed * 0.45) * 1.1 + Math.cos(this.rangeElapsed * 1.15) * 0.45;
    this.world?.rangeAtmosphere?.update?.(sdt, this.currentWindMph);

    // Decay prone muzzle-brake caliche dust blast across optic glass
    if (this._proneDustAlpha > 0.005) {
      this._proneDustAlpha = Math.max(0, this._proneDustAlpha - rawWallDt * 1.15);
      const blastEl = this.hudEl?.querySelector('#lr-prone-dust-blast');
      if (blastEl) blastEl.style.opacity = this._proneDustAlpha.toFixed(3);
    }

    for (const node of this.targetNodes) {
      if (Math.abs(node.swingAngle) > 0.001 || Math.abs(node.swingVel) > 0.001) {
        node.swingAngle += node.swingVel * sdt;
        node.swingVel += (-38.0 * node.swingAngle - 5.2 * node.swingVel) * sdt;
        node.platePivot.rotation.x = -Math.max(-0.52, Math.min(0.72, node.swingAngle));
      }
    }

    // Step 50m / 150m / 300m 3D Range Wind Flags according to live currentWindMph!
    if (this._rangeWindFlags?.length) {
      const wAbs = Math.abs(this.currentWindMph);
      const blowFrac = THREE.MathUtils.clamp(wAbs / 15.0, 0.08, 1.0);
      const dirLeft = this.currentWindMph >= 0; // +mph blows right-to-left (+X in range world!)
      for (let fi = 0; fi < this._rangeWindFlags.length; fi++) {
        const wf = this._rangeWindFlags[fi];
        wf.clothPivot.rotation.y = dirLeft ? 0 : Math.PI;
        wf.clothPivot.rotation.z = -(1.0 - blowFrac) * 1.05; // droops when calm, horizontal in stiff wind!
        const posAttr = wf.geo.attributes.position;
        const bp = wf.basePos;
        for (let vi = 0; vi < posAttr.count; vi++) {
          const bx = bp[vi * 3];
          const by = bp[vi * 3 + 1];
          const u = THREE.MathUtils.clamp(bx / wf.flagLen, 0, 1);
          const flutter = Math.sin(this.rangeElapsed * (7.5 + wAbs * 0.9) - u * 6.2 + fi * 1.7) * 0.08 * u * blowFrac;
          posAttr.setZ(vi, flutter);
          posAttr.setY(vi, by + Math.cos(this.rangeElapsed * 5.2 - u * 4.0 + fi) * 0.025 * u * blowFrac);
        }
        posAttr.needsUpdate = true;
      }
    }

    // Step Dueling Tree Gravity-Cam Paddles (0 rad = Left/+X, PI rad = Right/-X)
    if (this.duelingTreeGroup?.visible && this.duelingTreePaddles.length) {
      for (const p of this.duelingTreePaddles) {
        const targetAng = p.side === 1 ? Math.PI : 0;
        const diff = targetAng - p.ang;
        if (Math.abs(diff) > 0.002 || Math.abs(p.angVel) > 0.002) {
          p.ang += p.angVel * sdt;
          p.angVel += (diff * 46.0 - p.angVel * 7.8) * sdt;
          if (p.ang < -0.08) { p.ang = -0.08; p.angVel = Math.abs(p.angVel) * 0.25; }
          if (p.ang > Math.PI + 0.08) { p.ang = Math.PI + 0.08; p.angVel = -Math.abs(p.angVel) * 0.25; }
          p.pivot.rotation.y = p.ang;
        } else {
          p.pivot.rotation.y = targetAng;
        }
      }
      if (this.duelingTreeState.started && !this.duelingTreeState.cleared) {
        const tallyEl = this.hudEl?.querySelector('#lr-live-tally');
        const rightCnt = this.duelingTreePaddles.filter((p) => p.side === 1).length;
        if (tallyEl) tallyEl.textContent = `DUEL ${rightCnt}/6 · ${(this.rangeElapsed - this.duelingTreeState.startT).toFixed(1)}s`;
      }
    }

    // Step Texas Star Unbalanced Gravitational Torque & Falling Knocked-Off Plates!
    if (this.texasStarGroup?.visible && this.texasStarHub) {
      let netTorque = 0;
      let attachedCnt = 0;
      for (const p of this.texasStarPlates) {
        if (!p.attached) continue;
        attachedCnt += 1;
        const th = this.texasStarState.hubAngle + p.baseAngle;
        netTorque += -9.81 * p.armRadius * Math.cos(th);
      }
      if (attachedCnt > 0 && attachedCnt < 5) {
        const moi = Math.max(0.45, attachedCnt * 0.68);
        const alpha = (netTorque * 0.42 - this.texasStarState.hubOmega * 0.24) / moi;
        this.texasStarState.hubOmega = THREE.MathUtils.clamp(this.texasStarState.hubOmega + alpha * sdt, -3.4, 3.4);
      } else {
        this.texasStarState.hubOmega *= Math.exp(-sdt * 1.5);
      }
      this.texasStarState.hubAngle += this.texasStarState.hubOmega * sdt;
      this.texasStarHub.rotation.z = this.texasStarState.hubAngle;

      if (this.texasStarState.started && !this.texasStarState.cleared) {
        const tallyEl = this.hudEl?.querySelector('#lr-live-tally');
        if (tallyEl) tallyEl.textContent = `STAR ${5 - attachedCnt}/5 · ${(this.rangeElapsed - this.texasStarState.startT).toFixed(1)}s`;
      }
    }

    if (this._fallingStarPlates.length) {
      for (let i = this._fallingStarPlates.length - 1; i >= 0; i--) {
        const fp = this._fallingStarPlates[i];
        fp.age += sdt;
        if (!fp.landed) {
          fp.vel.y -= 9.81 * sdt;
          fp.mesh.position.addScaledVector(fp.vel, sdt);
          fp.mesh.rotation.x += fp.spin.x * sdt;
          fp.mesh.rotation.y += fp.spin.y * sdt;
          if (fp.mesh.position.y <= 0.16) {
            fp.mesh.position.y = 0.16;
            fp.mesh.rotation.x = Math.PI * 0.5;
            fp.landed = true;
            this._spawnBermDustPuff(fp.mesh.position.x, 0.22, fp.mesh.position.z, 0.22);
          }
        } else if (fp.age > 8.0) {
          this.fxGroup?.remove(fp.mesh);
          fp.mesh.geometry?.dispose?.();
          fp.mesh.material?.dispose?.();
          this._fallingStarPlates.splice(i, 1);
        }
      }
    }

    if (this.rangeMode === 'reload_drill' && this.reloadDrillState.started && this.reloadDrillState.stage !== 'complete') {
      const tallyEl = this.hudEl?.querySelector('#lr-live-tally');
      if (tallyEl) {
        const rdSec = Math.max(0, this.rangeElapsed - this.reloadDrillState.startT + this.reloadPenaltyAccumSec);
        tallyEl.textContent = `DRILL ${this.reloadDrillState.platesHitAfterReload}/3 · ${rdSec.toFixed(2)}s`;
      }
    }

    // Step Real-Velocity Time-of-Flight 5.56 Projectiles!
    if (this._inFlightProjectiles.length) {
      for (let i = this._inFlightProjectiles.length - 1; i >= 0; i--) {
        const pr = this._inFlightProjectiles[i];
        pr.elapsed += rawWallDt;
        const u = THREE.MathUtils.clamp(pr.elapsed / pr.tofSec, 0, 1);
        const pos = pr.curve.getPointAt(u);
        const tan = pr.curve.getTangentAt(Math.min(0.999, u)).normalize();
        pr.mesh.position.copy(pos);
        pr.mesh.lookAt(pos.clone().add(tan));
        pr.mesh.rotateZ(pr.elapsed * 95.0);
        if (u >= 1.0) {
          if (!pr.arrived) {
            pr.arrived = true;
            pr.onArrival?.();
          }
          this.fxGroup?.remove(pr.mesh);
          pr.mesh.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
          this._inFlightProjectiles.splice(i, 1);
        }
      }
    }

    // Step Lingering Supersonic Vapor Traces (drifting gently downwind!)
    if (this._vaporTraces.length) {
      for (let i = this._vaporTraces.length - 1; i >= 0; i--) {
        const vt = this._vaporTraces[i];
        vt.age += sdt;
        if (vt.age >= vt.life) {
          this.fxGroup?.remove(vt.mesh);
          vt.mesh.geometry?.dispose?.();
          vt.mesh.material?.dispose?.();
          this._vaporTraces.splice(i, 1);
          continue;
        }
        const u = vt.age / vt.life;
        vt.mesh.position.x += vt.windVx * sdt;
        vt.mesh.position.y += 0.06 * sdt;
        vt.mesh.material.opacity = vt.baseOpacity * Math.pow(1.0 - u, 1.65);
      }
    }

    // Step 3D Steel Impact Sparks
    if (this._sparks.length) {
      for (let i = this._sparks.length - 1; i >= 0; i--) {
        const spk = this._sparks[i];
        spk.age += sdt;
        if (spk.age >= spk.life) {
          this.fxGroup?.remove(spk.mesh);
          spk.mesh.geometry?.dispose?.();
          spk.mesh.material?.dispose?.();
          this._sparks.splice(i, 1);
          continue;
        }
        spk.vel.y -= 12.0 * sdt;
        spk.mesh.position.addScaledVector(spk.vel, sdt);
        spk.mesh.lookAt(spk.mesh.position.clone().add(spk.vel));
        spk.mesh.material.opacity = 1.0 - spk.age / spk.life;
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
        if (dp.isVaporTrace) {
          dp.mesh.material.opacity = (dp.baseOpacity ?? 0.26) * Math.pow(1.0 - u, 1.8);
          continue;
        }
        dp.mesh.position.x += dp.vx * sdt;
        dp.mesh.position.y += dp.vy * (1.0 - u * 0.65) * sdt;
        dp.mesh.position.z += dp.vz * sdt;
        const bSc = dp.baseScale ?? 1.0;
        dp.mesh.scale.setScalar(bSc * (1.0 + u * 2.15));
        dp.mesh.material.opacity = (dp.baseOpacity ?? 0.72) * Math.sin(Math.min(1, u * 5.0) * Math.PI * 0.5) * Math.pow(1.0 - u, 1.5);
      }
    }

    if (this._brassCases?.length) {
      for (let i = this._brassCases.length - 1; i >= 0; i--) {
        const bc = this._brassCases[i];
        bc.age += sdt;
        if (bc.age >= bc.life) {
          (bc.parentGrp || this.fxGroup)?.remove(bc.mesh);
          bc.mesh.traverse?.((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
          this._brassCases.splice(i, 1);
          continue;
        }
        bc.vel.y -= 9.8 * sdt;
        bc.mesh.position.addScaledVector(bc.vel, sdt);
        if (bc.floorY !== undefined && bc.mesh.position.y <= bc.floorY) {
          bc.mesh.position.y = bc.floorY;
          bc.vel.y = Math.abs(bc.vel.y) * 0.42;
          bc.vel.x *= 0.68;
          bc.vel.z *= 0.68;
        }
        bc.mesh.rotation.x += bc.spin.x * sdt;
        bc.mesh.rotation.y += bc.spin.y * sdt;
        bc.mesh.rotation.z += bc.spin.z * sdt;
      }
    }

    // 7. Position Eyepiece, Smooth Posture Height Transition, Low Ready <-> ADS & Layer-2 3D Rifle Rig!
    const boreY = ar.boreY ?? 2.40;
    const boltFaceZ = ar.boltFaceZ ?? 7.65;
    const activePostureDef = TACTICAL_POSTURES[this.postureId] || TACTICAL_POSTURES.standing;
    const targetEyeDelta = activePostureDef.eyeDeltaY;
    const targetEyeDeltaZ = activePostureDef.eyeDeltaZ || 0.0;
    this._postureEyeOffsetY += (targetEyeDelta - this._postureEyeOffsetY) * Math.min(1, sdt * 8.5);
    this._postureEyeOffsetZ += (targetEyeDeltaZ - this._postureEyeOffsetZ) * Math.min(1, sdt * 8.5);
    this._adsBlend += ((this.adsActive ? 1.0 : 0.0) - this._adsBlend) * Math.min(1, sdt * 11.0);
    const sightY = boreY + 0.96 + this._postureEyeOffsetY;

    const eyeOffsetZ = -3.36 + this._postureEyeOffsetZ;
    const curEyeZ = boltFaceZ + eyeOffsetZ;
    const baseSightY = boreY + 0.96;

    // Dynamically keep 25m, 100m, 300m targets & zero stand aligned to active posture sightline at exact engine MOA!
    for (const node of this.targetNodes) {
      const dz = Math.max(8.0, node.baseWorldZ - curEyeZ);
      const scaleRatio = dz / node.baseZDist;
      const tx = Math.sin(node.yawRad) * dz;
      node.currentZDist = dz;
      node.worldRadius = node.baseWorldRadius * scaleRatio;
      node.group.position.set(tx, 0, node.baseWorldZ);
      node.platePivot.position.y = sightY;
      node.platePivot.scale.setScalar(scaleRatio);
      node.worldPos.set(tx, sightY, node.baseWorldZ);
      if (node.standClone) {
        node.standClone.position.y = sightY;
        node.standClone.scale.set(
          (node.baseWorldRadius / (node.def.id === 'yd25' ? 2.5146 : node.def.id === 'yd100' ? 2.9718 : 3.6576)) * scaleRatio,
          Math.max(0.22, sightY / baseSightY) * (node.baseWorldRadius / (node.def.id === 'yd25' ? 2.5146 : node.def.id === 'yd100' ? 2.9718 : 3.6576)),
          (node.baseWorldRadius / (node.def.id === 'yd25' ? 2.5146 : node.def.id === 'yd100' ? 2.9718 : 3.6576)) * scaleRatio
        );
      }
      if (node.procPost) {
        const ph = Math.max(0.22, sightY - node.worldRadius * 0.95);
        node.procPost.scale.set(scaleRatio, ph / Math.max(0.2, node.basePostH), scaleRatio);
        node.procPost.position.y = ph * 0.5;
      }
      if (node.sign) {
        node.sign.position.y = sightY + node.worldRadius * 2.65 + node.signScale * scaleRatio * 0.52;
      }
    }
    this.zeroUI?.syncPostureSightline?.(curEyeZ, sightY);

    const adsFov = viewFovDeg(stats);
    const targetFov = THREE.MathUtils.lerp(48.0, adsFov, this._adsBlend);

    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    const totalYawRad = this.userYawRad + this.recoilYawRad + sway.swayXMoa * MOA_TO_RAD;
    const totalPitchRad = this.userPitchRad + this.recoilPitchRad + sway.swayYMoa * MOA_TO_RAD;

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
    this._tmpEuler.set(-totalPitchRad, totalYawRad, 0, 'YXZ');
    this._tmpQuat.setFromEuler(this._tmpEuler);
    ar.group.quaternion.copy(this._tmpQuat);
    ar.group.position.copy(this._tmpEye).sub(
      this._tmpTarget.copy(this._tmpEye).applyQuaternion(this._tmpQuat)
    );
    ar.group.updateMatrixWorld(true);

    const sightForwardPt = ar.group.localToWorld(this._tmpTarget.set(0, sightY, boltFaceZ + 40.0));
    this.camera.position.copy(this._tmpEye);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(sightForwardPt);

    // Smooth physical Bench-to-Shoulder camera mount transition on enter()
    let mountRaiseOffset = 0;
    if (this._shoulderGlide) {
      const gu = THREE.MathUtils.clamp((nowWallMs - this._shoulderGlide.t0) / this._shoulderGlide.durMs, 0, 1);
      if (gu >= 1.0) {
        this._shoulderGlide = null;
      } else {
        const ease = 1 - Math.pow(1 - gu, 3);
        const targetPos = this.camera.position.clone();
        const targetQuat = this.camera.quaternion.clone();
        this.camera.position.lerpVectors(this._shoulderGlide.fromPos, targetPos, ease);
        this.camera.quaternion.slerpQuaternions(this._shoulderGlide.fromQuat, targetQuat, ease);
        mountRaiseOffset = (1 - ease) * 0.14;
      }
    }

    // Update Layer-2 3D First-Person Modded AR-15 Rig (anchored to shooter shoulder/eye!)
    this._tryUpgradeExternalPbrRig(build);
    if (this._fpExternalRig && !this._fpExternalRig._lrLayersSynced && this._fpExternalRig.upperGroup?.children?.length > 0) {
      this._fpExternalRig.traverse((n) => {
        const nm = (n.name || '').toLowerCase();
        if (nm.includes('reticle') || nm.includes('lens_glass')) n.visible = false;
      });
      this._setObjectLayerRecursive(this._fpExternalRig, 2);
      this._fpExternalRig._lrLayersSynced = true;
    }
    if (this.fpRifleGroup && this._fpGunPivot) {
      this.fpRifleGroup.position.copy(this.camera.position);
      this.fpRifleGroup.quaternion.copy(this.camera.quaternion);

      this._fpBoltCarrierZ *= Math.exp(-rawWallDt * 24.0);
      this._fpRecoilKickZ *= Math.exp(-rawWallDt * 16.0);
      this._fpRecoilPitch *= Math.exp(-rawWallDt * 14.0);
      this._fpRecoilRoll *= Math.exp(-rawWallDt * 15.0);
      this._fpMuzzleFlashAlpha *= Math.exp(-rawWallDt * 38.0);
      this._fpSwayLagX += (-dYawRate * 0.022 - this._fpSwayLagX) * Math.min(1, sdt * 12);
      this._fpSwayLagY += (dPitchRate * 0.022 - this._fpSwayLagY) * Math.min(1, sdt * 12);

      const handSign = this.shooterProfile.hand === 'left' ? -1 : 1;
      const spec = reticleSpec(stats, 0);
      const magnified = (spec.kind === 'chevron' || spec.kind === 'ffp_cross') && stats.activeMag > 1.08;
      const lowReadyDrop = (1.0 - this._adsBlend) * 0.135;
      const baseShoulderX = (magnified ? 0.195 : 0.125) * handSign + (1.0 - this._adsBlend) * 0.055 * handSign;
      const baseShoulderY = (magnified ? -0.115 : -0.118) - mountRaiseOffset - lowReadyDrop;
      const baseShoulderZ = -0.42 + this._fpRecoilKickZ + (1.0 - this._adsBlend) * 0.04;

      this._fpGunPivot.position.set(
        baseShoulderX + this._fpSwayLagX,
        baseShoulderY + this._fpSwayLagY,
        baseShoulderZ
      );
      this._fpGunPivot.rotation.set(
        this._fpRecoilPitch - mountRaiseOffset * 0.6 - lowReadyDrop * 1.1 + 0.04,
        0.16 * handSign, // angled inward from shooter's right shoulder toward target so upper, port & handguard read crisply!
        -0.14 * handSign + this._fpRecoilRoll
      );

      const fb = this._fpFallbackNodes;
      if (fb) {
        if (fb.carrierGroup) fb.carrierGroup.position.z = this._fpBoltCarrierZ;
        if (fb.mfMat) fb.mfMat.opacity = this._fpMuzzleFlashAlpha > 0.03 ? this._fpMuzzleFlashAlpha : 0;
        if (fb.magGroup) {
          fb.magGroup.visible = this._provingMagState !== 'dropped';
          fb.magGroup.position.y = this._provingMagState === 'stalled' ? -0.022 : 0;
        }
        // Subtle thermal bronze tint on barrel above 320°F
        if (fb.barrelMat && this.barrelTempF > 260) {
          const heatFrac = THREE.MathUtils.clamp((this.barrelTempF - 260) / 380, 0, 1);
          fb.barrelMat.emissive.setRGB(heatFrac * 0.24, heatFrac * 0.07, 0.01);
          fb.barrelMat.emissiveIntensity = heatFrac * 0.85;
        } else if (fb.barrelMat) {
          fb.barrelMat.emissiveIntensity = 0;
        }
      }
      this.fpRifleGroup.updateMatrixWorld(true);
    }

    // Pre-render magnified optical view into _scopeLensRT for Both-Eyes-Open Picture-in-Picture!
    const renderer = this.world?.renderer;
    const specNow = reticleSpec(stats, 0);
    const isMagPip = (specNow.kind === 'chevron' || specNow.kind === 'ffp_cross') && stats.activeMag > 1.08;
    if (renderer && isMagPip) {
      const rt = this._ensureScopeRenderTarget(renderer);
      if (rt) {
        this._inCustomPass = true;
        const prevRT = renderer.getRenderTarget();
        try {
          renderer.setRenderTarget(rt);
          renderer.clear();
          renderer.render(this.scene, this.camera);
        } finally {
          renderer.setRenderTarget(prevRT);
          this._inCustomPass = false;
        }
      }
    }

    this._drawReticle(stats, targetFov);
    const showSigns = stats.activeMag < 2.5;
    for (const node of this.targetNodes) if (node.sign) node.sign.visible = showSigns;
    for (const wf of this._rangeWindFlags) if (wf.sign) wf.sign.visible = showSigns;

    // 8. Live Breath Pause Pad & Barrel Heat Updates
    const lungFillEl = this.hudEl?.querySelector('#lr-lung-fill');
    if (lungFillEl) lungFillEl.style.height = `${Math.round(bs.lungFill * 100)}%`;

    const breathBtn = this.hudEl?.querySelector('#lr-btn-breath');
    const bTxt = this.hudEl?.querySelector('#lr-breath-btn-txt');
    const bSub = this.hudEl?.querySelector('#lr-breath-sub');
    if (breathBtn) {
      breathBtn.classList.toggle('active', canHold);
      breathBtn.classList.toggle('gasp', this.exhaustedTimer > 0.01);
      breathBtn.classList.toggle('pause', bs.inPause && this.exhaustedTimer <= 0.01 && !canHold);
    }
    if (bTxt) {
      bTxt.textContent = this.exhaustedTimer > 0.01
        ? 'Out of air'
        : canHold
          ? (bs.inPause ? 'Holding pause' : 'Holding (full)')
          : bs.inPause
            ? 'Pause · shoot now'
            : bs.inhaling
              ? 'Breathing in'
              : 'Breathing out';
    }
    if (bSub) {
      bSub.textContent = canHold
        ? `${Math.max(0, RANGE.breath_hold_steady_s - this.holdElapsed).toFixed(1)}s steady`
        : bs.inPause
          ? '2.5s natural pause'
          : 'hold to stop';
    }

    const heatBar = this.hudEl?.querySelector('#lr-heat-bar');
    const heatLbl = this.hudEl?.querySelector('#lr-heat-moa');
    if (heatBar && heatLbl) {
      const curMoa = currentBarrelSpreadMoa(stats, this.barrelHeat);
      const hp = Math.min(100, Math.round(8 + this.barrelHeat * 75));
      heatBar.style.width = `${hp}%`;
      heatLbl.textContent = `${curMoa.toFixed(2)}'`;
    }

    return true;
  }
}
