// Speed-Tac Clean-Sheet AR-15 Mechanical Rig & Ballistic Kinematics (Three.js)
// Features:
//  - Cutaway Upper Receiver (12-slot Picatinny rail, ejection port, cam-pin relief track)
//  - Barrel Extension (7 radial locking-lug mortises, 22.5 deg bolt lockup) + Twin M4 Feed Ramps + Cutaway Chamber
//  - Cutaway Buffer Tube + Buffer Weight + 11-Coil Helical Buffer Spring (strictly behind carrier · zero impalement)
//  - Cutaway Lower Receiver FCG Pocket + Animated Hammer/Trigger/Selector/Anti-Walk/Cotter Pin Insertion
//  - Full 8 Cycles of Function (continuous & manual scrubbing via setCyclePhase)
//  - Differential 4-Magazine Compatibility & Live Physical Magwell Swap (usgi_28, usgi_30, pmag_30, lancer_30)
//  - Standard Flat (0.00mm) vs Speed-Tac Dual-Relief (-0.100" / -2.54mm) machined live by 4-flute TiAlN end-mill + 3D swarf

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { createEngravedCartridgeAssets } from './giant_magazine.js';
import { evaluateBuildStats, referenceCycle, CYCLE, CARRIER_FINISHES } from './engine/index.js';
import { SpeedTacPbrRifle } from './pbr_rifle_twin.js';

export const CYCLE_NAMES = [
  'Feeding',
  'Chambering',
  'Locking',
  'Firing',
  'Unlocking',
  'Extracting',
  'Ejecting',
  'Cocking',
];

export const MAG_DEFS = {
  usgi_28: {
    id: 'usgi_28',
    label: '28-RD DOWNLOADED',
    style: 'usgi',
    bodyColor: 0x4b5563,
    lipColor: 0x94a3b8,
    followerColor: 0x22c55e,
    trans: false,
    roundCount: 28,
    flatWorks: true,
    speedtacWorks: true,
    flatForceLbs: 16.0,
    speedtacForceLbs: 15.0,
    flatStatus: 'SEATS · DOWNLOADED BY 2 ROUNDS',
    speedtacStatus: 'SEATS CLEANLY · CLOSED BOLT',
    failMode: 'none',
  },
  usgi_30: {
    id: 'usgi_30',
    label: '30-RD SPEC METAL',
    style: 'usgi',
    bodyColor: 0x3b4452,
    lipColor: 0x9ca3af,
    followerColor: 0xe65c1c,
    trans: false,
    roundCount: 30,
    flatWorks: false,
    speedtacWorks: true,
    flatForceLbs: 74.0,
    speedtacForceLbs: 18.0,
    flatStatus: 'BLOCKED · TOP ROUND HITS FLAT STEEL',
    speedtacStatus: 'ALL 30 SEAT · CLOSED BOLT',
    failMode: 'shortfall_bind',
  },
  pmag_30: {
    id: 'pmag_30',
    label: '30-RD SPEC POLYMER',
    style: 'pmag',
    bodyColor: 0x1b1e23,
    lipColor: 0xf59e0b,
    followerColor: 0xf59e0b,
    trans: false,
    roundCount: 30,
    flatWorks: false,
    speedtacWorks: true,
    flatForceLbs: 71.0,
    speedtacForceLbs: 18.0,
    flatStatus: 'BLOCKED · UNSEATED ON CLOSED BOLT',
    speedtacStatus: 'ALL 30 SEAT · CLOSED BOLT',
    failMode: 'bolt_over_base',
  },
  lancer_30: {
    id: 'lancer_30',
    label: '30-RD OUT-OF-SPEC',
    style: 'lancer',
    bodyColor: 0x475569,
    lipColor: 0x38d6f5,
    followerColor: 0xef4444,
    trans: true,
    roundCount: 30,
    flatWorks: false,
    speedtacWorks: false,
    flatForceLbs: 76.0,
    speedtacForceLbs: 58.0,
    flatStatus: 'BLOCKED · FLAT STEEL + OUT OF SPEC',
    speedtacStatus: 'TIGHT / CHECK MAG · FIT DEPENDS ON MAG',
    failMode: 'double_feed',
  },
};

export const MAG_ORDER = ['usgi_28', 'usgi_30', 'pmag_30', 'lancer_30'];

function makeMachinedSteelTextures() {
  const cBump = document.createElement('canvas');
  cBump.width = 512; cBump.height = 512;
  const gB = cBump.getContext('2d');
  gB.fillStyle = '#808080';
  gB.fillRect(0, 0, 512, 512);

  const cRough = document.createElement('canvas');
  cRough.width = 512; cRough.height = 512;
  const gR = cRough.getContext('2d');
  gR.fillStyle = '#7a7a7a';
  gR.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y++) {
    const h = ((Math.sin(y * 12.9898 + 0.5) * 43758.5453) % 1 + 1) % 1;
    const vB = Math.round(92 + h * 72);
    gB.fillStyle = `rgb(${vB},${vB},${vB})`;
    gB.fillRect(0, y, 512, 1);

    const vR = Math.round(78 + h * 64);
    gR.fillStyle = `rgb(${vR},${vR},${vR})`;
    gR.fillRect(0, y, 512, 1);
  }
  for (let s = 0; s < 55; s++) {
    const u1 = ((Math.sin(s * 17.3 + 0.9) * 31415.9) % 1 + 1) % 1;
    const u2 = ((Math.sin(s * 61.7 + 4.2) * 27182.8) % 1 + 1) % 1;
    const wLen = 28 + (s % 6) * 18;
    gB.fillStyle = s % 2 === 0 ? 'rgba(65,65,65,0.42)' : 'rgba(185,185,185,0.28)';
    gB.fillRect(u1 * 480, u2 * 512, wLen, 1.2);
    gR.fillStyle = 'rgba(46,46,46,0.34)';
    gR.fillRect(u1 * 480, u2 * 512, wLen, 1.2);
  }
  for (let i = 0; i < 64; i++) {
    const u1 = ((Math.sin(i * 41.3 + 2.1) * 29314.17) % 1 + 1) % 1;
    const u2 = ((Math.sin(i * 93.7 + 5.4) * 18423.91) % 1 + 1) % 1;
    const rad = 28 + (i % 5) * 16;
    const rg = gR.createRadialGradient(u1 * 512, u2 * 512, 2, u1 * 512, u2 * 512, rad);
    rg.addColorStop(0, i % 2 === 0 ? 'rgba(38,38,38,0.48)' : 'rgba(184,184,184,0.38)');
    rg.addColorStop(1, 'rgba(122,122,122,0)');
    gR.fillStyle = rg;
    gR.beginPath();
    gR.arc(u1 * 512, u2 * 512, rad, 0, Math.PI * 2);
    gR.fill();
  }

  const bumpTex = new THREE.CanvasTexture(cBump);
  const roughTex = new THREE.CanvasTexture(cRough);
  for (const tx of [bumpTex, roughTex]) {
    tx.wrapS = THREE.RepeatWrapping;
    tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set(4, 4);
  }
  return { bumpTex, roughTex };
}

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function smoothstep(e0, e1, x) {
  const k = clamp01((x - e0) / Math.max(1e-5, e1 - e0));
  return k * k * (3 - 2 * k);
}

function extrudeProfile(shape, depth, bevel = 0.012, segs = 3) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: segs,
    curveSegments: 16,
  });
}

function makePmagDotMatrixTextures() {
  const sz = 512;
  const cMap = document.createElement('canvas');
  cMap.width = sz; cMap.height = sz;
  const g = cMap.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = sz; cBump.height = sz;
  const gB = cBump.getContext('2d');

  g.fillStyle = '#1b1e23';
  g.fillRect(0, 0, sz, sz);
  gB.fillStyle = '#808080';
  gB.fillRect(0, 0, sz, sz);

  // Fine stipple polymer texture
  for (let i = 0; i < 4200; i++) {
    const u1 = ((Math.sin(i * 12.9898 + 0.7) * 43758.5453) % 1 + 1) % 1;
    const u2 = ((Math.sin(i * 78.233 + 1.9) * 19341.2317) % 1 + 1) % 1;
    const x = u1 * sz;
    const y = u2 * sz;
    g.fillStyle = i % 2 === 0 ? 'rgba(44,50,58,0.42)' : 'rgba(10,12,15,0.48)';
    g.fillRect(x, y, 2, 2);
    const bv = i % 2 === 0 ? 156 : 104;
    gB.fillStyle = `rgb(${bv},${bv},${bv})`;
    gB.fillRect(x, y, 2, 2);
  }

  // Magpul 4x5 recessed identification dot-matrix grid
  const cols = 4;
  const rows = 5;
  const startX = 128;
  const startY = 110;
  const stepX = 84;
  const stepY = 74;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = startX + c * stepX;
      const cy = startY + r * stepY;
      g.fillStyle = '#0d0f13';
      g.beginPath(); g.arc(cx, cy, 18, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#383e48';
      g.lineWidth = 3;
      g.stroke();

      gB.fillStyle = '#2a2a2a';
      gB.beginPath(); gB.arc(cx, cy, 18, 0, Math.PI * 2); gB.fill();
      gB.strokeStyle = '#b4b4b4';
      gB.lineWidth = 3;
      gB.stroke();
    }
  }

  const mapTex = new THREE.CanvasTexture(cMap);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = 4;
  const bumpTex = new THREE.CanvasTexture(cBump);
  bumpTex.anisotropy = 4;
  return { mapTex, bumpTex };
}

function makeCurvedMagSideShape(curveForward, y0 = 0.045, y1 = 0.825, halfLen = 0.83) {
  const s = new THREE.Shape();
  const dzAt = (y) => (y >= 0.44 ? 0 : curveForward * Math.pow(1 - y / 0.44, 1.65));
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const y = y0 + (y1 - y0) * (i / steps);
    const z = -halfLen + dzAt(y);
    if (i === 0) s.moveTo(z, y);
    else s.lineTo(z, y);
  }
  for (let i = steps; i >= 0; i--) {
    const y = y0 + (y1 - y0) * (i / steps);
    const z = halfLen + dzAt(y);
    s.lineTo(z, y);
  }
  s.closePath();
  return s;
}

export class ARLiveCycle3D {
  constructor(scene, optionsOrRoot = {}, legacyMagRig = null, legacyAudio = null) {
    this.scene = scene;

    // Support both Interface Contract 2 options object and legacy positional signature
    let opts = {};
    if (optionsOrRoot && !optionsOrRoot.isObject3D && (
      optionsOrRoot.bcgCadTemplate !== undefined ||
      optionsOrRoot.boreY !== undefined ||
      optionsOrRoot.centerZ !== undefined ||
      optionsOrRoot.onMagStateChange !== undefined
    )) {
      opts = optionsOrRoot;
    } else {
      opts = {
        bcgCadTemplate: optionsOrRoot,
        ep03MagRig: legacyMagRig,
        audio: legacyAudio,
      };
    }

    this.bcgCadTemplate = opts.bcgCadTemplate || null;
    this.boreY = Number.isFinite(opts.boreY) ? opts.boreY : 2.40;
    this.centerZ = Number.isFinite(opts.centerZ) ? opts.centerZ : 6.2;
    this.audio = opts.audio || null;
    this.onMagStateChange = typeof opts.onMagStateChange === 'function' ? opts.onMagStateChange : null;
    this.legacyMagRig = opts.ep03MagRig || null;

    this.group = new THREE.Group();
    this.group.name = 'ARLiveCycle3D_Rig';
    this.scene.add(this.group);

    this.cadParts = new Map();

    // State
    this.variant = 'speedtac'; // 'flat' | 'speedtac'
    this.carrierVariant = 'speedtac';
    this.finish = 'st3'; // 'st2' (Blacknitride) | 'st3' (NP3+)
    this.classroomDummyMode = false;
    this.mode = 'cycle'; // 'cycle' | 'mag_test' | 'cnc_cut' | 'parts_transfer' | 'idle'
    this.magId = 'usgi_30';
    this.roundCount = 30;
    this.xray = false;
    this.peelDepth = 0.0;
    this.phaseT = 0;
    this.cycleSpeed = 1.0;
    this.cyclePaused = false;

    this._manualCycleIdx = null;
    this._manualScrubFrac = 0.5;
    this._manualExactFrac = null; // Continuous 0..1 microsecond oscilloscope scrub!
    this._activeCycleFrac = 0.0;
    this._lastKin = null;
    this.shockwavesEnabled = true;
    this._manualPinProgress = null; // null = auto/seated, 0..1 = manual scrub
    this._manualCncProgress = null; // null = auto loop, 0..1 = manual CNC scrub
    this._manualExplodeProgress = null; // null = auto breathe, 0..1 = manual parts transfer scrub
    this._manualMagLift = null; // null = auto stroke, 0..1 = finger/mouse spring-push mag insertion!
    this._explodePhase = 0;
    this._explodeFrac = 0;
    this._normScale = 1.0;
    this._showcaseTime = null;      // null = interactive, 0..38s = deterministic 6-Act timeline
    this._showcaseSnapPending = false;

    this._cycleIdx = 0;
    this._cycleName = CYCLE_NAMES[0];
    this._fcgPinsSeated = true;
    this._seatingForceLbs = 18.6;
    this._magCompatStatus = MAG_DEFS.usgi_30.speedtacStatus;
    this._railDeployFrac = 0.0;
    this._magSwapFrac = 1.0;
    this._prevMagIdx = 1;
    this._curMagIdx = 1;
    this._magTestPhase = 0;
    this._lastClickBeep = false;
    this._lastFireBeat = false;
    this._lastEjectBeat = false;

    // Geometry constants at normalized 18x showcase scale
    this.boltFaceZ = this.centerZ + 1.45; // 7.65m when centerZ = 6.2
    this.magZ = this.centerZ + 0.38;      // 6.58m (round spans 6.07..7.09)
    this.maxStroke = 1.68;                // bolt face rear = 5.97m (clears 6.07 case head)
    this._carbineGasPortOffsetZ = 2.30;   // 7.4 in forward of bolt face
    this._midGasPortOffsetZ = 2.92;       // 9.4 in forward of bolt face (9.4 / 7.4 * 2.30)
    this._activeBenchStats = evaluateBuildStats();
    this._shoeCurvedMeshes = [];
    this._shoeFlatMeshes = [];
    this._foldedBuisMeshes = [];
    this._staticBarrelGasMeshes = [];
    this._cycleTwinSlidingPucks = [];
    this._legacyHammerMeshes = [];
    this._legacyTriggerMeshes = [];
    this._legacyOuterShellObjects = [];
    this.pbrLoaded = false;
    this.pbrChassisRoot = null;
    this.pbrNodes = null;
    this.pbrTelemetry = null;

    this.carrierPivot = null;
    this.boltSpinPivot = null;
    this.carrierShellMeshes = [];
    this.receiverShellMeshes = [];
    this.originalShellMats = new Map();
    this.xrayShellMat = null;

    this.flatBlockPlate = null;
    this.flatCenterBar = null;
    this.stockStripL = null;
    this.stockStripR = null;
    this.twinPocketGroup = null;
    this.pocketUnitL = null;
    this.pocketUnitR = null;
    this.cncWorkLight = null;
    this._magLocalZ = 0;
    this._underY = -0.215;
    this.feedRoundProxy = null;
    this.chamberRoundProxy = null;
    this.doubleFeedRoundA = null;
    this.doubleFeedRoundB = null;
    this.boltOverBaseRound = null;
    this.ejectedBrassMesh = null;
    this.bufferWeightMesh = null;
    this.bufferSpringMesh = null;
    this.magCatchBar = null;
    this.magCatchShortfallIndicator = null;

    this.hammerPivot = null;
    this.triggerPivot = null;
    this.disconnectorHook = null;
    this.selectorDrum = null;
    this.hammerPinMesh = null;
    this.triggerPinMesh = null;
    this.antiWalkClipL = null;
    this.antiWalkClipR = null;
    this.cotterPinMesh = null;
    this.cotterPinBaseLocal = null;
    this.camPinMesh = null;
    this.camPinBaseLocal = null;
    this.extractorMesh = null;
    this.ejectorMesh = null;
    this.firingPinMesh = null;
    this.firingPinBaseLocal = null;
    this.extractorPivot = null;
    this.boltRingMeshes = [];
    this.boltRingPivots = [];
    this.carrierFinishMats = [];
    this.explodeDatumGroup = null;

    this.magRailGroup = null;
    this.magElevatorGroup = null;
    this.magUnits = new Map(); // magId -> { group, rounds, follower, spring, baseX }
    this.bindRing = null;
    this.latchHalo = null;
    this.reliefLaserLine = null;

    this.cncCutterRig = null;
    this.endMillFlute = null;
    this.cutSparkPoints = null;
    this.cutSparkBase = [];
    this.swarfChips = [];

    this._initRig();
  }

  _initRig() {
    const { bumpTex: steelBumpTex, roughTex: steelRoughTex } = makeMachinedSteelTextures();
    const texLoader = new THREE.TextureLoader();
    const cncNormalTex = texLoader.load('./assets/textures/cnc_machined_normal.png');
    const cncRoughTex = texLoader.load('./assets/textures/cnc_machined_roughness.png');
    for (const tx of [cncNormalTex, cncRoughTex]) {
      tx.wrapS = THREE.RepeatWrapping;
      tx.wrapT = THREE.RepeatWrapping;
      tx.repeat.set(5, 5);
      tx.anisotropy = 8;
    }
    this._cncNormalTex = cncNormalTex;
    this._cncRoughTex = cncRoughTex;

    this.ballistics = createEngravedCartridgeAssets();
    this._origBrassProps = {
      colorHex: this.ballistics.brassMat.color.getHex(),
      roughness: this.ballistics.brassMat.roughness,
      metalness: this.ballistics.brassMat.metalness,
      map: this.ballistics.brassMat.map || null,
      bumpMap: this.ballistics.brassMat.bumpMap || null,
    };
    this._origCopperProps = {
      colorHex: this.ballistics.copperMat.color.getHex(),
      roughness: this.ballistics.copperMat.roughness,
      metalness: this.ballistics.copperMat.metalness,
      map: this.ballistics.copperMat.map || null,
      bumpMap: this.ballistics.copperMat.bumpMap || null,
    };

    this.steelMat = new THREE.MeshStandardMaterial({
      color: 0xa4acb6,
      bumpMap: steelBumpTex,
      bumpScale: 0.024,
      roughnessMap: steelRoughTex,
      roughness: 0.52,
      metalness: 0.86,
      envMapIntensity: 1.25,
    });
    this.darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: 0x262c36,
      bumpMap: steelBumpTex,
      bumpScale: 0.018,
      roughnessMap: steelRoughTex,
      roughness: 0.44,
      metalness: 0.68,
      envMapIntensity: 1.35,
    });
    this.gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x2a303b,
      bumpMap: steelBumpTex,
      bumpScale: 0.020,
      roughness: 0.38,
      metalness: 0.84,
      envMapIntensity: 1.35,
    });
    this.chromeRampMat = new THREE.MeshStandardMaterial({
      color: 0x8e98a8,
      roughness: 0.38,
      metalness: 0.88,
      envMapIntensity: 1.05,
    });
    this.xrayShellMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b495e,
      metalness: 0.85,
      roughness: 0.18,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.peelReceiverMat = new THREE.MeshPhysicalMaterial({
      color: 0x475973,
      metalness: 0.78,
      roughness: 0.14,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.peelCarrierMat = new THREE.MeshPhysicalMaterial({
      color: 0x7c8ea6,
      metalness: 0.88,
      roughness: 0.14,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this._buildBCGFromTemplate(steelBumpTex, steelRoughTex);
    this._buildCutawayUpperAndBarrel();
    this._buildCutawayBufferTube();
    this._buildCutawayLowerAndFCG(steelBumpTex);
    this._buildMagIndexingRailAndMags();
    this._buildBallisticProxies();
    this._buildCncCutterAndSwarf();
    this._buildStudioAccents();
    this._loadSculptedMagwellKit();
    this._buildTacticalScopeHandguardAndEtches();
    this._loadPbrModularM4Kit();

    this.setVariant('speedtac');
    this.setFinish('st3');
    this.setMagazine('usgi_30');
  }

  _buildBCGFromTemplate(steelBumpTex, steelRoughTex) {
    this.carrierPivot = new THREE.Group();
    this.carrierPivot.name = 'ARLiveCycle_CarrierPivot';
    this.carrierPivot.position.set(0, this.boreY, this.boltFaceZ);
    this.carrierPivot.userData.basePos = this.carrierPivot.position.clone();
    this.group.add(this.carrierPivot);

    this.boltSpinPivot = new THREE.Group();
    this.boltSpinPivot.name = 'ARLiveCycle_BoltSpinPivot';
    this.carrierPivot.add(this.boltSpinPivot);

    const carrierNames = [
      'SM_M4_Bolt_Carrier',
      'SM_M4_Bolt_Carrier_Key',
      'SM_M4_Bolt_Carrier_Retaining_Pin',
      'SM_M4_Firing_Pin',
      'SM_M4_BoltCarrier_Bolt_001',
      'SM_M4_BoltCarrier_Bolt_002',
    ];
    const boltNames = [
      'SM_M4_Bolt',
      'SM_M4_Bolt_Cam_Pin',
      'SM_BoltRing_001',
      'SM_BoltRing_002',
      'SM_BoltRing_003',
      'SM_M4_Bolt_Extractor',
      'SM_M4_Extractor_Pin',
      'SM_Extractor_Buffer',
      'SM_ExtractorSpring',
      'SM_M4_Bolt_Ejector',
      'SM_M4_Bolt_Ejector_Spring',
      'SM_M4_Ejector_Spring_Pin',
    ];

    const cncTargets = new Set([
      'SM_M4_Bolt_Carrier',
      'SM_M4_Bolt',
      'SM_M4_Bolt_Carrier_Key',
      'SM_M4_Bolt_Extractor',
    ]);
    const applyCncWear = (mesh) => {
      // Build a clean horological MeshPhysicalMaterial WITHOUT the GLB's dark phosphate albedo map
      // so ST3 NP3+ gleams true electroless nickel-PTFE silver and ST2 renders velvet Blacknitride+!
      const cleanMat = new THREE.MeshPhysicalMaterial({
        color: 0xe6edf5,
        normalMap: this._cncNormalTex || null,
        normalScale: new THREE.Vector2(0.06, 0.06),
        roughnessMap: this._cncRoughTex || steelRoughTex,
        roughness: 0.31,
        metalness: 0.80,
        clearcoat: 0.18,
        clearcoatRoughness: 0.36,
        envMapIntensity: 2.15,
      });
      mesh.material = cleanMat;
    };

    const bcgClone = this.bcgCadTemplate ? this.bcgCadTemplate.clone(true) : null;
    if (bcgClone) {
      bcgClone.updateMatrixWorld(true);
      const findMesh = (exact) => {
        let found = null;
        bcgClone.traverse((o) => {
          if (!found && o.name === exact) found = o;
        });
        return found;
      };

      const carrierMesh = findMesh('SM_M4_Bolt_Carrier');
      const boltMesh = findMesh('SM_M4_Bolt');

      if (carrierMesh && boltMesh) {
        const carrierBox = new THREE.Box3().setFromObject(carrierMesh);
        const boltBox = new THREE.Box3().setFromObject(boltMesh);
        const rawCarrierLen = Math.max(0.1, carrierBox.max.z - carrierBox.min.z);
        const normScale = 3.05 / rawCarrierLen; // normalize to 18x real-life (~3.05m carrier)
        this._normScale = normScale;
        const boltCenterRaw = boltBox.getCenter(new THREE.Vector3());
        const boltFrontZRaw = boltBox.max.z;

        const carrierScaleRoot = new THREE.Group();
        carrierScaleRoot.name = 'BCG_CarrierScaleRoot';
        carrierScaleRoot.scale.setScalar(normScale);
        carrierScaleRoot.position.set(
          -boltCenterRaw.x * normScale,
          -boltCenterRaw.y * normScale,
          -boltFrontZRaw * normScale
        );
        this.carrierPivot.add(carrierScaleRoot);

        const boltScaleRoot = new THREE.Group();
        boltScaleRoot.name = 'BCG_BoltScaleRoot';
        boltScaleRoot.scale.setScalar(normScale);
        boltScaleRoot.position.copy(carrierScaleRoot.position);
        this.carrierScaleRoot = carrierScaleRoot;
        this.boltScaleRoot = boltScaleRoot;

        // Flatten BCG meshes directly under bcgClone, then .add() into normalized scaleRoots
        bcgClone.updateMatrixWorld(true);

        const darkRollPinMat = new THREE.MeshStandardMaterial({ color: 0x2b2d30, metalness: 0.82, roughness: 0.44 });

        for (const nm of carrierNames) {
          const m = findMesh(nm);
          if (!m) continue;
          if (m.parent !== bcgClone) bcgClone.attach(m);
          carrierScaleRoot.add(m);
          this.cadParts.set(nm, m);
          if (cncTargets.has(nm)) applyCncWear(m);
          if (nm === 'SM_M4_Bolt_Carrier') {
            this.carrierShellMeshes.push(m);
            this.originalShellMats.set(m, m.material);
          }
          if (nm === 'SM_M4_Bolt_Carrier' || nm === 'SM_M4_Bolt_Carrier_Key') {
            if (m.material && !this.carrierFinishMats.includes(m.material)) {
              this.carrierFinishMats.push(m.material);
            }
          }
        }
        for (const nm of boltNames) {
          const m = findMesh(nm);
          if (!m) continue;
          if (m.parent !== bcgClone) bcgClone.attach(m);
          boltScaleRoot.add(m);
          this.cadParts.set(nm, m);
          if (cncTargets.has(nm)) applyCncWear(m);
          if (nm === 'SM_M4_Ejector_Spring_Pin' || nm === 'SM_M4_Extractor_Pin') {
            m.material = darkRollPinMat;
          }
        }

        this.extractorMesh = this.cadParts.get('SM_M4_Bolt_Extractor') || null;
        this.ejectorMesh = this.cadParts.get('SM_M4_Bolt_Ejector') || null;
        this.firingPinMesh = this.cadParts.get('SM_M4_Firing_Pin') || null;
        if (this.firingPinMesh) {
          this.firingPinBaseLocal = this.firingPinMesh.position.clone();
        }
        this.camPinMesh = this.cadParts.get('SM_M4_Bolt_Cam_Pin') || null;
        if (this.camPinMesh) {
          this.camPinBaseLocal = this.camPinMesh.position.clone();
        }
        this.cotterPinMesh = this.cadParts.get('SM_M4_Bolt_Carrier_Retaining_Pin') || null;
        if (this.cotterPinMesh) {
          this.cotterPinBaseLocal = this.cotterPinMesh.position.clone();
          // High-visibility titanium nitride gold accent on cotter pin head for pin-insertion readability
          this.cotterPinMesh.material = new THREE.MeshStandardMaterial({
            color: 0xeab308,
            metalness: 0.90,
            roughness: 0.30,
          });
        }
        this.boltRingMeshes = ['SM_BoltRing_001', 'SM_BoltRing_002', 'SM_BoltRing_003']
          .map((nm) => this.cadParts.get(nm))
          .filter(Boolean);

        // Wrap extractor & gas rings in centered pivots in boltScaleRoot local space
        // so +90 deg X GLB mesh orientation / ~19.4-unit off-origin vertices never swing off-axis
        this.carrierPivot.updateMatrixWorld(true);
        if (this.extractorMesh) {
          const extPinMesh = this.cadParts.get('SM_M4_Extractor_Pin');
          const pinWorldCen = new THREE.Box3()
            .setFromObject(extPinMesh || this.extractorMesh)
            .getCenter(new THREE.Vector3());
          const pinLocal = boltScaleRoot.worldToLocal(pinWorldCen.clone());
          this.extractorPivot = new THREE.Group();
          this.extractorPivot.name = 'BCG_ExtractorPivot';
          this.extractorPivot.position.copy(pinLocal);
          boltScaleRoot.add(this.extractorPivot);
          this.extractorPivot.updateMatrixWorld(true);
          this.extractorPivot.attach(this.extractorMesh);
        }

        this.boltRingPivots = [];
        for (let ri = 0; ri < this.boltRingMeshes.length; ri++) {
          const rm = this.boltRingMeshes[ri];
          const rWorldCen = new THREE.Box3().setFromObject(rm).getCenter(new THREE.Vector3());
          const rCenLocal = boltScaleRoot.worldToLocal(rWorldCen.clone());
          const ringPivot = new THREE.Group();
          ringPivot.name = `BCG_BoltRingPivot_00${ri + 1}`;
          ringPivot.position.set(boltCenterRaw.x, boltCenterRaw.y, rCenLocal.z);
          boltScaleRoot.add(ringPivot);
          ringPivot.updateMatrixWorld(true);
          ringPivot.attach(rm);
          this.boltRingPivots.push(ringPivot);
        }
      }
    }

    // Fallback procedural BCG carrier if template omitted (safety net)
    if (this.carrierShellMeshes.length === 0) {
      const fbCarrier = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 3.05, 24), this.steelMat);
      fbCarrier.rotation.x = Math.PI * 0.5;
      fbCarrier.position.z = -1.75;
      this.carrierPivot.add(fbCarrier);
      this.carrierShellMeshes.push(fbCarrier);
      this.originalShellMats.set(fbCarrier, fbCarrier.material);
      this.cadParts.set('SM_M4_Bolt_Carrier', fbCarrier);

      const fbBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.15, 20), this.steelMat);
      fbBolt.rotation.x = Math.PI * 0.5;
      fbBolt.position.z = -0.57;
      this.boltSpinPivot.add(fbBolt);
      this.cadParts.set('SM_M4_Bolt', fbBolt);
    }

    // Carrier Underside Variants (Fused flush into carrier steel so it reads as part of the carrier body, never a separate floating bar!):
    // 1) Standard Flat Carrier Underside (blocks 30th round on a closed bolt)
    const magLocalZ = this.magZ - this.boltFaceZ; // ~ -1.07
    const underY = -0.198;
    this._magLocalZ = magLocalZ;
    this._underY = underY;

    this.flatBlockPlate = new THREE.Group();
    this.flatBlockPlate.name = 'BCG_StandardFlatUnderside';
    const flatMat = new THREE.MeshStandardMaterial({
      color: 0xc2ccd8,
      normalMap: this._cncNormalTex || null,
      normalScale: new THREE.Vector2(0.30, 0.30),
      roughnessMap: this._cncRoughTex || steelRoughTex,
      metalness: 0.92,
      roughness: 0.28,
      envMapIntensity: 1.80,
    });
    this.carrierFinishMats.push(flatMat);

    // Contoured flush carrier bottom chord (seamless continuation of SM_M4_Bolt_Carrier)
    const flatShape = new THREE.Shape();
    flatShape.moveTo(-0.142, underY - 0.012);
    flatShape.lineTo(0.142, underY - 0.012);
    flatShape.lineTo(0.168, underY + 0.012);
    flatShape.lineTo(0.158, underY + 0.042);
    flatShape.lineTo(-0.158, underY + 0.042);
    flatShape.lineTo(-0.168, underY + 0.012);
    flatShape.closePath();
    const flatCenterGeo = extrudeProfile(flatShape, 1.08, 0.008, 3);
    flatCenterGeo.translate(0, 0, -0.54);
    this.flatCenterBar = new THREE.Mesh(flatCenterGeo, flatMat);
    this.flatCenterBar.position.set(0, 0, magLocalZ);
    this.flatBlockPlate.add(this.flatCenterBar);

    // Removable L/R stock strips used during Act 4 progressive CNC pocket reveal
    const makeStockStrip = (sx) => {
      const grp = new THREE.Group();
      const sShape = new THREE.Shape();
      sShape.moveTo(-0.054, underY - 0.011);
      sShape.lineTo(0.054, underY - 0.011);
      sShape.lineTo(0.056, underY + 0.036);
      sShape.lineTo(-0.056, underY + 0.036);
      sShape.closePath();
      const geo = extrudeProfile(sShape, 1.02, 0.006, 2);
      geo.translate(0, 0, -0.51);
      const m = new THREE.Mesh(geo, flatMat);
      grp.add(m);
      grp.position.set(sx * 0.088, 0, magLocalZ);
      grp.visible = false;
      return grp;
    };
    this.stockStripL = makeStockStrip(-1);
    this.stockStripR = makeStockStrip(1);
    this.flatBlockPlate.add(this.stockStripL, this.stockStripR);
    this.carrierPivot.add(this.flatBlockPlate);

    // 2) Speed-Tac Dual-Relief (True recessed twin relief pockets along L/R underside rails · zero dimensions printed)
    this.twinPocketGroup = new THREE.Group();
    this.twinPocketGroup.name = 'BCG_SpeedTacTwinReliefPockets';
    const pocketFloorMat = new THREE.MeshStandardMaterial({
      color: 0x1e242c,
      roughness: 0.24,
      metalness: 0.94,
    });
    const chamferGoldMat = new THREE.MeshStandardMaterial({
      color: 0xd9a848,
      emissive: 0x784b0a,
      emissiveIntensity: 0.18,
      roughness: 0.30,
      metalness: 0.88,
    });

    // Center guide rib between twin relief pockets
    const ribShape = new THREE.Shape();
    ribShape.moveTo(-0.018, underY - 0.012);
    ribShape.lineTo(0.018, underY - 0.012);
    ribShape.lineTo(0.022, underY + 0.040);
    ribShape.lineTo(-0.022, underY + 0.040);
    ribShape.closePath();
    const ribGeo = extrudeProfile(ribShape, 1.08, 0.006, 2);
    ribGeo.translate(0, 0, -0.54);
    const centerGuideRib = new THREE.Mesh(ribGeo, flatMat);
    centerGuideRib.position.set(0, 0, magLocalZ);
    this.twinPocketGroup.add(centerGuideRib);

    const buildPocketUnit = (sx) => {
      const unit = new THREE.Group();
      unit.position.set(0, 0, magLocalZ);

      const ceilShape = new THREE.Shape();
      ceilShape.moveTo(sx * 0.030, underY + 0.038);
      ceilShape.lineTo(sx * 0.146, underY + 0.038);
      ceilShape.lineTo(sx * 0.152, underY + 0.054);
      ceilShape.lineTo(sx * 0.024, underY + 0.054);
      ceilShape.closePath();
      const ceilGeo = extrudeProfile(ceilShape, 1.02, 0.005, 2);
      ceilGeo.translate(0, 0, -0.51);
      const ceilMesh = new THREE.Mesh(ceilGeo, pocketFloorMat);
      ceilMesh.name = 'PocketCeiling';
      unit.add(ceilMesh);

      const outerShape = new THREE.Shape();
      outerShape.moveTo(sx * 0.140, underY + 0.002);
      outerShape.lineTo(sx * 0.160, underY + 0.006);
      outerShape.lineTo(sx * 0.166, underY + 0.048);
      outerShape.lineTo(sx * 0.142, underY + 0.048);
      outerShape.closePath();
      const outerGeo = extrudeProfile(outerShape, 1.02, 0.005, 2);
      outerGeo.translate(0, 0, -0.51);
      unit.add(new THREE.Mesh(outerGeo, chamferGoldMat));

      const innerShape = new THREE.Shape();
      innerShape.moveTo(sx * 0.022, underY + 0.002);
      innerShape.lineTo(sx * 0.036, underY + 0.002);
      innerShape.lineTo(sx * 0.036, underY + 0.048);
      innerShape.lineTo(sx * 0.020, underY + 0.048);
      innerShape.closePath();
      const innerGeo = extrudeProfile(innerShape, 1.02, 0.004, 2);
      innerGeo.translate(0, 0, -0.51);
      unit.add(new THREE.Mesh(innerGeo, chamferGoldMat));

      const capGeo = new THREE.CylinderGeometry(0.056, 0.060, 0.044, 16);
      for (const sz of [-0.51, 0.51]) {
        const cap = new THREE.Mesh(capGeo, chamferGoldMat);
        cap.position.set(sx * 0.088, underY + 0.024, sz);
        unit.add(cap);
      }
      return unit;
    };

    this.pocketUnitL = buildPocketUnit(-1);
    this.pocketUnitR = buildPocketUnit(1);
    this.twinPocketGroup.add(this.pocketUnitL, this.pocketUnitR);
    this.carrierPivot.add(this.twinPocketGroup);

    // Load smooth-filleted Blender 5.3 sculpted concave dual-relief pockets & center spine (.glb)
    new GLTFLoader().load(
      './assets/models/speedtac_sculpted_relief_v2.glb?v=20261203d',
      (gltf) => {
        if (!gltf?.scene || !this.twinPocketGroup) return;
        const scRoot = gltf.scene;
        scRoot.name = 'Blender_SculptedDualReliefV2';
        let scLeft = null;
        let scRight = null;
        let scSpine = null;
        scRoot.traverse((node) => {
          if (!node.isMesh) return;
          node.castShadow = true;
          node.receiveShadow = true;
          if (node.name.includes('CenterGuideRib')) {
            node.material = flatMat;
            scSpine = node;
          } else if (node.name.includes('DualReliefPocket_Left')) {
            scLeft = node;
          } else if (node.name.includes('DualReliefPocket_Right')) {
            scRight = node;
          }
        });
        if (scLeft && scRight) {
          // Detach and promote sculpted concave pockets so live CNC cut scaling animates them!
          if (this.pocketUnitL) this.pocketUnitL.visible = false;
          if (this.pocketUnitR) this.pocketUnitR.visible = false;
          centerGuideRib.visible = false;

          const wrapL = new THREE.Group();
          wrapL.name = 'SculptedPocketUnit_L';
          wrapL.position.set(0, 0, magLocalZ);
          wrapL.add(scLeft);

          const wrapR = new THREE.Group();
          wrapR.name = 'SculptedPocketUnit_R';
          wrapR.position.set(0, 0, magLocalZ);
          wrapR.add(scRight);

          this.pocketUnitL = wrapL;
          this.pocketUnitR = wrapR;
          this.twinPocketGroup.add(wrapL, wrapR);
          if (scSpine) {
            scSpine.position.z += magLocalZ;
            this.twinPocketGroup.add(scSpine);
          }
        } else {
          scRoot.position.set(0, 0, magLocalZ);
          centerGuideRib.visible = false;
          this.twinPocketGroup.add(scRoot);
        }
      },
      undefined,
      () => { /* keep procedural fallback if offline */ }
    );

    // Fiber-laser engraved carrier flank patent marking plates on BOTH right (-X) and left (+X) flanks (zero dimensions!)
    const etchCanvas = document.createElement('canvas');
    etchCanvas.width = 1024; etchCanvas.height = 192;
    const ec = etchCanvas.getContext('2d');
    ec.fillStyle = '#0b0f17';
    ec.fillRect(0, 0, 1024, 192);
    ec.strokeStyle = '#f4c45a';
    ec.lineWidth = 6;
    ec.strokeRect(6, 6, 1012, 180);
    ec.fillStyle = '#f4c45a';
    ec.font = '800 42px ui-monospace, SFMono-Regular, Menlo, monospace';
    ec.textAlign = 'center';
    ec.textBaseline = 'middle';
    ec.fillText('SPEED-TAC · U.S. PAT. 11,204,208 B1', 512, 68);
    ec.fillStyle = '#e2e8f0';
    ec.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
    ec.fillText('PATENTED DUAL-RELIEF BOLT CARRIER', 512, 130);
    const etchTex = new THREE.CanvasTexture(etchCanvas);
    etchTex.colorSpace = THREE.SRGBColorSpace;
    const etchMat = new THREE.MeshStandardMaterial({
      map: etchTex,
      emissiveMap: etchTex,
      emissive: 0xf4c45a,
      emissiveIntensity: 0.30,
      transparent: false,
      roughness: 0.68,
      metalness: 0.18,
    });
    const etchPlaneRight = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.23), etchMat);
    etchPlaneRight.rotation.y = -Math.PI * 0.5;
    etchPlaneRight.position.set(-0.228, 0.04, -1.35);
    const etchPlaneLeft = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.28), etchMat);
    etchPlaneLeft.rotation.y = Math.PI * 0.5;
    etchPlaneLeft.position.set(0.228, 0.04, -1.35);
    this.carrierEtchMat = etchMat;
    this.etchPlaneRight = etchPlaneRight;
    this.etchPlaneLeft = etchPlaneLeft;
    this.carrierPivot.add(etchPlaneRight, etchPlaneLeft);

    // 3D Datum Guide Lines & Labels for "Transfer Your Own Parts" Exploded Assembly View
    this.explodeDatumGroup = new THREE.Group();
    this.explodeDatumGroup.name = 'BCG_ExplodeDatumGuides';
    this.explodeDatumGroup.visible = false;
    const datumCyanMat = new THREE.LineBasicMaterial({ color: 0x38d6f5, transparent: true, opacity: 0.85 });
    const datumAmberMat = new THREE.LineBasicMaterial({ color: 0xf4c45a, transparent: true, opacity: 0.85 });
    const addDatumLine = (p0, p1, mat) => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...p0), new THREE.Vector3(...p1)]);
      this.explodeDatumGroup.add(new THREE.Line(g, mat));
    };
    // +Z Bolt + Gas Rings axis, +Y Cam Pin axis, -Z Firing Pin axis, -X Retaining Pin axis
    addDatumLine([0, 0, -0.35], [0, 0, 1.35], datumCyanMat);
    addDatumLine([0, 0.14, -0.58], [0, 0.86, -0.58], datumAmberMat);
    addDatumLine([0, 0, -2.55], [0, 0, -4.15], datumCyanMat);
    addDatumLine([-0.16, 0.05, -1.52], [-1.05, 0.05, -1.52], datumAmberMat);

    const makeTransferSprite = (title, sub, hexBorder = '#38d6f5') => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = 'rgba(8, 12, 20, 0.90)';
      g.strokeStyle = hexBorder;
      g.lineWidth = 4;
      g.beginPath();
      g.roundRect(6, 10, 500, 108, 16);
      g.fill();
      g.stroke();
      g.fillStyle = hexBorder;
      g.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.fillText(title, 24, 48);
      g.fillStyle = '#f1f5f9';
      g.font = '600 20px -apple-system, BlinkMacSystemFont, sans-serif';
      g.fillText(sub, 24, 86);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sp.scale.set(0.95, 0.24, 1);
      return sp;
    };
    const spCarrier = makeTransferSprite('INCLUDED IN BOX', 'Stripped Speed-Tac Carrier + Staked Key', '#f4c45a');
    spCarrier.position.set(0, 0.44, -1.52);
    const spBolt = makeTransferSprite('TRANSFER YOUR PART', '7-Lug Bolt, Extractor & Gas Rings', '#38d6f5');
    spBolt.position.set(0, 0.34, 0.58);
    const spCam = makeTransferSprite('TRANSFER YOUR PART', 'Cam Pin (Drops Into Helical Slot)', '#38d6f5');
    spCam.position.set(0, 0.66, -0.58);
    const spFp = makeTransferSprite('TRANSFER YOUR PARTS', 'Firing Pin + Retaining Cotter Pin', '#38d6f5');
    spFp.position.set(-0.10, 0.34, -2.58);
    this.explodeDatumGroup.add(spCarrier, spBolt, spCam, spFp);
    this.carrierPivot.add(this.explodeDatumGroup);
  }

  _buildCutawayUpperAndBarrel() {
    const upperGroup = new THREE.Group();
    upperGroup.name = 'AR15_CutawayUpperReceiver';
    this.group.add(upperGroup);
    this.cadParts.set('AR15_CutawayUpperReceiver', upperGroup);

    const addShell = (mesh, name) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (name) {
        mesh.name = name;
        this.cadParts.set(name, mesh);
      }
      this.receiverShellMeshes.push(mesh);
      this.originalShellMats.set(mesh, mesh.material);
      upperGroup.add(mesh);
      return mesh;
    };

    // TRUE RIGHT-HANDED AR-15 ORIENTATION (Muzzle = +Z, Buttstock = -Z, Up = +Y):
    //   +X = Shooter's LEFT side (solid closed forged wall, bolt catch paddle, zero left-hand ejection port!)
    //   -X = Shooter's RIGHT side (ejection port, open dust cover, swept brass deflector, forward assist & cutaway window!)
    const upperSolidLeftProfile = () => {
      const s = new THREE.Shape();
      s.moveTo(-0.238, 0.32);
      s.lineTo(-0.238, 0.39);
      s.lineTo(-0.115, 0.465);
      s.lineTo(0.115, 0.465);
      s.lineTo(0.285, 0.36);
      s.lineTo(0.295, -0.26);
      s.lineTo(0.220, -0.26);
      for (let i = 0; i <= 10; i++) {
        const ang = -Math.PI * 0.35 + (i / 10) * Math.PI * 0.85;
        s.lineTo(Math.cos(ang) * 0.238, Math.sin(ang) * 0.238);
      }
      s.quadraticCurveTo(-0.12, 0.29, -0.238, 0.32);
      s.closePath();
      return s;
    };

    const procUpperGroup = new THREE.Group();
    procUpperGroup.name = 'AR15_ProceduralUpperFallback';
    upperGroup.add(procUpperGroup);
    this._legacyOuterShellObjects.push(procUpperGroup);

    const addProcUpperShell = (mesh, name) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (name) {
        mesh.name = name;
        this.cadParts.set(name, mesh);
      }
      this.receiverShellMeshes.push(mesh);
      this.originalShellMats.set(mesh, mesh.material);
      procUpperGroup.add(mesh);
      return mesh;
    };

    // Continuous solid forged Left (+X) wall & arched Picatinny spine across entire upper receiver!
    const fullUpperGeo = extrudeProfile(upperSolidLeftProfile(), 3.46, 0.014, 3);
    fullUpperGeo.translate(0, this.boreY, this.boltFaceZ - 3.44);
    addProcUpperShell(new THREE.Mesh(fullUpperGeo, this.darkAnodizedMat), 'UpperReceiver_LeftForgedShell');

    // Right-Side (-X) Cam-Pin Relief Track L-Rail
    const camShape = new THREE.Shape();
    camShape.moveTo(-0.275, 0.30);
    camShape.lineTo(-0.205, 0.30);
    camShape.lineTo(-0.205, 0.38);
    camShape.lineTo(-0.260, 0.39);
    camShape.closePath();
    const camGeo = extrudeProfile(camShape, 3.40, 0.008, 2);
    camGeo.translate(0, this.boreY, this.boltFaceZ - 3.42);
    addProcUpperShell(new THREE.Mesh(camGeo, this.gunmetalMat), 'UpperReceiver_CamTrackRail');

    // Open Hinged Spring-Loaded Dust Cover folded neatly down on Right (-X) side below ejection port!
    const dustCover = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 1.36), this.gunmetalMat);
    dustCover.position.set(-0.275, this.boreY - 0.22, this.boltFaceZ - 0.98);
    dustCover.rotation.z = 0.14;
    addProcUpperShell(dustCover, 'UpperReceiver_DustCover');
    const hingeRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.48, 12), this.chromeRampMat);
    hingeRod.rotation.x = Math.PI * 0.5;
    hingeRod.position.set(-0.265, this.boreY - 0.14, this.boltFaceZ - 0.98);
    procUpperGroup.add(hingeRod);

    // Swept 35-deg Brass Deflector Wedge behind ejection port on RIGHT (-X) side!
    const deflShape = new THREE.Shape();
    deflShape.moveTo(-0.24, 0.0);
    deflShape.lineTo(-0.44, 0.02);
    deflShape.lineTo(-0.31, 0.22);
    deflShape.lineTo(-0.24, 0.20);
    deflShape.closePath();
    const deflGeo = extrudeProfile(deflShape, 0.24, 0.012, 3);
    deflGeo.rotateX(Math.PI * 0.5);
    deflGeo.translate(0, this.boreY + 0.14, this.boltFaceZ - 2.38);
    addProcUpperShell(new THREE.Mesh(deflGeo, this.darkAnodizedMat), 'UpperReceiver_BrassDeflector');

    // Angled Forward Assist Housing & Plunger behind Brass Deflector on RIGHT (-X) side!
    const faGroup = new THREE.Group();
    faGroup.position.set(-0.30, this.boreY + 0.02, this.boltFaceZ - 2.78);
    faGroup.rotation.y = 0.26;
    const faBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.34, 18), this.darkAnodizedMat);
    faBoss.rotation.x = Math.PI * 0.5;
    const faButton = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.12, 18), this.gunmetalMat);
    faButton.rotation.x = Math.PI * 0.5;
    faButton.position.z = -0.20;
    faGroup.add(faBoss, faButton);
    procUpperGroup.add(faGroup);

    // Left-Side (+X) Bolt Catch Paddle
    const boltCatchPaddle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.14), this.gunmetalMat);
    boltCatchPaddle.position.set(0.285, this.boreY - 0.14, this.boltFaceZ - 1.52);
    upperGroup.add(boltCatchPaddle);

    // Ergonomic Charging Handle T-Latch at rear of upper receiver
    const chShape = new THREE.Shape();
    chShape.moveTo(-0.27, 0.08);
    chShape.lineTo(0.27, 0.08);
    chShape.lineTo(0.25, -0.06);
    chShape.lineTo(0.08, -0.08);
    chShape.lineTo(0.06, -0.22);
    chShape.lineTo(-0.06, -0.22);
    chShape.lineTo(-0.08, -0.08);
    chShape.lineTo(-0.25, -0.06);
    chShape.closePath();
    const chGeo = extrudeProfile(chShape, 0.075, 0.008, 2);
    chGeo.rotateX(Math.PI * 0.5);
    chGeo.translate(0, this.boreY + 0.38, this.boltFaceZ - 3.52);
    procUpperGroup.add(new THREE.Mesh(chGeo, this.gunmetalMat));

    // True 45-deg Dovetail MIL-STD-1913 Picatinny Top Rail (Base + 12 beveled cross-lugs)
    const picBaseShape = new THREE.Shape();
    picBaseShape.moveTo(-0.11, 0.465);
    picBaseShape.lineTo(0.11, 0.465);
    picBaseShape.lineTo(0.165, 0.520);
    picBaseShape.lineTo(-0.165, 0.520);
    picBaseShape.closePath();
    const picBaseGeo = extrudeProfile(picBaseShape, 3.32, 0.008, 2);
    picBaseGeo.translate(0, this.boreY, this.boltFaceZ - 3.36);
    addProcUpperShell(new THREE.Mesh(picBaseGeo, this.darkAnodizedMat), 'UpperReceiver_PicatinnyBase');

    const picLugShape = new THREE.Shape();
    picLugShape.moveTo(-0.145, 0.515);
    picLugShape.lineTo(0.145, 0.515);
    picLugShape.lineTo(0.195, 0.552);
    picLugShape.lineTo(0.135, 0.598);
    picLugShape.lineTo(-0.135, 0.598);
    picLugShape.lineTo(-0.195, 0.552);
    picLugShape.closePath();
    const picLugGeo = extrudeProfile(picLugShape, 0.145, 0.006, 2);
    picLugGeo.translate(0, this.boreY, -0.0725);
    for (let i = 0; i < 12; i++) {
      const lug = new THREE.Mesh(picLugGeo, this.darkAnodizedMat);
      lug.position.z = (this.boltFaceZ - 3.22) + i * 0.275;
      addProcUpperShell(lug);
    }

    // Load Blender 5.3 sculpted Forged Cutaway Upper Receiver & Billet Ambidextrous Charging Handle!
    new GLTFLoader().load(
      './assets/models/ar15_sculpted_upper_receiver.glb?v=20261203d',
      (gltf) => {
        if (!gltf?.scene) return;
        const su = gltf.scene;
        su.name = 'Blender_SculptedUpperReceiver';
        su.position.set(0, this.boreY, this.boltFaceZ);
        su.traverse((node) => {
          if (!node.isMesh) return;
          node.castShadow = true;
          node.receiveShadow = true;
          if (node.name.includes('UpperShell') || node.name.includes('PicLug')) {
            this.receiverShellMeshes.push(node);
            this.originalShellMats.set(node, node.material);
          }
        });
        procUpperGroup.visible = false;
        if (this.pbrLoaded) su.visible = false;
        this._legacyOuterShellObjects.push(su);
        upperGroup.add(su);
      },
      undefined,
      () => { /* keep procedural upper fallback */ }
    );

    // Procedural Barrel / Chamber fallback group (replaced by Blender 5.3 sculpted -X cutaway CAD GLB!)
    const procBarrelGroup = new THREE.Group();
    procBarrelGroup.name = 'AR15_ProceduralBarrelFallback';
    upperGroup.add(procBarrelGroup);
    this._legacyOuterShellObjects.push(procBarrelGroup);

    // Barrel Extension with 7 Radial Locking-Lug Mortises (22.5 deg engagement!)
    const extGroup = new THREE.Group();
    extGroup.name = 'AR15_BarrelExtension';
    extGroup.position.set(0, this.boreY, this.boltFaceZ + 0.22);
    procBarrelGroup.add(extGroup);
    this.cadParts.set('AR15_BarrelExtension', extGroup);

    const extOuterGeo = new THREE.CylinderGeometry(0.265, 0.265, 0.48, 32, 1, false, -Math.PI * 0.65, Math.PI * 1.42);
    extOuterGeo.rotateX(Math.PI * 0.5);
    const extOuter = new THREE.Mesh(extOuterGeo, this.gunmetalMat);
    extGroup.add(extOuter);

    const lugToothShape = new THREE.Shape();
    lugToothShape.moveTo(-0.042, -0.048);
    lugToothShape.lineTo(0.042, -0.048);
    lugToothShape.lineTo(0.032, 0.048);
    lugToothShape.lineTo(-0.032, 0.048);
    lugToothShape.closePath();
    const lugToothGeo = extrudeProfile(lugToothShape, 0.175, 0.005, 2);
    lugToothGeo.translate(0, 0, -0.0875);
    for (let li = 0; li < 7; li++) {
      const ang = (li - 3) * (Math.PI / 4);
      const lug = new THREE.Mesh(lugToothGeo, this.chromeRampMat);
      lug.position.set(Math.sin(ang) * 0.195, Math.cos(ang) * 0.195, -0.06);
      lug.rotation.z = -ang;
      extGroup.add(lug);
    }

    // Twin Polished Concave M4 Feed Ramps leading smoothly into chamber mouth!
    const rampShape = new THREE.Shape();
    rampShape.moveTo(-0.056, 0.018);
    rampShape.quadraticCurveTo(0.0, -0.028, 0.056, 0.018);
    rampShape.lineTo(0.056, -0.032);
    rampShape.lineTo(-0.056, -0.032);
    rampShape.closePath();
    const rampGeo = extrudeProfile(rampShape, 0.50, 0.006, 2);
    rampGeo.translate(0, 0, -0.25);
    for (const sx of [-1, 1]) {
      const ramp = new THREE.Mesh(rampGeo, this.chromeRampMat);
      ramp.name = sx < 0 ? 'UpperReceiver_M4FeedRamp_L' : 'UpperReceiver_M4FeedRamp_R';
      ramp.position.set(sx * 0.058, this.boreY - 0.145, this.boltFaceZ - 0.24);
      ramp.rotation.x = -0.36;
      ramp.rotation.z = sx * 0.24;
      upperGroup.add(ramp);
    }

    // Cutaway Chamber (fallback)
    const chamberGeo = new THREE.CylinderGeometry(0.22, 0.24, 1.06, 32, 1, false, -Math.PI * 0.16, Math.PI * 1.32);
    chamberGeo.rotateX(Math.PI * 0.5);
    const chamberWall = new THREE.Mesh(chamberGeo, this.gunmetalMat);
    chamberWall.position.set(0, this.boreY, this.boltFaceZ + 0.96);
    procBarrelGroup.add(chamberWall);

    const linerGeo = new THREE.CylinderGeometry(0.118, 0.132, 1.02, 28, 1, true, -Math.PI * 0.14, Math.PI * 1.28);
    linerGeo.rotateX(Math.PI * 0.5);
    const liner = new THREE.Mesh(linerGeo, this.chromeRampMat);
    liner.position.set(0, this.boreY, this.boltFaceZ + 0.96);
    procBarrelGroup.add(liner);

    // EXTENDED CUTAWAY HELICAL RIFLED BARREL (Muzzle at Z = 11.57m!)
    const barrelLen = 2.44;
    const barrelStartZ = this.boltFaceZ + 1.48;
    this.muzzleZ = barrelStartZ + barrelLen;
    const barrelCutGeo = new THREE.CylinderGeometry(0.155, 0.185, barrelLen, 32, 1, false, -Math.PI * 0.16, Math.PI * 1.32);
    barrelCutGeo.rotateX(Math.PI * 0.5);
    const barrelCutMesh = new THREE.Mesh(barrelCutGeo, this.darkAnodizedMat);
    barrelCutMesh.position.set(0, this.boreY, barrelStartZ + barrelLen * 0.5);
    procBarrelGroup.add(barrelCutMesh);

    const boreLinerGeo = new THREE.CylinderGeometry(0.088, 0.088, barrelLen - 0.04, 28, 1, true, -Math.PI * 0.14, Math.PI * 1.28);
    boreLinerGeo.rotateX(Math.PI * 0.5);
    const boreLiner = new THREE.Mesh(boreLinerGeo, this.chromeRampMat);
    boreLiner.position.set(0, this.boreY, barrelStartZ + barrelLen * 0.5);
    procBarrelGroup.add(boreLiner);

    // 6 Helical 1:7" Right-Hand Rifling Lands spiraling down the cutaway barrel!
    const riflingMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.94, roughness: 0.18 });
    for (let rl = 0; rl < 6; rl++) {
      const rPts = [];
      for (let s = 0; s <= 32; s++) {
        const u = s / 32;
        const twistAng = (rl / 6) * Math.PI * 2 - u * Math.PI * 3.5;
        rPts.push(new THREE.Vector3(
          Math.sin(twistAng) * 0.080,
          this.boreY + Math.cos(twistAng) * 0.080,
          barrelStartZ + 0.04 + u * (barrelLen - 0.08)
        ));
      }
      const landTube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rPts), 36, 0.0055, 5, false),
        riflingMat
      );
      procBarrelGroup.add(landTube);
    }

    // Machined 3-Prong Flash Suppressor at Muzzle
    const fhBase = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.12, 24), this.gunmetalMat);
    fhBase.rotation.x = Math.PI * 0.5;
    fhBase.position.set(0, this.boreY, this.muzzleZ + 0.06);
    procBarrelGroup.add(fhBase);
    for (let pi = 0; pi < 3; pi++) {
      const pAng = (pi / 3) * Math.PI * 2 + 0.52;
      const prong = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.042, 0.28), this.gunmetalMat);
      prong.position.set(Math.cos(pAng) * 0.125, this.boreY + Math.sin(pAng) * 0.125, this.muzzleZ + 0.24);
      procBarrelGroup.add(prong);
    }

    // Low-Profile Gas Block + Translucent Stainless Gas Tube (so you can see the Direct-Impingement Gas Pulse!)
    this.gasPortZ = this.boltFaceZ + 2.30;
    const gbShape = new THREE.Shape();
    gbShape.absarc(0, 0, 0.195, -Math.PI * 1.15, Math.PI * 0.15, false);
    gbShape.lineTo(0.075, 0.27);
    gbShape.absarc(0, 0.24, 0.065, 0, Math.PI, false);
    gbShape.lineTo(-0.185, 0.08);
    gbShape.closePath();
    const gbGeo = extrudeProfile(gbShape, 0.24, 0.010, 3);
    gbGeo.translate(0, this.boreY, this.gasPortZ - 0.12);
    procBarrelGroup.add(new THREE.Mesh(gbGeo, this.gunmetalMat));

    const gasTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 2.78, 12),
      new THREE.MeshPhysicalMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.18, transparent: true, opacity: 0.62 })
    );
    gasTube.rotation.x = Math.PI * 0.5;
    gasTube.position.set(0, this.boreY + 0.24, this.boltFaceZ + 1.00);
    procBarrelGroup.add(gasTube);

    // Load Blender 5.3 sculpted thick-walled -X cutaway Barrel Extension, Chamber, Stepped M4 Barrel & Flash Suppressor!
    new GLTFLoader().load(
      './assets/models/ar15_sculpted_chamber_barrel.glb?v=20261203d',
      (gltf) => {
        if (!gltf?.scene) return;
        const sb = gltf.scene;
        sb.name = 'Blender_SculptedChamberBarrel';
        sb.position.set(0, this.boreY, this.boltFaceZ);
        sb.traverse((node) => {
          if (!node.isMesh) return;
          node.castShadow = true;
          node.receiveShadow = true;
          if (node.name.includes('StainlessGasTube')) {
            node.material = new THREE.MeshPhysicalMaterial({
              color: 0xdbeafe,
              metalness: 0.65,
              roughness: 0.16,
              transparent: true,
              opacity: 0.68,
            });
            this._staticBarrelGasMeshes.push(node);
          } else if (node.name.includes('GasBlock')) {
            this._staticBarrelGasMeshes.push(node);
          } else if (node.name.includes('SculptedCutawayBarrel')) {
            this.receiverShellMeshes.push(node);
            this.originalShellMats.set(node, node.material);
            if (!this._sculptedBarrelProfileMeshes) this._sculptedBarrelProfileMeshes = [];
            this._sculptedBarrelProfileMeshes.push(node);
          }
        });
        if (this._cycleTwinKitLoaded) {
          for (const gm of this._staticBarrelGasMeshes) gm.visible = false;
        }
        procBarrelGroup.visible = false;
        if (this.pbrLoaded) sb.visible = false;
        this._legacyOuterShellObjects.push(sb);
        upperGroup.add(sb);
        if (this._activeBenchBuild && this._activeBenchParts) {
          this.applyBenchBuild(this._activeBenchBuild, this._activeBenchParts, this._activeBenchStats, { preserveInteractiveState: true });
        }
      },
      undefined,
      () => { /* keep procedural fallback */ }
    );

    // Downrange West-Spine Armored Ballistic Bullet Trap & Target (Z = 17.65m, clear ahead of QD 5.56 Suppressor tip!)
    this.targetTrapZ = 17.65;
    const trapGrp = new THREE.Group();
    trapGrp.name = 'WestSpine_BallisticBulletTrap';
    trapGrp.position.set(0, 0, this.targetTrapZ);
    const trapCol = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.95, 0.28), this.darkAnodizedMat);
    trapCol.position.y = 0.975;
    const trapHood = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.92, 0.58), this.gunmetalMat);
    trapHood.position.set(0, this.boreY, 0.18);
    const strikePlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.04, 32),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.35 })
    );
    strikePlate.rotation.x = Math.PI * 0.5;
    strikePlate.position.set(0, this.boreY, -0.11);
    const bullseye = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.014, 10, 32),
      new THREE.MeshStandardMaterial({ color: 0xd9a441, emissive: 0x92400e, emissiveIntensity: 0.55 })
    );
    bullseye.position.set(0, this.boreY, -0.132);
    trapGrp.add(trapCol, trapHood, strikePlate, bullseye);
    this.group.add(trapGrp);
  }

  _buildCutawayBufferTube() {
    const bufGroup = new THREE.Group();
    bufGroup.name = 'AR15_BufferTubeAssembly';
    this.group.add(bufGroup);
    this.cadParts.set('AR15_BufferTubeAssembly', bufGroup);

    const tubeFrontZ = this.boltFaceZ - 3.44; // 4.21m
    const tubeBackZ = tubeFrontZ - 2.78;      // 1.43m
    const tubeLen = tubeFrontZ - tubeBackZ;

    // Cutaway Receiver Extension (open directly toward -X viewing side so H2 buffer + 11-coil spring stay 100% visible!)
    const tubeGeo = new THREE.CylinderGeometry(0.28, 0.28, tubeLen, 32, 1, true, -Math.PI * 0.16, Math.PI * 1.32);
    tubeGeo.rotateX(Math.PI * 0.5);
    const tubeMesh = new THREE.Mesh(tubeGeo, this.darkAnodizedMat);
    tubeMesh.position.set(0, this.boreY, (tubeFrontZ + tubeBackZ) * 0.5);
    tubeMesh.castShadow = true;
    tubeMesh.receiveShadow = true;
    bufGroup.add(tubeMesh);

    // Castle Nut & Receiver End-Plate
    const castleNut = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 16), this.gunmetalMat);
    castleNut.rotation.x = Math.PI * 0.5;
    castleNut.position.set(0, this.boreY, tubeFrontZ - 0.06);
    bufGroup.add(castleNut);

    // Rear Buffer Cap
    const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.10, 24), this.gunmetalMat);
    rearCap.rotation.x = Math.PI * 0.5;
    rearCap.position.set(0, this.boreY, tubeBackZ + 0.04);
    bufGroup.add(rearCap);

    // 6-Position Adjustment Rail underneath Buffer Tube (beveled T-rail ExtrudeGeometry)
    const prShape = new THREE.Shape();
    prShape.moveTo(-0.072, -0.055);
    prShape.lineTo(0.072, -0.055);
    prShape.lineTo(0.055, 0.065);
    prShape.lineTo(-0.055, 0.065);
    prShape.closePath();
    const posRailGeo = extrudeProfile(prShape, tubeLen - 0.18, 0.008, 2);
    posRailGeo.translate(0, this.boreY - 0.31, tubeBackZ + 0.09);
    const posRailMesh = new THREE.Mesh(posRailGeo, this.darkAnodizedMat);
    bufGroup.add(posRailMesh);
    this._legacyOuterShellObjects.push(tubeMesh, castleNut, rearCap, posRailMesh);

    // Reciprocating See-Through H2 Dead-Blow Buffer + 3 Sliding Tungsten/Steel Anti-Bounce Weights!
    this.bufferWeightMesh = new THREE.Group();
    this.bufferWeightMesh.name = 'AR15_BufferWeight';

    // Cutaway gold-anodized buffer collar + crystal sapphire inspection window so internal sliding pucks shine!
    const bufFrontCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.185, 0.075, 24),
      new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.88, roughness: 0.26 })
    );
    bufFrontCollar.rotation.x = Math.PI * 0.5;
    bufFrontCollar.position.z = 0.165;

    const bufBackShellGeo = new THREE.CylinderGeometry(0.185, 0.185, 0.36, 28, 1, true, Math.PI * 0.12, Math.PI * 1.15);
    bufBackShellGeo.rotateX(Math.PI * 0.5);
    const bufBackShell = new THREE.Mesh(bufBackShellGeo, this.chromeRampMat);

    const bufGlassSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.182, 0.182, 0.34, 24, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.06,
        metalness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    bufGlassSleeve.rotation.x = Math.PI * 0.5;

    const bufBumper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.172, 0.162, 0.09, 20),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.52, metalness: 0.12 })
    );
    bufBumper.rotation.x = Math.PI * 0.5;
    bufBumper.position.z = -0.225;

    // 3 Internal Sliding Dead-Blow Weights (2 Heavy Dark Sintered Tungsten 'W' + 1 Bright Steel 'S' + Urethane Pads!)
    this.h2WeightStack = new THREE.Group();
    this.h2SlidingWeights = [];
    const tungstenMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.94, roughness: 0.24 });
    const steelPuckMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.20 });
    const padRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55, metalness: 0.08 });
    const puckSpecs = [
      { zBase: -0.095, mat: tungstenMat }, // Tungsten 1
      { zBase:  0.000, mat: tungstenMat }, // Tungsten 2 (H2 = 2 Tungsten + 1 Steel!)
      { zBase:  0.095, mat: steelPuckMat }, // Steel 3
    ];
    puckSpecs.forEach((sp) => {
      const puckGrp = new THREE.Group();
      const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.068, 22), sp.mat);
      puck.rotation.x = Math.PI * 0.5;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.144, 0.144, 0.014, 18), padRedMat);
      pad.rotation.x = Math.PI * 0.5;
      pad.position.z = 0.041;
      puckGrp.add(puck, pad);
      puckGrp.position.z = sp.zBase;
      puckGrp.userData.baseZ = sp.zBase;
      this.h2WeightStack.add(puckGrp);
      this.h2SlidingWeights.push(puckGrp);
    });
    this._h2SlideOffset = 0.0;
    this._h2SlideVel = 0.0;
    this._prevRearDisp = 0.0;

    this._procBufferFallbackGroup = new THREE.Group();
    this._procBufferFallbackGroup.name = 'AR15_ProceduralBufferFallback';
    this._procBufferFallbackGroup.add(bufFrontCollar, bufBackShell, bufGlassSleeve, bufBumper, this.h2WeightStack);
    this.bufferWeightMesh.add(this._procBufferFallbackGroup);

    // Sculpted Cycle-Twin Buffers (A5: Carbine, H1, H2, H3 · origin at buffer front face z = +0.18 in bufferWeightMesh!)
    this._bufferFaceLocalZ = 0.18;
    this.bufferCarbineGroup = new THREE.Group();
    this.bufferCarbineGroup.name = 'bufferCarbineGroup';
    this.bufferCarbineGroup.position.z = this._bufferFaceLocalZ;
    this.bufferCarbineGroup.visible = false;
    this.bufferH1Group = new THREE.Group();
    this.bufferH1Group.name = 'bufferH1Group';
    this.bufferH1Group.position.z = this._bufferFaceLocalZ;
    this.bufferH1Group.visible = false;
    this.bufferH2Group = new THREE.Group();
    this.bufferH2Group.name = 'bufferH2Group';
    this.bufferH2Group.position.z = this._bufferFaceLocalZ;
    this.bufferH2Group.visible = true;
    this.bufferH3Group = new THREE.Group();
    this.bufferH3Group.name = 'bufferH3Group';
    this.bufferH3Group.position.z = this._bufferFaceLocalZ;
    this.bufferH3Group.visible = false;
    this.bufferWeightMesh.add(this.bufferCarbineGroup, this.bufferH1Group, this.bufferH2Group, this.bufferH3Group);

    this._bufWeightBatteryZ = this.boltFaceZ - 3.52;
    this.bufferWeightMesh.position.set(0, this.boreY, this._bufWeightBatteryZ);
    bufGroup.add(this.bufferWeightMesh);

    // 11-Coil Helical Stainless Buffer Spring (anchored at tubeBackZ + 0.08 -> front = 3.90 at battery!)
    // Strictly behind carrier at full forward battery · NEVER impaled!
    this._bufSpringAnchorZ = tubeBackZ + 0.08; // 1.51m
    this._bufSpringLenBattery = (this._bufWeightBatteryZ - 0.22) - this._bufSpringAnchorZ; // ~2.40m
    const pts = [];
    for (let k = 0; k <= 352; k++) {
      const u = k / 352;
      const ang = u * Math.PI * 2 * 11.0;
      pts.push(new THREE.Vector3(Math.cos(ang) * 0.145, Math.sin(ang) * 0.145, u * this._bufSpringLenBattery));
    }
    this.bufferSpringMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 352, 0.017, 14, false),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.86, roughness: 0.28 })
    );
    this.bufferSpringMesh.name = 'AR15_BufferSpring_11Coil';
    this.bufferSpringMesh.position.set(0, this.boreY, this._bufSpringAnchorZ);
    bufGroup.add(this.bufferSpringMesh);
  }

  _buildCutawayLowerAndFCG(steelBumpTex) {
    const lowerGroup = new THREE.Group();
    lowerGroup.name = 'AR15_CutawayLowerReceiver';
    this.group.add(lowerGroup);
    this.cadParts.set('AR15_CutawayLowerReceiver', lowerGroup);

    const splitY = this.boreY - 0.26; // 2.14m

    const procLowerShellGroup = new THREE.Group();
    procLowerShellGroup.name = 'AR15_ProceduralLowerFallback';
    lowerGroup.add(procLowerShellGroup);
    this._legacyOuterShellObjects.push(procLowerShellGroup);

    // Continuous Forged Lower Receiver Right Shell (+X wall from buffer tower tang to magwell ear)
    const lowerShellShape = new THREE.Shape();
    lowerShellShape.moveTo(this.boltFaceZ - 3.44, splitY + 0.02);
    lowerShellShape.lineTo(this.boltFaceZ - 1.56, splitY + 0.02);
    lowerShellShape.lineTo(this.boltFaceZ - 1.56, splitY - 0.60);
    lowerShellShape.lineTo(this.boltFaceZ - 1.92, splitY - 0.72);
    lowerShellShape.lineTo(this.boltFaceZ - 2.94, splitY - 0.74);
    lowerShellShape.lineTo(this.boltFaceZ - 3.38, splitY - 0.62);
    lowerShellShape.quadraticCurveTo(this.boltFaceZ - 3.46, splitY - 0.32, this.boltFaceZ - 3.44, splitY + 0.02);
    lowerShellShape.closePath();
    const lowerShellGeo = extrudeProfile(lowerShellShape, 0.072, 0.014, 3);
    lowerShellGeo.rotateY(-Math.PI * 0.5);
    lowerShellGeo.translate(0.24, 0, 0);
    const lowerRightWall = new THREE.Mesh(lowerShellGeo, this.darkAnodizedMat);
    lowerRightWall.name = 'LowerReceiver_RightShell';
    lowerRightWall.castShadow = true;
    procLowerShellGroup.add(lowerRightWall);

    // Beveled FCG Pocket Floor & Cutaway Left (-X) Lower Pin-Bore Rim
    const floorShape = new THREE.Shape();
    floorShape.moveTo(-0.23, splitY - 0.76);
    floorShape.lineTo(0.23, splitY - 0.76);
    floorShape.lineTo(0.24, splitY - 0.67);
    floorShape.lineTo(-0.24, splitY - 0.67);
    floorShape.closePath();
    const floorGeo = extrudeProfile(floorShape, 1.52, 0.010, 2);
    floorGeo.translate(0, 0, this.boltFaceZ - 3.04);
    procLowerShellGroup.add(new THREE.Mesh(floorGeo, this.darkAnodizedMat));

    const rimShape = new THREE.Shape();
    rimShape.moveTo(-0.25, splitY - 0.74);
    rimShape.lineTo(-0.19, splitY - 0.74);
    rimShape.lineTo(-0.19, splitY - 0.61);
    rimShape.lineTo(-0.24, splitY - 0.60);
    rimShape.closePath();
    const rimGeo = extrudeProfile(rimShape, 1.54, 0.008, 2);
    rimGeo.translate(0, 0, this.boltFaceZ - 3.05);
    procLowerShellGroup.add(new THREE.Mesh(rimGeo, this.gunmetalMat));

    // Integral Arched Forged Trigger Guard (bottom Y >= 1.02m, safely >= 0.45m above floor!)
    const tgShape = new THREE.Shape();
    tgShape.moveTo(this.boltFaceZ - 2.88, splitY - 0.69);
    tgShape.lineTo(this.boltFaceZ - 2.82, splitY - 1.06);
    tgShape.quadraticCurveTo(this.boltFaceZ - 2.38, splitY - 1.18, this.boltFaceZ - 1.92, splitY - 1.06);
    tgShape.lineTo(this.boltFaceZ - 1.88, splitY - 0.69);
    tgShape.lineTo(this.boltFaceZ - 1.98, splitY - 0.69);
    tgShape.lineTo(this.boltFaceZ - 2.00, splitY - 0.99);
    tgShape.quadraticCurveTo(this.boltFaceZ - 2.38, splitY - 1.08, this.boltFaceZ - 2.74, splitY - 0.99);
    tgShape.lineTo(this.boltFaceZ - 2.78, splitY - 0.69);
    tgShape.closePath();
    const tgGeo = extrudeProfile(tgShape, 0.21, 0.012, 3);
    tgGeo.rotateY(-Math.PI * 0.5);
    tgGeo.translate(0.105, 0, 0);
    procLowerShellGroup.add(new THREE.Mesh(tgGeo, this.darkAnodizedMat));

    // Ergonomic Swept Pistol Grip with Beavertail Tang & Palm Swell (Y >= 0.74m)
    const gripShape = new THREE.Shape();
    gripShape.moveTo(this.boltFaceZ - 3.38, splitY - 0.62);
    gripShape.lineTo(this.boltFaceZ - 2.94, splitY - 0.68);
    gripShape.quadraticCurveTo(this.boltFaceZ - 3.00, splitY - 0.88, this.boltFaceZ - 3.12, splitY - 1.06);
    gripShape.lineTo(this.boltFaceZ - 3.22, splitY - 1.38);
    gripShape.lineTo(this.boltFaceZ - 3.54, splitY - 1.35);
    gripShape.quadraticCurveTo(this.boltFaceZ - 3.52, splitY - 0.92, this.boltFaceZ - 3.44, splitY - 0.66);
    gripShape.closePath();
    const gripGeo = new THREE.ExtrudeGeometry(gripShape, {
      depth: 0.17,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.026,
      bevelSegments: 4,
      curveSegments: 16,
    });
    gripGeo.rotateY(-Math.PI * 0.5);
    gripGeo.translate(0.085, 0, 0);
    procLowerShellGroup.add(new THREE.Mesh(gripGeo, this.gunmetalMat));

    // Flared Cutaway Magwell Throat (12-deg flared skirt, >= 0.055m Z clearance from 0.72x curved mags!)
    const mwFrontShape = new THREE.Shape();
    mwFrontShape.moveTo(this.magZ + 0.625, splitY);
    mwFrontShape.lineTo(this.magZ + 0.705, splitY);
    mwFrontShape.lineTo(this.magZ + 0.745, splitY - 0.52);
    mwFrontShape.lineTo(this.magZ + 0.655, splitY - 0.52);
    mwFrontShape.closePath();
    const mwFrontGeo = extrudeProfile(mwFrontShape, 0.46, 0.012, 3);
    mwFrontGeo.rotateY(-Math.PI * 0.5);
    mwFrontGeo.translate(0.23, 0, 0);
    procLowerShellGroup.add(new THREE.Mesh(mwFrontGeo, this.darkAnodizedMat));

    const mwRearShape = new THREE.Shape();
    mwRearShape.moveTo(this.magZ - 0.705, splitY);
    mwRearShape.lineTo(this.magZ - 0.625, splitY);
    mwRearShape.lineTo(this.magZ - 0.655, splitY - 0.52);
    mwRearShape.lineTo(this.magZ - 0.745, splitY - 0.52);
    mwRearShape.closePath();
    const mwRearGeo = extrudeProfile(mwRearShape, 0.46, 0.012, 3);
    mwRearGeo.rotateY(-Math.PI * 0.5);
    mwRearGeo.translate(0.23, 0, 0);
    procLowerShellGroup.add(new THREE.Mesh(mwRearGeo, this.darkAnodizedMat));

    const mwRightShape = new THREE.Shape();
    mwRightShape.moveTo(0.195, splitY);
    mwRightShape.lineTo(0.255, splitY);
    mwRightShape.lineTo(0.285, splitY - 0.52);
    mwRightShape.lineTo(0.205, splitY - 0.52);
    mwRightShape.closePath();
    const mwRightGeo = extrudeProfile(mwRightShape, 1.38, 0.012, 3);
    mwRightGeo.translate(0, 0, this.magZ - 0.69);
    procLowerShellGroup.add(new THREE.Mesh(mwRightGeo, this.darkAnodizedMat));

    // Spring-Loaded Receiver Magazine Catch Latch Bar (-X magwell wall)
    this.magCatchBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.085, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.32, metalness: 0.78 })
    );
    this.magCatchBar.position.set(-0.22, splitY - 0.28, this.magZ);
    lowerGroup.add(this.magCatchBar);

    // Red 2.60mm Catch Shortfall Indicator Gauge
    this.magCatchShortfallIndicator = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.055, 0.32),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.0 })
    );
    this.magCatchShortfallIndicator.position.set(-0.24, splitY - 0.33, this.magZ);
    lowerGroup.add(this.magCatchShortfallIndicator);

    // Fire Control Group (FCG) inside the Cutaway Lower Receiver Pocket!
    this.fcgGroup = new THREE.Group();
    this.fcgGroup.name = 'AR15_FCGAssembly';
    this.group.add(this.fcgGroup);
    this.cadParts.set('AR15_FCGAssembly', this.fcgGroup);

    const fcgSteel = new THREE.MeshStandardMaterial({
      color: 0x5c6575,
      metalness: 0.86,
      roughness: 0.32,
      bumpMap: steelBumpTex,
      bumpScale: 0.015,
      envMapIntensity: 1.35,
    });
    const fcgGoldPin = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.88, roughness: 0.32 });
    const fcgRedSear = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.38, metalness: 0.75, roughness: 0.32 });
    const fcgWireMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.88, roughness: 0.30 });
    const boreCollarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.32 });

    const hammerZ = this.boltFaceZ - 1.92;  // 5.73m
    const hammerY = splitY - 0.26;          // 1.88m
    const triggerZ = this.boltFaceZ - 2.38; // 5.27m
    const triggerY = splitY - 0.54;         // 1.60m
    const selZ = this.boltFaceZ - 2.86;     // 4.79m
    const selY = splitY - 0.42;             // 1.72m

    // Precision Pin Bores on +X wall (always visible target sleeves for pin insertion)
    for (const [pz, py] of [[hammerZ, hammerY], [triggerZ, triggerY], [selZ, selY]]) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 10, 24), boreCollarMat);
      collar.rotation.y = Math.PI * 0.5;
      collar.position.set(0.205, py, pz);
      lowerGroup.add(collar);
    }

    // J-Hook Hammer + Dual Torsion Springs + Animated Hammer Pin
    this.hammerPivot = new THREE.Group();
    this.hammerPivot.position.set(0, hammerY, hammerZ);
    const hShape = new THREE.Shape();
    hShape.moveTo(-0.08, -0.08);
    hShape.lineTo(0.08, -0.08);
    hShape.lineTo(0.09, 0.14);
    hShape.quadraticCurveTo(0.12, 0.34, 0.14, 0.46);
    hShape.lineTo(0.02, 0.51);
    hShape.lineTo(-0.12, 0.44);
    hShape.quadraticCurveTo(-0.09, 0.26, -0.07, 0.08);
    hShape.lineTo(-0.12, 0.03);
    hShape.lineTo(-0.08, -0.01);
    hShape.closePath();
    const hGeo = new THREE.ExtrudeGeometry(hShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 3 });
    hGeo.rotateY(Math.PI * 0.5);
    hGeo.translate(-0.07, 0, 0);
    const procHammerVis = new THREE.Group();
    const hMesh = new THREE.Mesh(hGeo, fcgSteel);
    procHammerVis.add(hMesh);
    for (const sx of [-0.11, 0.11]) {
      const hCoil = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 10, 24), fcgWireMat);
      hCoil.rotation.y = Math.PI * 0.5;
      hCoil.position.set(sx, 0, 0);
      procHammerVis.add(hCoil);
    }
    this.hammerPivot.add(procHammerVis);
    this.fcgGroup.add(this.hammerPivot);

    this.hammerPinMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.52, 20), fcgGoldPin);
    this.hammerPinMesh.rotation.z = Math.PI * 0.5;
    this.hammerPinMesh.position.set(0, hammerY, hammerZ);
    this.fcgGroup.add(this.hammerPinMesh);

    // Curved Trigger Bow + Sear Nose + Disconnector Hook + Animated Trigger Pin
    this.triggerPivot = new THREE.Group();
    this.triggerPivot.position.set(0, triggerY, triggerZ);
    const tShape = new THREE.Shape();
    tShape.moveTo(-0.24, -0.04);
    tShape.lineTo(0.34, -0.04);
    tShape.lineTo(0.36, 0.10);
    tShape.lineTo(0.26, 0.14);
    tShape.lineTo(-0.26, 0.10);
    // Ergonomic curved trigger bow dipping inside trigger guard (Y >= 1.05m!)
    tShape.quadraticCurveTo(-0.13, -0.14, -0.18, -0.44);
    tShape.quadraticCurveTo(-0.09, -0.48, -0.04, -0.40);
    tShape.quadraticCurveTo(-0.02, -0.16, -0.10, -0.04);
    tShape.closePath();
    const tGeo = new THREE.ExtrudeGeometry(tShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.011, bevelSize: 0.009, bevelSegments: 3 });
    tGeo.rotateY(Math.PI * 0.5);
    tGeo.translate(-0.06, 0, 0);
    const procTriggerVis = new THREE.Mesh(tGeo, fcgGoldPin);
    this.trigMilspecGroup = new THREE.Group();
    this.trigMilspecGroup.name = 'Trig_MilSpecGroup';
    this.trigMilspecGroup.add(procTriggerVis);

    const dShape = new THREE.Shape();
    dShape.moveTo(-0.16, 0.03);
    dShape.lineTo(0.22, 0.03);
    dShape.lineTo(0.25, 0.22);
    dShape.lineTo(0.14, 0.27);
    dShape.lineTo(0.11, 0.14);
    dShape.lineTo(-0.16, 0.11);
    dShape.closePath();
    const dGeo = new THREE.ExtrudeGeometry(dShape, { depth: 0.075, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 2 });
    dGeo.rotateY(Math.PI * 0.5);
    dGeo.translate(-0.038, 0.04, 0.06);
    const procDiscVis = new THREE.Mesh(dGeo, fcgRedSear);
    this.disconnectorHook = new THREE.Group();
    this.disconnectorHook.add(procDiscVis);
    this.triggerPivot.add(this.trigMilspecGroup, this.disconnectorHook);
    this.fcgGroup.add(this.triggerPivot);

    this.triggerPinMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.52, 20), fcgGoldPin);
    this.triggerPinMesh.rotation.z = Math.PI * 0.5;
    this.triggerPinMesh.position.set(0, triggerY, triggerZ);
    this.fcgGroup.add(this.triggerPinMesh);

    // Anti-Walk Pin Caps (-X cutaway side shows clean gold hex pin caps without diagonal bar blocking sear; +X solid wall keeps full tie-bar!)
    const buildAntiWalkClip = (includeTieBar = true) => {
      const grp = new THREE.Group();
      if (includeTieBar) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.065, 0.62), this.darkAnodizedMat);
        bar.position.set(0, (hammerY + triggerY) * 0.5, (hammerZ + triggerZ) * 0.5);
        bar.rotation.x = Math.atan2(hammerY - triggerY, hammerZ - triggerZ);
        grp.add(bar);
      }
      for (const [pz, py] of [[hammerZ, hammerY], [triggerZ, triggerY]]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.032, 6), fcgGoldPin);
        cap.rotation.z = Math.PI * 0.5;
        cap.position.set(0, py, pz);
        grp.add(cap);
      }
      return grp;
    };
    this.antiWalkClipL = buildAntiWalkClip(false);
    this.antiWalkClipL.position.x = -0.265;
    this.antiWalkClipR = buildAntiWalkClip(true);
    this.antiWalkClipR.position.x = 0.265;
    this.fcgGroup.add(this.antiWalkClipL, this.antiWalkClipR);

    // Fluted Safety Selector Drum + Thumb Levers
    this.selectorDrum = new THREE.Group();
    this.selectorDrum.position.set(0, selY, selZ);
    const procSelVis = new THREE.Group();
    const selBody = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.54, 20), fcgSteel);
    selBody.rotation.z = Math.PI * 0.5;
    const selLever = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.08), fcgSteel);
    selLever.position.set(0.27, 0.08, 0);
    procSelVis.add(selBody, selLever);
    this.selectorDrum.add(procSelVis);
    this.fcgGroup.add(this.selectorDrum);

    this._legacyHammerMeshes.push(procHammerVis);
    this._legacyTriggerMeshes.push(procTriggerVis);

    // Load Blender 5.3 Sculpted Cutaway Lower Receiver + Horological FCG (Hammer, Trigger, Disconnector, Selector)!
    new GLTFLoader().load(
      './assets/models/ar15_sculpted_lower_fcg.glb?v=20261203f',
      (gltf) => {
        if (!gltf?.scene) return;
        const root = gltf.scene;
        const lowerMeshes = [];
        const hammerMeshes = [];
        const triggerMeshes = [];
        const discMeshes = [];
        const selMeshes = [];
        root.traverse((node) => {
          if (!node.isMesh) return;
          const nm = node.name || '';
          node.castShadow = true;
          // Disable shadow-map self-acne on micro-beveled FCG parts so 25:1 Joyride macro views stay 100% smooth!
          node.receiveShadow = nm.includes('LowerBody_');
          if (nm.includes('LowerBody_')) lowerMeshes.push(node);
          else if (nm.includes('FCG_SculptedHammer')) hammerMeshes.push(node);
          else if (nm.includes('FCG_SculptedTrigger')) triggerMeshes.push(node);
          else if (nm.includes('FCG_SculptedDisconnector')) discMeshes.push(node);
          else if (nm.includes('FCG_SculptedSelector')) selMeshes.push(node);
        });
        if (lowerMeshes.length > 0) {
          const scLower = new THREE.Group();
          scLower.name = 'Blender_SculptedLowerBody';
          scLower.position.set(0, this.boreY, this.boltFaceZ);
          for (const m of lowerMeshes) {
            scLower.add(m);
            this.receiverShellMeshes.push(m);
            this.originalShellMats.set(m, m.material);
          }
          procLowerShellGroup.visible = false;
          if (this.pbrLoaded) scLower.visible = false;
          this._legacyOuterShellObjects.push(scLower);
          lowerGroup.add(scLower);
        }
        if (hammerMeshes.length > 0) {
          procHammerVis.visible = false;
          for (const m of hammerMeshes) {
            if (this._benchFcgLoaded) m.visible = false;
            this._legacyHammerMeshes.push(m);
            this.hammerPivot.add(m);
          }
        }
        if (triggerMeshes.length > 0) {
          procTriggerVis.visible = false;
          for (const m of triggerMeshes) {
            if (this._benchFcgLoaded) m.visible = false;
            this._legacyTriggerMeshes.push(m);
            this.trigMilspecGroup.add(m);
          }
        }
        if (discMeshes.length > 0) {
          procDiscVis.visible = false;
          for (const m of discMeshes) {
            m.position.z += 0.04;
            this.disconnectorHook.add(m);
          }
        }
        if (selMeshes.length > 0) {
          procSelVis.visible = false;
          for (const m of selMeshes) this.selectorDrum.add(m);
        }
      },
      undefined,
      () => { /* keep procedural lower & FCG fallback */ }
    );
  }

  _buildMagIndexingRailAndMags() {
    this.magRailGroup = new THREE.Group();
    this.magRailGroup.name = 'AR15_4MagIndexingRail';
    this.magRailGroup.position.set(0, 0.22, this.magZ);
    this.group.add(this.magRailGroup);
    this.cadParts.set('AR15_4MagIndexingRail', this.magRailGroup);

    // Precision Linear Transfer Guide Rail + Pneumatic Magwell Elevator Column
    const railBeam = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.08, 0.64), this.darkAnodizedMat);
    railBeam.position.y = 0.04;
    const railGuide = new THREE.Mesh(new THREE.BoxGeometry(2.80, 0.035, 0.16), this.chromeRampMat);
    railGuide.position.y = 0.09;
    this.magRailGroup.add(railBeam, railGuide);

    this.magElevatorGroup = new THREE.Group();
    this.magElevatorGroup.position.set(0, 0.11, 0);
    this.magRailGroup.add(this.magElevatorGroup);

    // 4 Distinct Curved Magazines scaled cleanly to 0.72x (matching 18x normalized BCG!)
    const magScale = 0.72;
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdadce0,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.20,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pmagTex = makePmagDotMatrixTextures();
    const lancerSteelCollarMat = new THREE.MeshStandardMaterial({
      color: 0xa2acb8,
      metalness: 0.92,
      roughness: 0.24,
      envMapIntensity: 1.45,
    });

    MAG_ORDER.forEach((id, idx) => {
      const def = MAG_DEFS[id];
      const baseX = (idx - 1.5) * 0.72;
      const mg = new THREE.Group();
      mg.name = `Magazine_${id}`;
      mg.scale.setScalar(magScale);

      const isLancer = def.style === 'lancer';
      const isPmag = def.style === 'pmag';
      const curveFwd = (def.style === 'usgi' && def.roundCount === 28) ? 0.05 : 0.16;
      const dzAt = (y) => (y >= 0.44 ? 0 : curveFwd * Math.pow(1 - y / 0.44, 1.65));

      const bodyMat = isLancer
        ? new THREE.MeshPhysicalMaterial({
            color: 0x3f4c5e,
            roughness: 0.10,
            metalness: 0.06,
            clearcoat: 0.9,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
          })
        : new THREE.MeshStandardMaterial({
            color: def.bodyColor,
            roughness: 0.48,
            metalness: def.style === 'usgi' ? 0.78 : 0.18,
          });
      const lipMat = new THREE.MeshStandardMaterial({
        color: isLancer ? 0xa2acb8 : def.lipColor,
        metalness: isLancer ? 0.92 : 0.82,
        roughness: isLancer ? 0.24 : 0.34,
      });

      const Wd = 0.46, Hh = 0.78, Ln = 1.66, T = 0.026;
      const addPart = (w, h, d, x, y, z, mat) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        mg.add(m);
        return m;
      };

      // Curved Tilted Floorplate (+Z sweep at bottom)
      const fpShape = new THREE.Shape();
      fpShape.moveTo(-(Wd + 0.06) * 0.5, -0.022);
      fpShape.lineTo((Wd + 0.06) * 0.5, -0.022);
      fpShape.lineTo((Wd + 0.04) * 0.5, 0.024);
      fpShape.lineTo(-(Wd + 0.04) * 0.5, 0.024);
      fpShape.closePath();
      const fpGeo = extrudeProfile(fpShape, Ln + 0.06, 0.008, 2);
      fpGeo.translate(0, 0, -(Ln + 0.06) * 0.5);
      const fpMesh = new THREE.Mesh(fpGeo, lipMat);
      fpMesh.position.set(0, 0.024, curveFwd);
      fpMesh.rotation.x = -0.15;
      mg.add(fpMesh);

      // Curved +Z front spine & -Z rear spine extruded across width
      const makeSpineWall = (zOffset, mat) => {
        const s = new THREE.Shape();
        const steps = 10;
        for (let i = 0; i <= steps; i++) {
          const y = 0.045 + Hh * (i / steps);
          const z = zOffset + dzAt(y);
          if (i === 0) s.moveTo(z - T * 0.5, y);
          else s.lineTo(z - T * 0.5, y);
        }
        for (let i = steps; i >= 0; i--) {
          const y = 0.045 + Hh * (i / steps);
          const z = zOffset + dzAt(y);
          s.lineTo(z + T * 0.5, y);
        }
        s.closePath();
        const g = extrudeProfile(s, Wd - 0.02, 0.006, 2);
        g.rotateY(-Math.PI * 0.5);
        g.translate((Wd - 0.02) * 0.5, 0, 0);
        return new THREE.Mesh(g, mat);
      };
      mg.add(makeSpineWall(Ln * 0.5 - T * 0.5, bodyMat));
      mg.add(makeSpineWall(-Ln * 0.5 + T * 0.5, bodyMat));

      // Curved +X solid wall
      const rightSideShape = makeCurvedMagSideShape(curveFwd, 0.045, 0.045 + Hh, Ln * 0.5);
      const rightSideGeo = extrudeProfile(rightSideShape, 0.032, 0.006, 2);
      rightSideGeo.rotateY(-Math.PI * 0.5);
      rightSideGeo.translate(Wd * 0.5, 0, 0);
      mg.add(new THREE.Mesh(rightSideGeo, bodyMat));

      // Curved Left (-X) Cutaway Window Frame Rails + Optical Glass Panel
      const botRailShape = makeCurvedMagSideShape(curveFwd, 0.045, 0.135, Ln * 0.5);
      const botRailGeo = extrudeProfile(botRailShape, 0.032, 0.005, 2);
      botRailGeo.rotateY(-Math.PI * 0.5);
      botRailGeo.translate(-Wd * 0.5 + 0.032, 0, 0);
      mg.add(new THREE.Mesh(botRailGeo, bodyMat));

      const topRailShape = makeCurvedMagSideShape(curveFwd, 0.045 + Hh - 0.085, 0.045 + Hh, Ln * 0.5);
      const topRailGeo = extrudeProfile(topRailShape, 0.032, 0.005, 2);
      topRailGeo.rotateY(-Math.PI * 0.5);
      topRailGeo.translate(-Wd * 0.5 + 0.032, 0, 0);
      mg.add(new THREE.Mesh(topRailGeo, bodyMat));

      const glassShape = makeCurvedMagSideShape(curveFwd, 0.125, 0.045 + Hh - 0.075, Ln * 0.5 - 0.04);
      const glassGeo = extrudeProfile(glassShape, 0.010, 0, 1);
      glassGeo.rotateY(-Math.PI * 0.5);
      glassGeo.translate(-Wd * 0.5 + 0.015, 0, 0);
      const glassMesh = new THREE.Mesh(glassGeo, glassMat);
      glassMesh.renderOrder = 3;
      mg.add(glassMesh);

      // Magazine Catch Slot Notch on -X side (aligns with receiver magCatchBar when seated!)
      addPart(0.045, 0.11, 0.30, -Wd * 0.5 - 0.005, 0.045 + Hh - 0.22, 0, new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.7 }));

      // Brand-specific curved details
      if (def.style === 'usgi') {
        for (const rz of [-0.42, -0.14, 0.14, 0.42]) {
          const ribS = new THREE.Shape();
          for (let i = 0; i <= 8; i++) {
            const y = 0.12 + (Hh * 0.78) * (i / 8);
            const z = rz + dzAt(y);
            if (i === 0) ribS.moveTo(z - 0.022, y);
            else ribS.lineTo(z - 0.022, y);
          }
          for (let i = 8; i >= 0; i--) {
            const y = 0.12 + (Hh * 0.78) * (i / 8);
            ribS.lineTo(rz + dzAt(y) + 0.022, y);
          }
          ribS.closePath();
          const ribG = extrudeProfile(ribS, 0.022, 0.004, 2);
          ribG.rotateY(-Math.PI * 0.5);
          ribG.translate(Wd * 0.5 + 0.022, 0, 0);
          mg.add(new THREE.Mesh(ribG, bodyMat));
        }
      } else if (isPmag) {
        // Horizontal grip ribs along curved flank
        for (let wy = 0.16; wy <= 0.72; wy += 0.13) {
          addPart(0.032, 0.028, Ln * 0.84, Wd * 0.5 + 0.012, wy, dzAt(wy), bodyMat);
        }
        // Over-insertion stop ridge on rear spine
        addPart(Wd + 0.09, 0.042, 0.20, 0, 0.56, -Ln * 0.48, lipMat);

        // MagLevel translucent amber witness window (y = 0.16..0.58)
        const winShape = makeCurvedMagSideShape(curveFwd, 0.16, 0.58, 0.16);
        const winGeo = extrudeProfile(winShape, 0.014, 0.003, 1);
        winGeo.rotateY(-Math.PI * 0.5);
        winGeo.translate(-Wd * 0.5 + 0.018, 0, 0.05);
        const winMat = new THREE.MeshPhysicalMaterial({
          color: 0xf59e0b,
          emissive: 0x78350f,
          emissiveIntensity: 0.25,
          roughness: 0.12,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        });
        mg.add(new THREE.Mesh(winGeo, winMat));

        // 512x512 Dot-Matrix grip panel on lower body flank
        const dotMat = new THREE.MeshStandardMaterial({
          map: pmagTex.mapTex,
          bumpMap: pmagTex.bumpTex,
          bumpScale: 0.018,
          roughness: 0.62,
          metalness: 0.08,
        });
        const dotPanel = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.28, 0.72), dotMat);
        dotPanel.position.set(-Wd * 0.5 - 0.002, 0.23, curveFwd * 0.55);
        dotPanel.rotation.x = -0.14;
        mg.add(dotPanel);
      } else if (isLancer) {
        // Hardened Brushed-Steel Feed-Lip Wrap Collar (U-saddle covering y = 0.66..0.84 front/rear/top rim)
        const collarR = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, Ln + 0.02), lancerSteelCollarMat);
        collarR.position.set(Wd * 0.5 + 0.002, 0.75, 0);
        const collarF = new THREE.Mesh(new THREE.BoxGeometry(Wd + 0.02, 0.18, 0.034), lancerSteelCollarMat);
        collarF.position.set(0, 0.75, Ln * 0.5 - 0.008);
        const collarB = new THREE.Mesh(new THREE.BoxGeometry(Wd + 0.02, 0.18, 0.034), lancerSteelCollarMat);
        collarB.position.set(0, 0.75, -Ln * 0.5 + 0.008);
        const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.06, Ln + 0.02), lancerSteelCollarMat);
        collarL.position.set(-Wd * 0.5 - 0.001, 0.81, 0);
        mg.add(collarR, collarF, collarB, collarL);
      }

      // Contoured Feed lips (open forward +Z for round stripping)
      const lipShape = new THREE.Shape();
      lipShape.moveTo(0.0, 0.0);
      lipShape.lineTo(0.072, 0.0);
      lipShape.lineTo(0.072, 0.022);
      lipShape.lineTo(0.024, 0.022);
      lipShape.lineTo(0.024, 0.088);
      lipShape.lineTo(0.0, 0.088);
      lipShape.closePath();
      for (const sx of [-1, 1]) {
        const lg = extrudeProfile(lipShape, Ln * 0.62, 0.004, 2);
        lg.translate(0, 0, -Ln * 0.31);
        const lm = new THREE.Mesh(lg, isLancer ? lancerSteelCollarMat : lipMat);
        lm.scale.x = -sx;
        lm.position.set(sx * (Wd * 0.5), 0.045 + Hh + 0.052, -0.24);
        lm.rotation.z = Math.PI;
        mg.add(lm);
      }

      // Staggered UV-mapped engraved cartridges (nose pointing +Z!)
      const rounds = [];
      const stackDrop = def.roundCount === 28 ? 0.088 : 0.0;
      const topY = 0.045 + Hh + 0.045 - stackDrop;
      const topSign = def.roundCount % 2 === 0 ? 1 : -1;
      for (let ri = 0; ri < 3; ri++) {
        const rnd = this.ballistics.createCartridgeMesh();
        rnd.position.set((ri % 2 === 0 ? topSign : -topSign) * this.ballistics.DX, topY - ri * this.ballistics.DY, -0.02);
        mg.add(rnd);
        rounds.push(rnd);
      }

      // Follower & internal spring
      const folY = topY - 2 * this.ballistics.DY - this.ballistics.R - 0.04;
      const follower = addPart(Wd - 0.09, 0.04, Ln - 0.12, 0, folY, 0, new THREE.MeshStandardMaterial({ color: def.followerColor, roughness: 0.48 }));
      follower.rotation.z = topSign * 0.15;

      const springH = Math.max(0.08, folY - 0.08);
      const spPts = [];
      for (let sk = 0; sk <= 36; sk++) {
        const u = sk / 36;
        const a = u * Math.PI * 2 * 3.5;
        spPts.push(new THREE.Vector3(Math.cos(a) * (Wd * 0.34), 0.06 + u * springH, Math.sin(a) * (Ln * 0.35) + dzAt(0.06 + u * springH)));
      }
      const spring = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spPts), 64, 0.016, 8, false),
        this.chromeRampMat
      );
      mg.add(spring);

      mg.position.set(baseX, 0, 0);
      this.magElevatorGroup.add(mg);
      this.magUnits.set(id, {
        group: mg,
        rounds,
        roundBaseYs: rounds.map((r) => r.position.y),
        follower,
        followerBaseY: follower.position.y,
        spring,
        baseX,
      });
    });

    // Bind / Latch Halo Rings at Magwell Throat
    this.bindRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.020, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.0 })
    );
    this.bindRing.rotation.x = Math.PI * 0.5;
    this.bindRing.position.set(0, this.boreY - 0.24, this.magZ);
    this.group.add(this.bindRing);

    this.latchHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.018, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.0 })
    );
    this.latchHalo.rotation.x = Math.PI * 0.5;
    this.latchHalo.position.set(0, this.boreY - 0.24, this.magZ);
    this.group.add(this.latchHalo);

    this.reliefLaserLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.010, 1.06),
      new THREE.MeshBasicMaterial({ color: 0xf4c45a, transparent: true, opacity: 0.0 })
    );
    this.reliefLaserLine.position.set(0, this.boreY - 0.19, this.magZ);
    this.group.add(this.reliefLaserLine);
  }

  _buildBallisticProxies() {
    const rndScale = 0.72; // matches 18x normalized BCG

    // 0) Always-Seated Cutaway 30-Round Magazine during Live 8-Cycle Mode (so rounds NEVER feed from thin air!)
    this.seatedCycleMagGroup = new THREE.Group();
    this.seatedCycleMagGroup.name = 'AR15_SeatedCycleMagazine';
    this.seatedCycleMagGroup.scale.setScalar(rndScale);
    // Seated position matching magRailGroup deployed (y=0.88) + elevator (0.11) + lift (0.502) = 1.492
    this.seatedCycleMagGroup.position.set(0, 1.488, this.magZ);
    const cycMagShellMat = new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.44, metalness: 0.28 });
    const cycMagGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdadce0, roughness: 0.06, metalness: 0.04, clearcoat: 1.0,
      transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
    });
    const Wd = 0.46, Hh = 0.78, Ln = 1.66;
    const curveFwd = 0.16;
    const dzAt = (y) => (y >= 0.44 ? 0 : curveFwd * Math.pow(1 - y / 0.44, 1.65));
    const rightSideShape = makeCurvedMagSideShape(curveFwd, 0.045, 0.045 + Hh, Ln * 0.5);
    const rightSideGeo = extrudeProfile(rightSideShape, 0.032, 0.006, 2);
    rightSideGeo.rotateY(-Math.PI * 0.5);
    rightSideGeo.translate(Wd * 0.5, 0, 0);
    this.seatedCycleMagGroup.add(new THREE.Mesh(rightSideGeo, cycMagShellMat));

    const glassShape = makeCurvedMagSideShape(curveFwd, 0.095, 0.045 + Hh - 0.045, Ln * 0.5 - 0.03);
    const glassGeo = extrudeProfile(glassShape, 0.010, 0, 1);
    glassGeo.rotateY(-Math.PI * 0.5);
    glassGeo.translate(-Wd * 0.5 + 0.015, 0, 0);
    const cycGlass = new THREE.Mesh(glassGeo, cycMagGlassMat);
    cycGlass.renderOrder = 3;
    this.seatedCycleMagGroup.add(cycGlass);

    // Front/rear walls & floorplate on seated cycle magazine
    const frontSpine = new THREE.Mesh(new THREE.BoxGeometry(Wd, Hh, 0.03), cycMagShellMat);
    frontSpine.position.set(0, 0.435, Ln * 0.48);
    const rearSpine = new THREE.Mesh(new THREE.BoxGeometry(Wd, Hh, 0.03), cycMagShellMat);
    rearSpine.position.set(0, 0.435, -Ln * 0.48);
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(Wd + 0.05, 0.04, Ln + 0.05), cycMagShellMat);
    basePlate.position.set(0, 0.025, curveFwd * 0.8);
    this.seatedCycleMagGroup.add(frontSpine, rearSpine, basePlate);

    this.seatedCycleRounds = [];
    const topY = 0.045 + Hh + 0.045;
    for (let ri = 0; ri < 4; ri++) {
      const rnd = this.ballistics.createCartridgeMesh();
      rnd.position.set((ri % 2 === 0 ? 1 : -1) * this.ballistics.DX, topY - ri * this.ballistics.DY, -0.02);
      rnd.userData.baseY = rnd.position.y;
      this.seatedCycleMagGroup.add(rnd);
      this.seatedCycleRounds.push(rnd);
    }
    const cycFollower = new THREE.Mesh(
      new THREE.BoxGeometry(Wd - 0.09, 0.04, Ln - 0.12),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 })
    );
    cycFollower.position.set(0, topY - 3 * this.ballistics.DY - 0.14, 0);
    cycFollower.rotation.z = 0.14;
    this.seatedCycleFollower = cycFollower;
    this.seatedCycleFollowerBaseY = cycFollower.position.y;
    this.seatedCycleMagGroup.add(cycFollower);
    this.group.add(this.seatedCycleMagGroup);

    // 1) Chambering Feed Round (nose pointing +Z toward M4 feed ramps & chamber!)
    this.feedRoundProxy = this.ballistics.createCartridgeMesh();
    this.feedRoundProxy.scale.setScalar(rndScale);
    this.feedRoundProxy.visible = false;
    this.group.add(this.feedRoundProxy);

    // 2) Intact Chambered Round (Locking & pre-ignition)
    this.chamberRoundProxy = this.ballistics.createCartridgeMesh();
    this.chamberRoundProxy.scale.setScalar(rndScale);
    this.chamberRoundProxy.position.set(0, this.boreY, this.boltFaceZ + 0.52);
    this.chamberRoundProxy.visible = false;
    this.group.add(this.chamberRoundProxy);

    // 3) Spent Brass Case in Chamber / Extracting (AFTER copper bullet separates on Firing!)
    this.spentChamberCaseMesh = new THREE.Mesh(this.ballistics.caseGeo, this.ballistics.brassMat);
    this.spentChamberCaseMesh.scale.setScalar(rndScale);
    this.spentChamberCaseMesh.position.set(0, this.boreY, this.boltFaceZ + 0.52);
    this.spentChamberCaseMesh.visible = false;
    this.group.add(this.spentChamberCaseMesh);

    // 4) LIVE FIRED COPPER PROJECTILE (62gr FMJ Bullet separating & streaking down rifled bore & out muzzle!)
    this.firedBulletGroup = new THREE.Group();
    this.firedBulletGroup.name = 'AR15_FiredCopperProjectile';
    this.firedBulletGroup.visible = false;
    this.firedBulletMesh = new THREE.Mesh(this.ballistics.noseGeo, this.ballistics.copperMat);
    this.firedBulletMesh.scale.setScalar(rndScale);
    // Offset so local z=0 centers on the copper bullet itself (noseGeo sits at +0.39*LEN in cartridge space)
    this.firedBulletMesh.position.z = -0.39 * this.ballistics.LEN * rndScale;
    this.firedBulletGroup.add(this.firedBulletMesh);

    // Incandescent propellant plasma tail & supersonic tracer wake behind bullet base!
    const wakeGeo = new THREE.ConeGeometry(0.052, 0.72, 16, 1, true);
    wakeGeo.rotateX(Math.PI * 0.5);
    wakeGeo.translate(0, 0, -0.42);
    this.bulletWakeMesh = new THREE.Mesh(
      wakeGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffb03a,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.firedBulletGroup.add(this.bulletWakeMesh);

    // Supersonic Prandtl-Glauert Optical Mach Shockwave Cone + Precursor Air-Compression Ring!
    this.supersonicShockGroup = new THREE.Group();
    const machConeGeo = new THREE.ConeGeometry(0.38, 0.92, 28, 1, true);
    machConeGeo.rotateX(Math.PI * 0.5); // Apex at nose (+Z), flaring aft (-Z) at Mach angle!
    machConeGeo.translate(0, 0, -0.34);
    this.machConeMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const machConeOuter = new THREE.Mesh(machConeGeo, this.machConeMat);
    const bowRingGeo = new THREE.RingGeometry(0.08, 0.16, 28);
    this.bowShockMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const bowShockRing = new THREE.Mesh(bowRingGeo, this.bowShockMat);
    bowShockRing.position.z = 0.12;
    this.supersonicShockGroup.add(machConeOuter, bowShockRing);
    this.firedBulletGroup.add(this.supersonicShockGroup);

    this.group.add(this.firedBulletGroup);

    // Coaxial Carrier Side Exhaust Gas-Vent Shock Puffs (shooting out -X carrier exhaust ports as bolt unlocks!)
    this.carrierSideVentGroup = new THREE.Group();
    this.carrierSideVentMat = new THREE.MeshBasicMaterial({
      color: 0x38d6f5,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const dz of [-0.62, -0.78]) {
      const ventCone = new THREE.ConeGeometry(0.085, 0.42, 14, 1, true);
      ventCone.rotateZ(Math.PI * 0.5); // Apex at carrier port, flaring outward toward -X!
      ventCone.translate(-0.22, 0, dz);
      this.carrierSideVentGroup.add(new THREE.Mesh(ventCone, this.carrierSideVentMat));
    }
    this.carrierSideVentGroup.visible = false;
    this.carrierPivot.add(this.carrierSideVentGroup);

    // 5) Direct-Impingement Gas Pulse (glowing slug racing BACKWARD up gas port & stainless gas tube into carrier key!)
    this.gasTubePulseMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.026, 0.28, 8, 12),
      new THREE.MeshBasicMaterial({
        color: 0x38d6f5,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.gasTubePulseMesh.rotation.x = Math.PI * 0.5;
    this.gasTubePulseMesh.visible = false;
    this.group.add(this.gasTubePulseMesh);

    // 6) 3-Prong Muzzle Flash Star + Supersonic Mach Shock Ring at Muzzle!
    this.muzzleFlashGroup = new THREE.Group();
    this.muzzleFlashGroup.position.set(0, this.boreY, (this.muzzleZ || (this.boltFaceZ + 3.92)) + 0.30);
    this.muzzleFlashGroup.visible = false;
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffb84d,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coreFlameGeo = new THREE.ConeGeometry(0.11, 0.75, 14);
    coreFlameGeo.rotateX(Math.PI * 0.5);
    coreFlameGeo.translate(0, 0, 0.36);
    this.muzzleFlashGroup.add(new THREE.Mesh(coreFlameGeo, flashMat));
    for (let lobe = 0; lobe < 3; lobe++) {
      const lAng = (lobe / 3) * Math.PI * 2 + 0.52 + Math.PI / 3;
      const lobeGeo = new THREE.ConeGeometry(0.055, 0.46, 10);
      lobeGeo.rotateX(Math.PI * 0.5);
      lobeGeo.translate(0, 0, 0.22);
      const lm = new THREE.Mesh(lobeGeo, flashMat);
      lm.rotation.z = lAng;
      lm.rotation.x = 0.42;
      this.muzzleFlashGroup.add(lm);
    }
    this.machShockRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.016, 10, 32),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.muzzleFlashGroup.add(this.machShockRing);
    this.muzzleFlashLight = new THREE.PointLight(0xffa938, 0.0, 9.0, 1.5);
    this.muzzleFlashGroup.add(this.muzzleFlashLight);
    this.group.add(this.muzzleFlashGroup);

    // 7) Downrange Bullet Trap Impact Halo
    this.targetImpactRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.018, 10, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.targetImpactRing.position.set(0, this.boreY, (this.targetTrapZ || 17.65) - 0.14);
    this.group.add(this.targetImpactRing);

    // Bolt-Over-Base Jammed Cartridge (pmag_30 pre-cut malfunction)
    this.boltOverBaseRound = this.ballistics.createCartridgeMesh();
    this.boltOverBaseRound.scale.setScalar(rndScale);
    this.boltOverBaseRound.position.set(-0.03, this.boreY - 0.06, this.magZ + 0.36);
    this.boltOverBaseRound.rotation.set(-0.42, -0.14, -0.12);
    this.boltOverBaseRound.visible = false;
    this.group.add(this.boltOverBaseRound);

    // Double-Feed Jam Pair (lancer_30 malfunction)
    this.doubleFeedRoundA = this.ballistics.createCartridgeMesh();
    this.doubleFeedRoundA.scale.setScalar(rndScale);
    this.doubleFeedRoundA.position.set(-0.045, this.boreY + 0.02, this.magZ + 0.44);
    this.doubleFeedRoundA.rotation.set(-0.34, -0.18, 0.08);
    this.doubleFeedRoundA.visible = false;
    this.group.add(this.doubleFeedRoundA);

    this.doubleFeedRoundB = this.ballistics.createCartridgeMesh();
    this.doubleFeedRoundB.scale.setScalar(rndScale);
    this.doubleFeedRoundB.position.set(0.065, this.boreY - 0.04, this.magZ + 0.32);
    this.doubleFeedRoundB.rotation.set(-0.56, 0.24, -0.14);
    this.doubleFeedRoundB.visible = false;
    this.group.add(this.doubleFeedRoundB);

    // 8) Spinning Ejected Spent Brass Case (arcs out RIGHT-HAND -X ejection port!)
    this.ejectedBrassMesh = new THREE.Mesh(
      this.ballistics.caseGeo,
      this.ballistics.brassMat
    );
    this.ejectedBrassMesh.scale.setScalar(rndScale);
    this.ejectedBrassMesh.visible = false;
    this.group.add(this.ejectedBrassMesh);
  }

  _buildCncCutterAndSwarf() {
    this.cncCutterRig = new THREE.Group();
    this.cncCutterRig.name = 'AR15_5AxisEndMillRig';
    // Upright 5-axis A/B head (+28.6 deg tilt): collet strictly ON TOP (+Y), 4-flute tip at local (0,0,0)
    this.cncCutterRig.rotation.z = +0.50;
    this.cncCutterRig.visible = false;
    this.group.add(this.cncCutterRig);

    const spindleBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.135, 0.30, 24),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.88, roughness: 0.26 })
    );
    spindleBody.name = 'CNC_SpindleBody';
    spindleBody.position.y = +0.72;
    const colletM = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.105, 0.22, 24),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.90, roughness: 0.24 })
    );
    colletM.position.y = +0.46;
    const nutRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.132, 0.08, 6),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.88, roughness: 0.30 })
    );
    nutRing.position.y = +0.34;
    const toolShank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.10, 16),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.92, roughness: 0.20 })
    );
    toolShank.position.y = +0.26;

    this.endMillFlute = new THREE.Group();
    this.endMillFlute.position.y = 0.0;
    const tialnMat = new THREE.MeshStandardMaterial({
      color: 0xd9a848,
      emissive: 0x92400e,
      emissiveIntensity: 0.16,
      metalness: 0.90,
      roughness: 0.28,
    });
    const coreCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 16), tialnMat);
    coreCyl.position.y = +0.12;
    this.endMillFlute.add(coreCyl);
    for (let fi = 0; fi < 4; fi++) {
      const fPts = [];
      for (let s = 0; s <= 18; s++) {
        const u = s / 18;
        const a = fi * Math.PI * 0.5 + u * Math.PI * 1.4;
        fPts.push(new THREE.Vector3(Math.cos(a) * 0.046, 0.005 + u * 0.230, Math.sin(a) * 0.046));
      }
      this.endMillFlute.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fPts), 20, 0.013, 6, false), tialnMat));
    }
    // Crossed bottom end-cutting teeth at tip (y = +0.007)
    const toothGeo = new THREE.BoxGeometry(0.086, 0.014, 0.016);
    const toothA = new THREE.Mesh(toothGeo, tialnMat);
    toothA.position.y = +0.007;
    const toothB = new THREE.Mesh(toothGeo, tialnMat);
    toothB.position.y = +0.007;
    toothB.rotation.y = Math.PI * 0.5;
    this.endMillFlute.add(toothA, toothB);
    this.cncCutterRig.add(spindleBody, colletM, nutRing, toolShank, this.endMillFlute);

    // 28 Non-Occluding Additive Cutting Sparks (biased away from -X camera lens)
    const cutSpkN = 28;
    const cutSpkPos = new Float32Array(cutSpkN * 3);
    for (let i = 0; i < cutSpkN; i++) {
      this.cutSparkBase.push({
        vx: 0.25 + ((i * 7) % 11) * 0.065,
        vy: 0.18 + (i % 5) * 0.06,
        vz: ((i % 2 === 0 ? 1 : -1) * (0.12 + (i % 4) * 0.07)),
        phase: i / cutSpkN,
      });
    }
    const cutSpkGeo = new THREE.BufferGeometry();
    cutSpkGeo.setAttribute('position', new THREE.BufferAttribute(cutSpkPos, 3));
    this.cutSparkPoints = new THREE.Points(
      cutSpkGeo,
      new THREE.PointsMaterial({
        color: 0xffc63d,
        size: 0.018,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.cutSparkPoints.visible = false;
    this.group.add(this.cutSparkPoints);

    // 18 Curled Helical Metallic Swarf Chips biased toward +X and -Z so lens view stays unobstructed
    const curlPts = [];
    for (let c = 0; c <= 14; c++) {
      const u = c / 14;
      const a = u * Math.PI * 3.2;
      curlPts.push(new THREE.Vector3(Math.cos(a) * 0.016, u * 0.038, Math.sin(a) * 0.016));
    }
    const swarfGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curlPts), 16, 0.005, 5, false);
    const swarfMat = new THREE.MeshStandardMaterial({ color: 0xc0c8d2, metalness: 0.90, roughness: 0.30 });
    for (let i = 0; i < 18; i++) {
      const chip = new THREE.Mesh(swarfGeo, swarfMat);
      chip.visible = false;
      chip.userData = {
        vx: 0.16 + ((i * 5) % 9) * 0.045,
        vy: 0.16 + (i % 4) * 0.065,
        vz: -0.10 - (i % 5) * 0.06,
        phase: i / 18,
      };
      this.group.add(chip);
      this.swarfChips.push(chip);
    }
  }

  _buildStudioAccents() {
    this.primerFlashLight = new THREE.PointLight(0xff9824, 0.0, 4.0, 1.8);
    this.primerFlashLight.position.set(0, this.boreY + 0.05, this.boltFaceZ + 0.25);
    this.group.add(this.primerFlashLight);

    this.gasJetRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.009, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.gasJetRing.position.set(0, this.boreY + 0.24, this.boltFaceZ - 0.36);
    this.group.add(this.gasJetRing);

    this.bcgStudioLight = new THREE.PointLight(0xfff4e0, 1.45, 8.5, 1.5);
    this.bcgStudioLight.position.set(-1.65, this.boreY + 0.55, this.magZ + 0.70);
    this.group.add(this.bcgStudioLight);

    this.cncWorkLight = new THREE.PointLight(0xfff6e5, 0.0, 12.0, 0.95);
    this.cncWorkLight.position.set(-1.95, 2.95, 7.05);
    this.group.add(this.cncWorkLight);

    this.cncPedestalBounce = new THREE.PointLight(0xdbe8ff, 0.0, 11.0, 0.95);
    this.cncPedestalBounce.position.set(-0.75, 1.05, 4.65);
    this.group.add(this.cncPedestalBounce);

    this.bcgRimLight = new THREE.PointLight(0xffbe76, 1.25, 7.5, 1.6);
    this.bcgRimLight.position.set(1.25, this.boreY + 0.75, this.magZ - 0.85);
    this.group.add(this.bcgRimLight);

    // Dedicated -X FCG Pocket Fill Light aimed at lower cutaway pocket (0, 1.72, 5.45)
    this.fcgPocketLight = new THREE.SpotLight(0xfff1dc, 2.95, 6.2, Math.PI * 0.36, 0.75, 1.2);
    this.fcgPocketLight.position.set(-1.55, 1.88, 5.35);
    this.fcgPocketLight.target.position.set(0, 1.72, 5.45);
    this.fcgPocketLight.castShadow = false;
    this.group.add(this.fcgPocketLight, this.fcgPocketLight.target);

    // Subtle -Z Rear Receiver & Trigger Guard Fill Light
    this.rearReceiverFillLight = new THREE.PointLight(0xdbe8ff, 1.75, 6.5, 1.4);
    this.rearReceiverFillLight.position.set(-1.10, 1.95, 3.85);
    this.group.add(this.rearReceiverFillLight);
  }

  _loadSculptedMagwellKit() {
    new GLTFLoader().load(
      './assets/models/ar15_sculpted_magwell_kit.glb',
      (gltf) => {
        if (!gltf?.scene) return;
        const kit = gltf.scene;
        kit.name = 'Blender_SculptedMagwellCollar';
        kit.position.set(0, 1.46, this.magZ);
        kit.traverse((node) => {
          if (!node.isMesh) return;
          // Hide legacy misplaced Sculpted_OctagonalBarrelNut (now properly built into ar15_sculpted_chamber_barrel.glb!)
          if (node.name && node.name.includes('OctagonalBarrelNut')) {
            node.visible = false;
            return;
          }
          node.material = this.darkAnodizedMat;
          node.castShadow = true;
          node.receiveShadow = true;
          this.receiverShellMeshes.push(node);
          this.originalShellMats.set(node, this.darkAnodizedMat);
        });
        if (this.pbrLoaded) kit.visible = false;
        this._legacyOuterShellObjects.push(kit);
        this.group.add(kit);
      },
      undefined,
      () => { /* optional sculpted kit */ }
    );

    // Upgrade flat box magazine followers to Blender 5.3 sculpted 4-way Anti-Tilt Followers!
    new GLTFLoader().load(
      './assets/models/cnc_atc_and_follower_kit.glb?v=20261203d',
      (gltf) => {
        if (!gltf?.scene) return;
        let folTemplate = null;
        gltf.scene.traverse((node) => {
          if (node.isMesh && node.name.includes('Mag_SculptedAntiTiltFollower')) {
            folTemplate = node;
          }
        });
        if (!folTemplate) return;
        for (const [id, unit] of this.magUnits.entries()) {
          const def = MAG_DEFS[id];
          if (!unit?.follower || !def) continue;
          const scFol = folTemplate.clone();
          scFol.material = new THREE.MeshStandardMaterial({
            color: def.followerColor,
            roughness: 0.42,
            metalness: 0.14,
          });
          scFol.position.copy(unit.follower.position);
          scFol.rotation.copy(unit.follower.rotation);
          unit.follower.visible = false;
          unit.group.add(scFol);
          unit.follower = scFol;
        }
        if (this.seatedCycleFollower && this.seatedCycleMagGroup) {
          const cycFol = folTemplate.clone();
          cycFol.material = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.40, metalness: 0.14 });
          cycFol.position.copy(this.seatedCycleFollower.position);
          cycFol.rotation.copy(this.seatedCycleFollower.rotation);
          this.seatedCycleFollower.visible = false;
          this.seatedCycleMagGroup.add(cycFol);
          this.seatedCycleFollower = cycFol;
        }
      },
      undefined,
      () => { /* keep box follower fallback */ }
    );
  }

  _buildTacticalScopeHandguardAndEtches() {
    this.scopeAndHandguardGroup = new THREE.Group();
    this.scopeAndHandguardGroup.name = 'AR15_TacticalLPVO_And_MLOK';
    this.scopeAndHandguardGroup.position.set(0, this.boreY, this.boltFaceZ);
    this.group.add(this.scopeAndHandguardGroup);

    this.scopeOpticGroup = new THREE.Group();
    this.scopeOpticGroup.name = 'AR15_LPVO_ScopeAssembly';
    this.scopeAndHandguardGroup.add(this.scopeOpticGroup);
    this.cadParts.set('AR15_LPVO_ScopeAssembly', this.scopeOpticGroup);

    this.handguardGroup = new THREE.Group();
    this.handguardGroup.name = 'AR15_CutawayMLOKHandguard';
    this.scopeAndHandguardGroup.add(this.handguardGroup);
    this._legacyOuterShellObjects.push(this.handguardGroup);
    this.cadParts.set('AR15_CutawayMLOKHandguard', this.handguardGroup);

    new GLTFLoader().load(
      './assets/models/ar15_lpvo_and_mlok_kit.glb?v=20261203m',
      (gltf) => {
        if (!gltf?.scene) return;
        const meshes = [];
        gltf.scene.traverse((n) => {
          if (n.isMesh) meshes.push(n);
        });
        for (const m of meshes) {
          m.castShadow = true;
          m.receiveShadow = true;
          const nm = m.name || '';
          if (nm.startsWith('Handguard_')) {
            this.handguardGroup.add(m);
            if (nm.startsWith('Handguard_FoldedBUIS')) {
              this._foldedBuisMeshes.push(m);
              if (this.equippedOpticKind === 'irons') m.visible = false;
            }
            this.receiverShellMeshes.push(m);
            this.originalShellMats.set(m, m.material);
          } else {
            this.scopeOpticGroup.add(m);
          }
        }
      },
      undefined,
      () => { /* optional tactical optic kit */ }
    );

    // 1) Illuminated First-Focal-Plane 1-8x24 BDC / MRAD Etched Glass Reticle inside hollow LPVO tube!
    const retCanvas = document.createElement('canvas');
    retCanvas.width = 1024;
    retCanvas.height = 1024;
    const rc = retCanvas.getContext('2d');
    rc.clearRect(0, 0, 1024, 1024);

    // Outer optical field ring & mil-spec stadia posts
    rc.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    rc.lineWidth = 26;
    rc.beginPath();
    rc.arc(512, 512, 488, 0, Math.PI * 2);
    rc.stroke();

    // Heavy 3 / 6 / 9 o'clock outer posts
    rc.strokeStyle = 'rgba(226, 232, 240, 0.92)';
    rc.lineWidth = 8;
    for (const [x0, y0, x1, y1] of [[38, 512, 220, 512], [804, 512, 986, 512], [512, 804, 512, 986]]) {
      rc.beginPath(); rc.moveTo(x0, y0); rc.lineTo(x1, y1); rc.stroke();
    }
    // Fine etched MRAD horizontal & vertical stadia
    rc.lineWidth = 3;
    rc.strokeStyle = 'rgba(226, 232, 240, 0.80)';
    rc.beginPath();
    rc.moveTo(220, 512); rc.lineTo(466, 512);
    rc.moveTo(558, 512); rc.lineTo(804, 512);
    rc.moveTo(512, 140); rc.lineTo(512, 466);
    rc.moveTo(512, 558); rc.lineTo(512, 804);
    rc.stroke();

    // Windage hashmarks & BDC Christmas-Tree Holdover Dots (300m, 400m, 500m, 600m)
    rc.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    rc.fillStyle = 'rgba(56, 214, 245, 0.90)';
    rc.textAlign = 'left';
    rc.textBaseline = 'middle';
    for (let m = 1; m <= 5; m++) {
      const dx = m * 52;
      const tick = m % 2 === 0 ? 14 : 8;
      for (const sgn of [-1, 1]) {
        rc.beginPath();
        rc.moveTo(512 + sgn * dx, 512 - tick);
        rc.lineTo(512 + sgn * dx, 512 + tick);
        rc.stroke();
      }
      const dy = m * 52;
      const wSpan = 12 + m * 14;
      rc.strokeStyle = 'rgba(248, 113, 113, 0.88)';
      rc.beginPath();
      rc.moveTo(512 - wSpan, 512 + dy);
      rc.lineTo(512 + wSpan, 512 + dy);
      rc.stroke();
      if (m <= 4) {
        rc.fillText(`${m + 2}`, 512 + wSpan + 10, 512 + dy);
      }
    }

    // Illuminated Crimson/Amber Daylight-Bright Horseshoe & 1-MOA Center Chevron!
    rc.strokeStyle = '#ef4444';
    rc.shadowColor = '#ef4444';
    rc.shadowBlur = 14;
    rc.lineWidth = 9;
    rc.beginPath();
    rc.arc(512, 512, 38, Math.PI * 0.72, Math.PI * 2.28);
    rc.stroke();

    rc.fillStyle = '#fef08a';
    rc.beginPath();
    rc.arc(512, 512, 5.5, 0, Math.PI * 2);
    rc.fill();
    rc.shadowBlur = 0;

    rc.fillStyle = 'rgba(244, 196, 90, 0.92)';
    rc.font = '800 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    rc.textAlign = 'center';
    rc.fillText('ST-OPTICS 1-8x24 FFP • 5.56 BDC', 512, 108);

    const retTex = new THREE.CanvasTexture(retCanvas);
    retTex.colorSpace = THREE.SRGBColorSpace;
    this.scopeReticleMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.168, 40),
      new THREE.MeshBasicMaterial({
        map: retTex,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.scopeReticleMesh.position.set(0, 0.96, -2.58);
    this.scopeReticleMesh.rotation.y = Math.PI; // Faces shooter looking downrange (+Z)!
    this.scopeOpticGroup.add(this.scopeReticleMesh);

    // 2) Authentic Deep Laser-Etched Receiver Rollmarks, Selector Witness Arcs, Picatinny T-Slots & Barrel Proofs!
    const makeLaserStencilPlane = (wWorld, hWorld, drawFn, cw = 1024, ch = 256) => {
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const g = c.getContext('2d');
      g.clearRect(0, 0, cw, ch);
      drawFn(g, cw, ch);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.04,
        roughness: 0.42,
        metalness: 0.35,
        emissive: 0x94a3b8,
        emissiveMap: tex,
        emissiveIntensity: 0.16,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      return new THREE.Mesh(new THREE.PlaneGeometry(wWorld, hWorld), mat);
    };

    // A) Picatinny T-Slot Laser Numbers along Upper Receiver (-X bevel edge: T2..T12) & Handguard (R14..R22)
    const upperTSlots = makeLaserStencilPlane(3.05, 0.075, (g, w, h) => {
      g.fillStyle = '#e2e8f0';
      g.font = '800 54px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const slots = ['T2', 'T4', 'T6', 'T8', 'T10', 'T12'];
      slots.forEach((lbl, i) => {
        g.fillText(lbl, (w * (i + 0.5)) / slots.length, h * 0.52);
      });
    }, 1024, 96);
    upperTSlots.position.set(-0.176, 0.548, -1.72);
    upperTSlots.rotation.y = -Math.PI * 0.5;
    upperTSlots.rotation.z = 0.0;
    this.scopeAndHandguardGroup.add(upperTSlots);

    const hgTSlots = makeLaserStencilPlane(2.65, 0.070, (g, w, h) => {
      g.fillStyle = '#cbd5e1';
      g.font = '800 50px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const slots = ['R14', 'R16', 'R18', 'R20', 'R22'];
      slots.forEach((lbl, i) => {
        g.fillText(lbl, (w * (i + 0.5)) / slots.length, h * 0.52);
      });
    }, 1024, 96);
    hgTSlots.position.set(-0.174, 0.556, 1.96);
    hgTSlots.rotation.y = -Math.PI * 0.5;
    this.handguardGroup.add(hgTSlots);

    // B) LPVO Scope Tube & Cantilever Mount Laser Etchings (-X right-hand camera side!)
    const scopeEtch = makeLaserStencilPlane(1.18, 0.13, (g, w, h) => {
      g.fillStyle = '#f4c45a';
      g.font = '800 44px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textAlign = 'left';
      g.fillText('ST-OPTICS  1-8x24 FFP', 24, 68);
      g.fillStyle = '#cbd5e1';
      g.font = '700 30px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.fillText('0.1 MRAD  •  ZERO-STOP  •  N2 PURGED', 24, 126);
    }, 1024, 160);
    scopeEtch.position.set(-0.208, 0.96, -0.22);
    scopeEtch.rotation.y = -Math.PI * 0.5;
    this.scopeOpticGroup.add(scopeEtch);

    // C) Barrel Caliber, Twist & Magnetic-Particle Proof Stamp (top-right barrel shoulder)
    const bblStamp = makeLaserStencilPlane(1.05, 0.085, (g) => {
      g.fillStyle = '#cbd5e1';
      g.font = '800 44px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.fillText('5.56 NATO  1/7  MP  4150 CrMoV', 20, 56);
    }, 1024, 96);
    bblStamp.position.set(-0.162, 0.08, 2.92);
    bblStamp.rotation.y = -Math.PI * 0.5;
    this.scopeAndHandguardGroup.add(bblStamp);

    // D) Lower Receiver SAFE / FIRE Selector Markings & Flared Magwell Rollmark (+X wall & -X bevel rim!)
    const selEtchRight = makeLaserStencilPlane(0.46, 0.36, (g) => {
      g.strokeStyle = 'rgba(226, 232, 240, 0.78)';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(256, 210, 92, -Math.PI * 0.98, -Math.PI * 0.48);
      g.stroke();
      g.fillStyle = '#f8fafc';
      g.font = '900 42px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.fillText('SAFE', 18, 218);
      g.fillStyle = '#ef4444';
      g.fillText('FIRE', 198, 72);
    }, 512, 384);
    selEtchRight.position.set(-0.252, -0.68, -2.86);
    selEtchRight.rotation.y = -Math.PI * 0.5;
    this.scopeAndHandguardGroup.add(selEtchRight);

    const magwellRollmarkLeft = makeLaserStencilPlane(1.12, 0.42, (g) => {
      g.strokeStyle = 'rgba(244, 196, 90, 0.65)';
      g.lineWidth = 4;
      g.strokeRect(18, 18, 988, 220);
      g.fillStyle = '#f4c45a';
      g.font = '900 44px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.fillText('SPEED-TAC ENGINEERING', 44, 76);
      g.fillStyle = '#e2e8f0';
      g.font = '700 32px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.fillText('MOD. ST-15 DIGITAL TWIN  •  CAL. 5.56 MM', 44, 134);
      g.fillStyle = '#94a3b8';
      g.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.fillText('U.S. PAT. 11,204,208 B1  •  SER. ST-011204208', 44, 190);
    }, 1024, 256);
    magwellRollmarkLeft.position.set(0.292, -0.52, -1.07);
    magwellRollmarkLeft.rotation.y = Math.PI * 0.5;
    this.scopeAndHandguardGroup.add(magwellRollmarkLeft);

    // Front Magwell Strap Etching (visible from angled Right-Hand Hero Preset 1 & 4!)
    const magwellFrontEtch = makeLaserStencilPlane(0.42, 0.36, (g) => {
      g.fillStyle = '#f4c45a';
      g.font = '900 44px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textAlign = 'center';
      g.fillText('CAL. 5.56', 256, 84);
      g.fillStyle = '#e2e8f0';
      g.font = '800 34px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.fillText('MOD. ST-15', 256, 146);
      g.fillStyle = '#38d6f5';
      g.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.fillText('PAT. 11,204,208', 256, 206);
    }, 512, 256);
    magwellFrontEtch.position.set(0.0, -0.50, -0.34);
    this.scopeAndHandguardGroup.add(magwellFrontEtch);

    // 3) Build Bench Swappable 3D Assemblies (Iron Sights, Red Dot, 4x Prism, Triggers, LW Carrier Flutes, Heavy Barrel Flutes)
    this.opticIronsGroup = new THREE.Group();
    this.opticIronsGroup.name = 'AR15_Optic_IronSights';
    this.opticIronsGroup.visible = false;
    this.scopeAndHandguardGroup.add(this.opticIronsGroup);
    this.cadParts.set('AR15_Optic_IronSights', this.opticIronsGroup);

    this.opticRedDotGroup = new THREE.Group();
    this.opticRedDotGroup.name = 'AR15_Optic_RedDot';
    this.opticRedDotGroup.visible = false;
    this.scopeAndHandguardGroup.add(this.opticRedDotGroup);
    this.cadParts.set('AR15_Optic_RedDot', this.opticRedDotGroup);

    this.opticPrismGroup = new THREE.Group();
    this.opticPrismGroup.name = 'AR15_Optic_Prism4x';
    this.opticPrismGroup.visible = false;
    this.scopeAndHandguardGroup.add(this.opticPrismGroup);
    this.cadParts.set('AR15_Optic_Prism4x', this.opticPrismGroup);

    this.trigEnhancedGroup = new THREE.Group();
    this.trigEnhancedGroup.name = 'Trig_EnhancedGroup';
    this.trigEnhancedGroup.visible = false;
    if (this.triggerPivot) this.triggerPivot.add(this.trigEnhancedGroup);

    this.trigTwoStageGroup = new THREE.Group();
    this.trigTwoStageGroup.name = 'Trig_TwoStageGroup';
    this.trigTwoStageGroup.visible = false;
    if (this.triggerPivot) this.triggerPivot.add(this.trigTwoStageGroup);

    this.trigCassetteBladeGroup = new THREE.Group();
    this.trigCassetteBladeGroup.name = 'Trig_CassetteBladeGroup';
    this.trigCassetteBladeGroup.visible = false;
    if (this.triggerPivot) this.triggerPivot.add(this.trigCassetteBladeGroup);

    this.trigCassetteHousingGroup = new THREE.Group();
    this.trigCassetteHousingGroup.name = 'AR15_FCGAssembly_CassetteHousing';
    this.trigCassetteHousingGroup.visible = false;
    this.scopeAndHandguardGroup.add(this.trigCassetteHousingGroup);

    this.carrierLwFlutesGroup = new THREE.Group();
    this.carrierLwFlutesGroup.name = 'SM_M4_Bolt_Carrier_LWFlutes';
    this.carrierLwFlutesGroup.visible = false;
    if (this.carrierPivot) this.carrierPivot.add(this.carrierLwFlutesGroup);

    this.barrelHeavyFlutesGroup = new THREE.Group();
    this.barrelHeavyFlutesGroup.name = 'SculptedCutawayBarrel_HeavyFlutes';
    this.barrelHeavyFlutesGroup.visible = false;
    this.scopeAndHandguardGroup.add(this.barrelHeavyFlutesGroup);

    // Crisp 2-MOA Glowing Red Dot Emitter Plane inside Micro Red Dot bore!
    const rdCan = document.createElement('canvas');
    rdCan.width = 512; rdCan.height = 512;
    const rdg = rdCan.getContext('2d');
    rdg.clearRect(0, 0, 512, 512);
    const rdGrad = rdg.createRadialGradient(256, 256, 2, 256, 256, 26);
    rdGrad.addColorStop(0.0, 'rgba(255, 250, 240, 1.0)');
    rdGrad.addColorStop(0.28, 'rgba(239, 68, 68, 0.96)');
    rdGrad.addColorStop(1.0, 'rgba(239, 68, 68, 0.0)');
    rdg.fillStyle = rdGrad;
    rdg.beginPath(); rdg.arc(256, 256, 28, 0, Math.PI * 2); rdg.fill();
    const rdTex = new THREE.CanvasTexture(rdCan);
    rdTex.colorSpace = THREE.SRGBColorSpace;
    this.redDotReticleMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.168, 32),
      new THREE.MeshBasicMaterial({ map: rdTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    this.redDotReticleMesh.position.set(0, 0.96, -1.65);
    this.redDotReticleMesh.rotation.y = Math.PI;
    this.opticRedDotGroup.add(this.redDotReticleMesh);

    // Etched 4x32 Combat Prism ACSS Chevron + 100/200/300 yd BDC Reticle Plane!
    const prCan = document.createElement('canvas');
    prCan.width = 512; prCan.height = 512;
    const prg = prCan.getContext('2d');
    prg.clearRect(0, 0, 512, 512);
    prg.strokeStyle = 'rgba(15, 23, 42, 0.90)';
    prg.lineWidth = 14;
    prg.beginPath(); prg.arc(256, 256, 242, 0, Math.PI * 2); prg.stroke();
    // Fiber-illuminated green center chevron!
    prg.strokeStyle = '#22c55e';
    prg.shadowColor = '#22c55e';
    prg.shadowBlur = 10;
    prg.lineWidth = 7;
    prg.beginPath();
    prg.moveTo(234, 276); prg.lineTo(256, 252); prg.lineTo(278, 276);
    prg.stroke();
    prg.shadowBlur = 0;
    // BDC vertical post + 200 & 300 yd stadia bars
    prg.strokeStyle = 'rgba(226, 232, 240, 0.88)';
    prg.lineWidth = 3;
    prg.beginPath();
    prg.moveTo(256, 276); prg.lineTo(256, 420);
    prg.moveTo(240, 312); prg.lineTo(272, 312); // 200 yd
    prg.moveTo(232, 356); prg.lineTo(280, 356); // 300 yd
    prg.stroke();
    prg.fillStyle = '#4ade80';
    prg.font = '800 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    prg.fillText('3', 286, 361);
    const prTex = new THREE.CanvasTexture(prCan);
    prTex.colorSpace = THREE.SRGBColorSpace;
    this.prismReticleMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.160, 32),
      new THREE.MeshBasicMaterial({ map: prTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );
    this.prismReticleMesh.position.set(0, 0.96, -2.35);
    this.prismReticleMesh.rotation.y = Math.PI;
    this.opticPrismGroup.add(this.prismReticleMesh);

    // Gas Block & Gas Tube Swappable Cycle-Twin Assemblies (A6 & A7)
    this.gasBlockRootGroup = new THREE.Group();
    this.gasBlockRootGroup.name = 'AR15_CycleTwin_GasBlockRoot';
    this.gasBlockRootGroup.position.set(0, this.boreY, this.boltFaceZ + this._carbineGasPortOffsetZ);
    this.group.add(this.gasBlockRootGroup);

    this.gasBlockStandardGroup = new THREE.Group();
    this.gasBlockStandardGroup.name = 'gasBlockStandardGroup';
    this.gasBlockAdjustableGroup = new THREE.Group();
    this.gasBlockAdjustableGroup.name = 'gasBlockAdjustableGroup';
    this.gasBlockAdjustableGroup.visible = false;
    this.gasBlockRootGroup.add(this.gasBlockStandardGroup, this.gasBlockAdjustableGroup);

    this.gasTubeRootGroup = new THREE.Group();
    this.gasTubeRootGroup.name = 'AR15_CycleTwin_GasTubeRoot';
    this.gasTubeRootGroup.position.set(0, this.boreY + 0.24, this.boltFaceZ - 0.65);
    this.group.add(this.gasTubeRootGroup);

    this.gasTubeCarbineGroup = new THREE.Group();
    this.gasTubeCarbineGroup.name = 'gasTubeCarbineGroup';
    this.gasTubeMidGroup = new THREE.Group();
    this.gasTubeMidGroup.name = 'gasTubeMidGroup';
    this.gasTubeMidGroup.visible = false;
    this.gasTubeRootGroup.add(this.gasTubeCarbineGroup, this.gasTubeMidGroup);

    // Per-Trigger Sculpted Hammer Groups inside hammerPivot (A1)
    this.hammerVariantGroups = {
      milspec: new THREE.Group(),
      enhanced: new THREE.Group(),
      twostage: new THREE.Group(),
      cassette: new THREE.Group(),
    };
    this.hammerVariantGroups.enhanced.visible = false;
    this.hammerVariantGroups.twostage.visible = false;
    this.hammerVariantGroups.cassette.visible = false;
    if (this.hammerPivot) {
      this.hammerPivot.add(
        this.hammerVariantGroups.milspec,
        this.hammerVariantGroups.enhanced,
        this.hammerVariantGroups.twostage,
        this.hammerVariantGroups.cassette
      );
    }

    // Load Sculpted Bench Parts Kit v2 (A1-A4: Real 4-Trigger FCG + Flat/Curved Shoes, Enclosed Micro Red Dot, Front+Rear BUIS, 4x Prism)
    new GLTFLoader().load(
      './assets/models/ar15_bench_parts_kit.glb?v=20261204b',
      (gltf) => {
        if (!gltf?.scene) return;
        const root = gltf.scene;
        root.traverse((n) => {
          if (!n.isMesh) return;
          const nm = n.name || '';
          const isGlass = nm.includes('LensGlass') || nm.includes('ObjectiveGlass') || nm.includes('OcularGlass') || nm.includes('ClearCanopy');
          n.castShadow = !isGlass;
          n.receiveShadow = !nm.startsWith('Trig_') && !nm.startsWith('Hammer_') && !isGlass;
          if (isGlass && n.material) {
            n.material.transparent = true;
            n.material.depthWrite = false;
          }
          if (nm.includes('_shoeCurved')) this._shoeCurvedMeshes.push(n);
          else if (nm.includes('_shoeFlat')) this._shoeFlatMeshes.push(n);
        });

        const attachNamed = (srcName, targetGrp) => {
          const node = root.getObjectByName(srcName);
          if (node && targetGrp) targetGrp.add(node);
          return Boolean(node);
        };

        attachNamed('opticIronsGroup', this.opticIronsGroup);
        attachNamed('opticRedDotGroup', this.opticRedDotGroup);
        attachNamed('opticPrismGroup', this.opticPrismGroup);
        const hasMilTrig = attachNamed('trigMilspecGroup', this.trigMilspecGroup);
        attachNamed('trigEnhancedGroup', this.trigEnhancedGroup);
        attachNamed('trigTwoStageGroup', this.trigTwoStageGroup);
        attachNamed('trigCassetteBladeGroup', this.trigCassetteBladeGroup);
        attachNamed('trigCassetteHousingGroup', this.trigCassetteHousingGroup);
        attachNamed('carrierLwFlutesGroup', this.carrierLwFlutesGroup);
        attachNamed('barrelHeavyFlutesGroup', this.barrelHeavyFlutesGroup);

        const hamRoot = root.getObjectByName('fcgHammerVariantsGroup');
        if (hamRoot) {
          const hamChildren = [...hamRoot.children];
          for (const hc of hamChildren) {
            const hnm = hc.name || '';
            if (hnm.startsWith('Hammer_Milspec')) this.hammerVariantGroups.milspec.add(hc);
            else if (hnm.startsWith('Hammer_Enhanced')) this.hammerVariantGroups.enhanced.add(hc);
            else if (hnm.startsWith('Hammer_TwoStage')) this.hammerVariantGroups.twostage.add(hc);
            else if (hnm.startsWith('Hammer_Cassette')) this.hammerVariantGroups.cassette.add(hc);
          }
        }

        if (hasMilTrig) {
          this._benchFcgLoaded = true;
          for (const lm of this._legacyTriggerMeshes) lm.visible = false;
          for (const hm of this._legacyHammerMeshes) hm.visible = false;
        }

        // Apply default curved shoe visibility immediately even before bench interaction
        const initFlat = this._activeBenchBuild?.triggerShoe === 'flat';
        for (const m of this._shoeCurvedMeshes) m.visible = !initFlat;
        for (const m of this._shoeFlatMeshes) m.visible = initFlat;

        if (this._activeBenchBuild) {
          this.applyBenchBuild(this._activeBenchBuild, this._activeBenchParts, this._activeBenchStats, { preserveInteractiveState: true });
        }
      },
      undefined,
      () => { /* optional bench parts kit */ }
    );

    // Load Sculpted Cycle-Twin Kit (A5-A7: Carbine/H1/H2/H3 Cutaway Buffers, Standard/Adjustable Gas Blocks, Carbine/Mid Gas Tubes)
    new GLTFLoader().load(
      './assets/models/ar15_cycle_twin_kit.glb?v=20261204b',
      (gltf) => {
        if (!gltf?.scene) return;
        const root = gltf.scene;
        const tubeGlassMat = new THREE.MeshPhysicalMaterial({
          color: 0xdbeafe,
          metalness: 0.68,
          roughness: 0.16,
          transparent: true,
          opacity: 0.68,
        });
        root.traverse((n) => {
          if (n.isMesh) {
            n.castShadow = true;
            n.receiveShadow = true;
            if ((n.name || '').startsWith('GasTube_')) {
              n.material = tubeGlassMat;
            }
          }
          if ((n.name || '').includes('_WeightPuck_')) {
            n.userData.baseZ = n.position.z;
            const match = (n.name || '').match(/_WeightPuck_(\d+)/);
            n.userData.puckIdx = match ? Number(match[1]) : 0;
            this._cycleTwinSlidingPucks.push(n);
          }
        });

        const attachCycleGroup = (srcName, targetGrp) => {
          const node = root.getObjectByName(srcName);
          if (node && targetGrp) {
            node.position.set(0, 0, 0);
            targetGrp.add(node);
            return true;
          }
          return false;
        };

        const loadedBuf = attachCycleGroup('bufferCarbineGroup', this.bufferCarbineGroup)
          && attachCycleGroup('bufferH1Group', this.bufferH1Group)
          && attachCycleGroup('bufferH2Group', this.bufferH2Group)
          && attachCycleGroup('bufferH3Group', this.bufferH3Group);

        if (loadedBuf && this._procBufferFallbackGroup) {
          this._procBufferFallbackGroup.visible = false;
        }

        const loadedGas = attachCycleGroup('gasBlockStandardGroup', this.gasBlockStandardGroup)
          && attachCycleGroup('gasBlockAdjustableGroup', this.gasBlockAdjustableGroup)
          && attachCycleGroup('gasTubeCarbineGroup', this.gasTubeCarbineGroup)
          && attachCycleGroup('gasTubeMidGroup', this.gasTubeMidGroup);

        if (loadedGas) {
          this._cycleTwinKitLoaded = true;
          for (const gm of this._staticBarrelGasMeshes) gm.visible = false;
        }

        if (this._activeBenchBuild) {
          this.applyBenchBuild(this._activeBenchBuild, this._activeBenchParts, this._activeBenchStats, { preserveInteractiveState: true });
        }
      },
      undefined,
      () => { /* optional cycle-twin kit */ }
    );
  }

  _loadPbrModularM4Kit() {
    SpeedTacPbrRifle.loadKit().then((kit) => {
      if (!kit?.nodes) return;
      this.pbrNodes = kit.nodes;
      this.pbrTelemetry = kit.telemetry || null;

      // 1. Upgrade BCG in carrierPivot / boltSpinPivot to Undecimated 16,602-Vert Factory CAD + PBR Normal/Roughness!
      const srcBcg = kit.nodes.Carrier_Group;
      if (srcBcg && this.carrierPivot && this.boltSpinPivot) {
        const bcgScale = 3.05 / 0.1692; // 18.026x normalized studio scale
        const pbrCarrierRoot = new THREE.Group();
        pbrCarrierRoot.name = 'PBR_UndecimatedCarrierRoot';
        pbrCarrierRoot.scale.setScalar(bcgScale);

        const pbrBoltRoot = new THREE.Group();
        pbrBoltRoot.name = 'PBR_UndecimatedBoltRoot';
        pbrBoltRoot.scale.setScalar(bcgScale);

        const carrierPartSet = new Set([
          'SM_M4_Bolt_Carrier',
          'SM_M4_Bolt_Carrier_Key',
          'SM_M4_Bolt_Carrier_Retaining_Pin',
          'SM_M4_Firing_Pin',
          'SM_M4_BoltCarrier_Bolt_001',
          'SM_M4_BoltCarrier_Bolt_002',
        ]);
        const boltPartSet = new Set([
          'SM_M4_Bolt',
          'SM_M4_Bolt_Cam_Pin',
          'SM_BoltRing_001',
          'SM_BoltRing_002',
          'SM_BoltRing_003',
          'SM_M4_Bolt_Extractor',
          'SM_M4_Extractor_Pin',
          'SM_Extractor_Buffer',
          'SM_ExtractorSpring',
          'SM_M4_Bolt_Ejector',
          'SM_M4_Bolt_Ejector_Spring',
          'SM_M4_Ejector_Spring_Pin',
        ]);

        let sampleBcgPbrMat = null;
        srcBcg.traverse((n) => {
          if (!sampleBcgPbrMat && n.isMesh && n.material && n.name === 'SM_M4_Bolt_Carrier') {
            sampleBcgPbrMat = n.material;
          }
        });

        const makeHorologicalCarrierMat = () => new THREE.MeshPhysicalMaterial({
          color: 0xc9d4e3,
          normalMap: sampleBcgPbrMat?.normalMap || this._cncNormalTex || null,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughnessMap: sampleBcgPbrMat?.roughnessMap || this._cncRoughTex || null,
          aoMap: sampleBcgPbrMat?.aoMap || null,
          aoMapIntensity: 0.65,
          roughness: 0.34,
          metalness: 0.80,
          clearcoat: 0.20,
          clearcoatRoughness: 0.32,
          envMapIntensity: 1.65,
        });

        const sharedCarrierMat = makeHorologicalCarrierMat();
        const sharedBoltMat = makeHorologicalCarrierMat();
        const darkPinMat = new THREE.MeshStandardMaterial({ color: 0x242830, metalness: 0.84, roughness: 0.40 });
        const goldCotterMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.90, roughness: 0.28 });

        const newCarrierShells = [];
        let loadedUndecimatedCarrier = false;

        srcBcg.traverse((srcMesh) => {
          if (!srcMesh.isMesh) return;
          const nm = srcMesh.name;
          const inCarrier = carrierPartSet.has(nm);
          const inBolt = boltPartSet.has(nm);
          if (!inCarrier && !inBolt) return;

          const m = srcMesh.clone();
          m.castShadow = true;
          m.receiveShadow = true;
          if (nm === 'SM_M4_Bolt_Carrier' || nm === 'SM_M4_Bolt_Carrier_Key') {
            m.material = sharedCarrierMat;
            if (nm === 'SM_M4_Bolt_Carrier') {
              newCarrierShells.push(m);
              this.originalShellMats.set(m, sharedCarrierMat);
              loadedUndecimatedCarrier = true;
            }
          } else if (nm === 'SM_M4_Bolt_Carrier_Retaining_Pin') {
            m.material = goldCotterMat;
          } else if (nm === 'SM_M4_Ejector_Spring_Pin' || nm === 'SM_M4_Extractor_Pin') {
            m.material = darkPinMat;
          } else {
            m.material = sharedBoltMat;
          }

          if (inCarrier) pbrCarrierRoot.add(m);
          else pbrBoltRoot.add(m);
          this.cadParts.set(nm, m);
        });

        if (loadedUndecimatedCarrier) {
          if (this.carrierScaleRoot) this.carrierScaleRoot.visible = false;
          if (this.boltScaleRoot) this.boltScaleRoot.visible = false;
          this.carrierPivot.add(pbrCarrierRoot);
          this.boltSpinPivot.add(pbrBoltRoot);
          this._normScale = bcgScale;
          this.carrierShellMeshes = newCarrierShells;
          if (!this.carrierFinishMats.includes(sharedCarrierMat)) {
            this.carrierFinishMats.push(sharedCarrierMat);
          }
          this.firingPinMesh = this.cadParts.get('SM_M4_Firing_Pin') || this.firingPinMesh;
          if (this.firingPinMesh) this.firingPinBaseLocal = this.firingPinMesh.position.clone();
          this.camPinMesh = this.cadParts.get('SM_M4_Bolt_Cam_Pin') || this.camPinMesh;
          if (this.camPinMesh) this.camPinBaseLocal = this.camPinMesh.position.clone();
          this.cotterPinMesh = this.cadParts.get('SM_M4_Bolt_Carrier_Retaining_Pin') || this.cotterPinMesh;
          if (this.cotterPinMesh) this.cotterPinBaseLocal = this.cotterPinMesh.position.clone();
          this.extractorMesh = this.cadParts.get('SM_M4_Bolt_Extractor') || this.extractorMesh;
          this.ejectorMesh = this.cadParts.get('SM_M4_Bolt_Ejector') || this.ejectorMesh;
        }
      }

      // 2. Mount 18:1 Photoreal PBR M4A1 Outer Chassis & Windowed 30-Rd Mag on Bay 02 Gunsmith Vise!
      const chassisScale = 18.0;
      const root = new THREE.Group();
      root.name = 'AR15_PBR_ModularChassis_V3';
      root.position.set(0, this.boreY, this.boltFaceZ);
      root.scale.setScalar(chassisScale);
      this.group.add(root);
      this.pbrChassisRoot = root;

      const registerPeelShell = (subtree, peelDirLocalY = 0.006) => {
        if (!subtree) return null;
        const cloned = subtree.clone(true);
        cloned.traverse((n) => {
          if (!n.isMesh) return;
          n.castShadow = !n.material?.transparent;
          n.receiveShadow = !n.material?.transparent;
          if (n.material && typeof n.material.clone === 'function') {
            n.material = n.material.clone();
          }
          n.userData._pbrPeelDirY = peelDirLocalY;
          this.receiverShellMeshes.push(n);
          this.originalShellMats.set(n, n.material);
        });
        return cloned;
      };

      // Upper Receiver (fold ejection-port dust cover cleanly down so ST3 NP3+ carrier is visible!)
      const pbrUpper = registerPeelShell(kit.nodes.Upper_Receiver, +0.006);
      if (pbrUpper) {
        const portCover = pbrUpper.getObjectByName('Upper_Receiver_PortCover');
        if (portCover) {
          const hinge = new THREE.Group();
          hinge.name = 'PBR_DustCoverHinge';
          hinge.position.set(-0.0175, 0.004 - 0.0294, 0);
          pbrUpper.add(hinge);
          portCover.position.set(+0.0175, -(0.004 - 0.0294), 0);
          hinge.add(portCover);
          hinge.rotation.z = 2.68; // Folded cleanly open down right receiver flank!
        }
        root.add(pbrUpper);
      }

      const pbrCh = registerPeelShell(kit.nodes.Charging_Handle, +0.006);
      if (pbrCh) root.add(pbrCh);

      // Lower Receiver ('No_logo' clean forged 7075 PBR!)
      const pbrLower = registerPeelShell(kit.nodes.Lower_Receiver, -0.006);
      if (pbrLower) root.add(pbrLower);

      const pbrBufTube = registerPeelShell(kit.nodes.Buffer_Tube, -0.003);
      if (pbrBufTube) root.add(pbrBufTube);

      const pbrStock = registerPeelShell(kit.nodes.Stock_M4SS, -0.003);
      if (pbrStock) root.add(pbrStock);

      // A2 Pistol Grip (tang-anchored vertical proportion so grip clears y=0.18m pedestal plinth cleanly)
      const pbrGrip = registerPeelShell(kit.nodes.Pistol_Grip_A2, -0.006);
      if (pbrGrip) {
        const gripWrap = new THREE.Group();
        gripWrap.position.set(0, -0.0486, 0);
        gripWrap.scale.set(1.0, 0.62, 1.0);
        pbrGrip.position.set(0, +0.0486, 0);
        gripWrap.add(pbrGrip);
        root.add(gripWrap);
      }

      // Modular Barrels, Flash Hider & Gas Blocks
      this._pbrBarrel145 = registerPeelShell(kit.nodes.Barrel_145_M4, +0.005);
      this._pbrBarrel160 = registerPeelShell(kit.nodes.Barrel_160_HBAR, +0.005);
      if (this._pbrBarrel145) root.add(this._pbrBarrel145);
      if (this._pbrBarrel160) {
        this._pbrBarrel160.visible = false;
        root.add(this._pbrBarrel160);
      }

      this._pbrFlashHider = registerPeelShell(kit.nodes.Flash_Hider_A2, +0.005);
      if (this._pbrFlashHider) root.add(this._pbrFlashHider);

      // V4 Sculpted Blender GLBs mounted directly onto Bay 02 M4A1 top rail & barrel muzzle!
      const v4Hw = kit.v4Hardware || {};
      this._pbrV4Acog = registerPeelShell(v4Hw.acog_ta31, +0.008);
      if (this._pbrV4Acog) {
        this._pbrV4Acog.name = 'Bay02_Mounted_ACOG_TA31';
        this._pbrV4Acog.position.set(0, 0.0265, -0.072);
        this._pbrV4Acog.visible = false;
        root.add(this._pbrV4Acog);
      }
      this._pbrV4Cco = registerPeelShell(v4Hw.cco_m68, +0.008);
      if (this._pbrV4Cco) {
        this._pbrV4Cco.name = 'Bay02_Mounted_CCO_M68';
        this._pbrV4Cco.position.set(0, 0.0265, -0.055);
        this._pbrV4Cco.visible = false;
        root.add(this._pbrV4Cco);
      }
      this._pbrV4Lpvo = registerPeelShell(v4Hw.lpvo_1_6x24, +0.008);
      if (this._pbrV4Lpvo) {
        this._pbrV4Lpvo.name = 'Bay02_Mounted_LPVO_1_6x24';
        this._pbrV4Lpvo.position.set(0, 0.0265, -0.062);
        this._pbrV4Lpvo.visible = false;
        root.add(this._pbrV4Lpvo);
      }
      this._pbrV4Brake = registerPeelShell(v4Hw.brake_3chamber, +0.005);
      if (this._pbrV4Brake) {
        this._pbrV4Brake.name = 'Bay02_Mounted_Brake_3Chamber';
        this._pbrV4Brake.position.set(0, 0, 0.388);
        this._pbrV4Brake.visible = false;
        root.add(this._pbrV4Brake);
      }
      this._pbrV4Suppressor = registerPeelShell(v4Hw.suppressor_qd556, +0.005);
      if (this._pbrV4Suppressor) {
        this._pbrV4Suppressor.name = 'Bay02_Mounted_Suppressor_QD556';
        this._pbrV4Suppressor.position.set(0, 0, 0.435);
        this._pbrV4Suppressor.visible = false;
        root.add(this._pbrV4Suppressor);
      }

      this._pbrGasMk12 = registerPeelShell(kit.nodes.Gas_Block_MK12, +0.005);
      this._pbrGasSight = registerPeelShell(kit.nodes.Gas_Block_Sight, +0.005);
      if (this._pbrGasMk12) root.add(this._pbrGasMk12);
      if (this._pbrGasSight) {
        this._pbrGasSight.visible = false;
        root.add(this._pbrGasSight);
      }

      // Modular Handguards (KAC RIS Quad-Rail 'No_logo' & M4 Carbine Clamshell)
      this._pbrHgKac = registerPeelShell(kit.nodes.Handguard_KAC_RIS, +0.006);
      this._pbrHgCarbine = registerPeelShell(kit.nodes.Handguard_Carbine, +0.006);
      if (this._pbrHgKac) root.add(this._pbrHgKac);
      if (this._pbrHgCarbine) {
        this._pbrHgCarbine.visible = false;
        root.add(this._pbrHgCarbine);
      }

      // Carry Handle & Rear A2 Sight
      this._pbrCarryHandle = registerPeelShell(kit.nodes.Rearsight_Carry_Handle, +0.006);
      this._pbrIronRear = registerPeelShell(kit.nodes.Iron_Sight_A2_Rear, +0.006);
      if (this._pbrCarryHandle) {
        this._pbrCarryHandle.visible = false;
        root.add(this._pbrCarryHandle);
      }
      if (this._pbrIronRear) {
        this._pbrIronRear.visible = false;
        root.add(this._pbrIronRear);
      }

      // Windowed 30-Rd Polymer Mag (14 visible 5.56 brass rounds!) & STANAG 30-Rd Metal Mag
      // Feed-lip anchored at y_local = -0.0066 so top 5.56 round engages Speed-Tac / Flat carrier underside!
      const magScaleY = 0.60;
      this.pbrMagPivot = new THREE.Group();
      this.pbrMagPivot.name = 'PBR_MagSeatingPivot';
      this.pbrMagPivot.position.set(0, -0.0066, 0);
      this.pbrMagPivot.scale.set(1.0, magScaleY, 1.0);
      root.add(this.pbrMagPivot);

      const cloneMagClean = (srcNode) => {
        if (!srcNode) return null;
        const c = srcNode.clone(true);
        c.position.set(0, +0.0066, 0);
        c.traverse((n) => {
          if (n.name && (n.name.startsWith('WindowedMag_Round_') || n.name.startsWith('Stanag_TopRound_'))) {
            // Preserve true 1:1 cylindrical cartridge cross-section inside vertically-fitted vise mag!
            n.scale.y = 1.0 / magScaleY;
          }
          if (!n.isMesh) return;
          const isGlass = Boolean(n.material?.transparent || (n.name && n.name.includes('Glass')));
          n.castShadow = !isGlass;
          n.receiveShadow = !isGlass;
          if (isGlass && n.material) {
            n.material = n.material.clone();
            n.material.transparent = true;
            n.material.opacity = 0.30;
            n.material.depthWrite = false;
            n.renderOrder = 4;
          }
        });
        return c;
      };

      this._pbrMagWindowed = cloneMagClean(kit.nodes.Magazine_Windowed_30);
      this._pbrMagStanag = cloneMagClean(kit.nodes.Magazine_Stanag);
      if (this._pbrMagWindowed) this.pbrMagPivot.add(this._pbrMagWindowed);
      if (this._pbrMagStanag) {
        this._pbrMagStanag.visible = false;
        this.pbrMagPivot.add(this._pbrMagStanag);
      }

      // Hide legacy untextured procedural/cutaway outer boxes now that full PBR M4A1 is live!
      this.pbrLoaded = true;
      for (const legacyObj of this._legacyOuterShellObjects) {
        if (legacyObj) legacyObj.visible = false;
      }

      this.setFinish(this.benchFinishId || this.finish);
      this._syncPbrBuildState();
      this.setPeelDepth(this.peelDepth);
    }).catch((err) => {
      console.warn('[ARLiveCycle3D] Optional PBR M4A1 kit failed to load:', err);
    });
  }

  _syncPbrBuildState() {
    if (!this.pbrLoaded) return;
    const b = this._activeBenchBuild || {};
    const oKind = this.equippedOpticKind || 'lpvo';
    const barrelId = String(b.barrel || 'barrel_standard').toLowerCase();
    const isHeavy16 = barrelId.includes('heavy') || barrelId.includes('16');
    const isLight = barrelId.includes('light');

    if (this._pbrBarrel145) {
      this._pbrBarrel145.visible = !isHeavy16;
      const rs = isLight ? 0.86 : 1.0;
      this._pbrBarrel145.scale.set(rs, rs, 1.0);
    }
    if (this._pbrBarrel160) {
      this._pbrBarrel160.visible = isHeavy16;
    }
    const muzzleAdvZ = isHeavy16 ? 0.0366 : 0.0;
    const rawSupp = String(this._v4SuppressorId || b.suppressor || '').toLowerCase();
    const rawMuzzle = String(this._v4MuzzleDeviceId || b.muzzleDevice || 'muzzle_brake_3chamber').toLowerCase();
    const useSupp = rawSupp.includes('supp') || rawMuzzle.includes('supp');
    const useBrake = !useSupp && (rawMuzzle.includes('brake') || rawMuzzle.includes('3chamber'));
    const hasV4Supp = Boolean(this._pbrV4Suppressor);
    const hasV4Brake = Boolean(this._pbrV4Brake);

    if (this._pbrV4Brake) {
      this._pbrV4Brake.position.set(0, 0, 0.388 + muzzleAdvZ);
      this._pbrV4Brake.visible = useBrake;
    }
    if (this._pbrV4Suppressor) {
      this._pbrV4Suppressor.position.set(0, 0, 0.435 + muzzleAdvZ);
      this._pbrV4Suppressor.visible = useSupp;
    }
    if (this._pbrFlashHider) {
      this._pbrFlashHider.position.z = muzzleAdvZ;
      this._pbrFlashHider.visible = !(useSupp && hasV4Supp) && !(useBrake && hasV4Brake);
    }

    // Sculpted Blender V4 Optics (TA31 ACOG / M68 CCO) mounted on top Picatinny rail
    const isAcog = oKind === 'prism4x';
    const isCco = oKind === 'reddot';
    const isLpvo = (oKind === 'lpvo');
    const hasV4Acog = Boolean(this._pbrV4Acog);
    const hasV4Cco = Boolean(this._pbrV4Cco);
    const hasV4Lpvo = Boolean(this._pbrV4Lpvo);
    if (this._pbrV4Acog) this._pbrV4Acog.visible = isAcog;
    if (this._pbrV4Cco) this._pbrV4Cco.visible = isCco;
    if (this._pbrV4Lpvo) this._pbrV4Lpvo.visible = isLpvo;
    if (this.opticPrismGroup) this.opticPrismGroup.visible = isAcog && !hasV4Acog;
    if (this.opticRedDotGroup) this.opticRedDotGroup.visible = isCco && !hasV4Cco;
    if (this.scopeOpticGroup) this.scopeOpticGroup.visible = isLpvo && !hasV4Lpvo;

    this.v4HardwareState = {
      optic: isAcog ? 'acog_ta31' : (isCco ? 'cco_m68' : (oKind === 'irons' ? 'irons' : 'lpvo')),
      muzzle: useSupp ? 'suppressor_qd556' : (useBrake ? 'brake_3chamber' : 'flash_hider_a2'),
      v4AcogVisible: Boolean(this._pbrV4Acog?.visible),
      v4CcoVisible: Boolean(this._pbrV4Cco?.visible),
      v4BrakeVisible: Boolean(this._pbrV4Brake?.visible),
      v4SuppressorVisible: Boolean(this._pbrV4Suppressor?.visible),
    };

    const explicitHg = String(b.handguard || '').toLowerCase();
    let useCarbineHg = false;
    if (explicitHg.includes('carbine') || explicitHg.includes('rib')) useCarbineHg = true;
    else if (explicitHg.includes('kac') || explicitHg.includes('quad')) useCarbineHg = false;
    else useCarbineHg = isLight || (oKind === 'irons' && this.variant === 'flat');

    if (this._pbrHgKac) this._pbrHgKac.visible = !useCarbineHg;
    if (this._pbrHgCarbine) this._pbrHgCarbine.visible = useCarbineHg;

    const isIrons = oKind === 'irons';
    if (this._pbrCarryHandle) this._pbrCarryHandle.visible = isIrons;
    if (this._pbrIronRear) this._pbrIronRear.visible = false;
    if (this.opticIronsGroup) this.opticIronsGroup.visible = isIrons && !this._pbrCarryHandle;

    if (this._pbrGasSight) this._pbrGasSight.visible = isIrons;
    if (this._pbrGasMk12) this._pbrGasMk12.visible = !isIrons;

    // Magazine visual sync: Windowed 30-Rd Polymer w/ 14 visible 5.56 brass rounds for polymer/windowed mags!
    const useStanag = (this.magId === 'usgi_28');
    if (this._pbrMagWindowed) this._pbrMagWindowed.visible = !useStanag;
    if (this._pbrMagStanag) this._pbrMagStanag.visible = useStanag;
  }

  setMuzzleConfig(deviceOrSuppressorId = 'muzzle_brake_3chamber') {
    const raw = String(deviceOrSuppressorId || 'muzzle_brake_3chamber').toLowerCase();
    if (raw.includes('supp')) {
      this._v4MuzzleDeviceId = 'muzzle_qd_mount';
      this._v4SuppressorId = 'supp_qd_556';
    } else if (raw.includes('flash') || raw.includes('a2')) {
      this._v4MuzzleDeviceId = 'muzzle_a2_flash_hider';
      this._v4SuppressorId = null;
    } else if (raw.includes('qd')) {
      this._v4MuzzleDeviceId = 'muzzle_qd_mount';
      this._v4SuppressorId = null;
    } else {
      this._v4MuzzleDeviceId = 'muzzle_brake_3chamber';
      this._v4SuppressorId = null;
    }
    this._syncPbrBuildState();
    return this.v4HardwareState || null;
  }

  syncV4HardwareOnRifle(buildOrConfig = {}) {
    if (buildOrConfig?.suppressor || String(buildOrConfig?.muzzleDevice || '').includes('supp')) {
      this.setMuzzleConfig('supp_qd_556');
    } else if (buildOrConfig?.muzzleDevice) {
      this.setMuzzleConfig(buildOrConfig.muzzleDevice);
    } else {
      this._syncPbrBuildState();
    }
    return this.v4HardwareState || null;
  }

  // ---------------------------------------------------------------------------
  // Interface Contract 2 Public Control API
  // ---------------------------------------------------------------------------
  setVariant(variant) {
    const norm = (variant === 'flat' || variant === 'slap_flat') ? 'flat' : 'speedtac';
    const changed = norm !== this.variant;
    this.variant = norm;
    this.carrierVariant = norm;
    if (this.flatBlockPlate) this.flatBlockPlate.visible = (norm === 'flat');
    if (this.flatCenterBar) this.flatCenterBar.visible = (norm === 'flat');
    if (this.stockStripL) this.stockStripL.visible = false;
    if (this.stockStripR) this.stockStripR.visible = false;
    if (this.twinPocketGroup) this.twinPocketGroup.visible = (norm === 'speedtac');
    if (this.pocketUnitL) {
      this.pocketUnitL.visible = true;
      this.pocketUnitL.scale.z = 1.0;
      this.pocketUnitL.position.z = this._magLocalZ;
    }
    if (this.pocketUnitR) {
      this.pocketUnitR.visible = true;
      this.pocketUnitR.scale.z = 1.0;
      this.pocketUnitR.position.z = this._magLocalZ;
    }
    if (changed && this._showcaseTime === null && this.mode === 'mag_test') {
      this._magTestPhase = 0.0;
      this._lastClickBeep = false;
    }
    this._refreshMagTelemetry();
  }

  setCarrierVariant(variant) {
    this.setVariant(variant);
  }

  setMode(nextMode) {
    const prevMode = this.mode;
    if (nextMode === 'slap_flat') {
      this.setVariant('flat');
      this.mode = 'mag_test';
    } else if (nextMode === 'slap_speedtac') {
      this.setVariant('speedtac');
      this.mode = 'mag_test';
    } else {
      this.mode = nextMode;
    }
    if (this.mode === 'mag_test') {
      this._manualCycleIdx = null;
      if (this._showcaseTime === null) {
        if (this.magRailGroup) this.magRailGroup.visible = true;
        if (prevMode !== 'mag_test') {
          this._magTestPhase = 0.0;
          this._lastClickBeep = false;
        }
      }
    } else if (prevMode === 'mag_test' && this.mode === 'cycle') {
      this._lastClickBeep = false;
      this._manualMagLift = null;
    }
  }

  setMagazine(magIdOrIdx) {
    let nextId = this.magId;
    if (typeof magIdOrIdx === 'number') {
      const idx = Math.max(0, Math.min(MAG_ORDER.length - 1, Math.round(magIdOrIdx)));
      nextId = MAG_ORDER[idx];
    } else if (typeof magIdOrIdx === 'string' && MAG_DEFS[magIdOrIdx]) {
      nextId = magIdOrIdx;
    }
    const changed = nextId !== this.magId;
    if (changed) {
      this._prevMagIdx = MAG_ORDER.indexOf(this.magId);
      this._curMagIdx = MAG_ORDER.indexOf(nextId);
      this._magSwapFrac = 0.0;
      this.magId = nextId;
      const def = MAG_DEFS[nextId];
      this.roundCount = def.roundCount;
    }
    if (this._showcaseTime === null && this.mode === 'mag_test') {
      this._magTestPhase = 0.0;
      this._lastClickBeep = false;
    }
    this._syncPbrBuildState();
    this._refreshMagTelemetry();
  }

  setRoundCount(count) {
    const c = count === 29 ? 29 : 30;
    this.roundCount = c;
    const topSign = c === 30 ? 1 : -1;
    const unit = this.magUnits.get(this.magId);
    if (unit) {
      unit.rounds.forEach((r, idx) => {
        r.position.x = (idx % 2 === 0 ? topSign : -topSign) * this.ballistics.DX;
      });
    }
  }

  setCyclePhase(phaseIdxOrName, scrubFrac = 0.5) {
    this._showcaseTime = null;
    this._showcaseSnapPending = false;
    this._lastClickBeep = false;
    if (phaseIdxOrName === null || phaseIdxOrName === undefined || phaseIdxOrName === 'auto') {
      this._manualExactFrac = null;
      this._manualCycleIdx = null;
      this.mode = 'cycle';
      this.cyclePaused = false;
      return;
    }
    let idx = -1;
    if (typeof phaseIdxOrName === 'number') {
      idx = Math.max(0, Math.min(7, Math.floor(phaseIdxOrName)));
    } else if (typeof phaseIdxOrName === 'string') {
      const low = phaseIdxOrName.trim().toLowerCase();
      idx = CYCLE_NAMES.findIndex((nm) => nm.toLowerCase() === low || low.includes(nm.toLowerCase()));
    }
    if (idx >= 0) {
      this._manualExactFrac = null;
      this._manualCycleIdx = idx;
      this._manualScrubFrac = clamp01(Number.isFinite(scrubFrac) ? scrubFrac : 0.5);
      this.mode = 'cycle';
    }
  }

  setExactCycleFraction(fracOrNull) {
    this._showcaseTime = null;
    this._showcaseSnapPending = false;
    if (fracOrNull === null || fracOrNull === undefined) {
      this._manualExactFrac = null;
      this.cyclePaused = false;
      return null;
    }
    this._manualCycleIdx = null;
    this._manualExactFrac = ((Number(fracOrNull) % 1) + 1) % 1;
    this.mode = 'cycle';
    this.cyclePaused = true;
    return this._manualExactFrac;
  }

  setPinInsertionProgress(t01) {
    if (t01 === null || t01 === undefined) {
      this._manualPinProgress = null;
    } else {
      this._manualPinProgress = clamp01(t01);
    }
    this._fcgPinsSeated = this._manualPinProgress === null ? true : this._manualPinProgress >= 0.96;
  }

  setCycleSpeed(mult) {
    const num = Number(mult);
    if (!Number.isFinite(num)) return this.cycleSpeed;
    this.cycleSpeed = Math.max(0.1, Math.min(4.0, num));
    return this.cycleSpeed;
  }

  setCyclePaused(paused) {
    this.cyclePaused = Boolean(paused);
    return this.cyclePaused;
  }

  /**
   * Giant Superman X-Ray Vise 1-click indoor firing straight out the open Bay 02 Blast Door.
   * Ensures Ghost Shell X-Ray visibility if desired and triggers a crisp live firing cycle.
   */
  fireSingleShotOutBlastDoor({ slowMo = true, enableXRay = false } = {}) {
    if (enableXRay && typeof this.setXRay === 'function') {
      this.setXRay(true);
    }
    this._manualExactFrac = null;
    this._manualCycleIdx = null;
    this.mode = 'cycle';
    this.cyclePaused = false;
    this.cycleSpeed = slowMo ? 0.35 : 1.0;
    this._cycleTime = 0.38; // Jump right into ignition / firing out the blast door!
    return { mode: this.mode, cycleSpeed: this.cycleSpeed, xray: Boolean(this.xray) };
  }

  setCncCutProgress(t01) {
    if (t01 === null || t01 === undefined) {
      this._manualCncProgress = null;
    } else {
      this._manualCncProgress = clamp01(t01);
    }
    return this._manualCncProgress;
  }

  setFinish(finishId) {
    const raw = String(finishId || '').toLowerCase();
    let f = 'np3';
    if (raw === 'st2' || raw === 'nitride') f = 'nitride';
    else if (raw === 'phosphate') f = 'phosphate';
    else if (raw === 'dlc') f = 'dlc';
    else f = 'np3';

    // Preserve legacy telemetry compatibility ('st2' / 'st3') alongside full 4-finish Bench IDs
    this.finish = f === 'nitride' ? 'st2' : (f === 'np3' ? 'st3' : f);
    this.benchFinishId = f;

    const cfg = CARRIER_FINISHES[f]?.pbr || CARRIER_FINISHES.np3.pbr;

    for (const mat of this.carrierFinishMats) {
      if (!mat) continue;
      if (mat.color) mat.color.setHex(cfg.color);
      mat.roughness = cfg.roughness;
      mat.metalness = cfg.metalness;
      if ('clearcoat' in mat) mat.clearcoat = cfg.clearcoat;
      mat.envMapIntensity = cfg.env;
      mat.needsUpdate = true;
    }
    if (this.carrierEtchMat) {
      this.carrierEtchMat.emissiveIntensity = cfg.etchInt;
    }
    return this.finish;
  }

  applyBenchBuild(build, parts = null, stats = null, opts = {}) {
    if (!build) return;
    const fullStats = stats || evaluateBuildStats(build);
    const resolvedParts = parts || fullStats.parts;
    if (!resolvedParts) return;

    this._activeBenchBuild = fullStats.build || build;
    this._activeBenchParts = resolvedParts;
    this._activeBenchStats = fullStats;
    const b = this._activeBenchBuild;

    // 1. Carrier geometry (Flat vs Speed-Tac Dual-Relief + Lightweight skeleton flutes + Patent plaque)
    const cVis = resolvedParts.carrier?.visual || {};
    if (!opts.preserveInteractiveState) {
      this.setVariant(cVis.variant === 'flat' ? 'flat' : 'speedtac');
    }
    if (this.carrierLwFlutesGroup) {
      this.carrierLwFlutesGroup.visible = Boolean(cVis.lightweightCuts);
    }
    const isSpeedTac = opts.preserveInteractiveState ? (this.variant === 'speedtac') : (b.carrier === 'carrier_speedtac');
    if (this.etchPlaneRight) this.etchPlaneRight.visible = isSpeedTac;
    if (this.etchPlaneLeft) this.etchPlaneLeft.visible = isSpeedTac;

    // 2. Carrier surface finish (Phosphate, Nitride/ST2, NP3/ST3, DLC · PBR read directly from engine catalog!)
    if (!opts.preserveInteractiveState) {
      this.setFinish(b.carrierFinish || 'np3');
    }

    // 3. Trigger group + Hammer variant + Curved vs Flat Shoe (A1)
    const tStyle = resolvedParts.trigger?.visual?.style || 'milspec';
    if (this.trigMilspecGroup) this.trigMilspecGroup.visible = (tStyle === 'milspec');
    if (this.trigEnhancedGroup) this.trigEnhancedGroup.visible = (tStyle === 'enhanced');
    if (this.trigTwoStageGroup) this.trigTwoStageGroup.visible = (tStyle === 'twostage');
    if (this.trigCassetteBladeGroup) this.trigCassetteBladeGroup.visible = (tStyle === 'cassette');
    if (this.trigCassetteHousingGroup) this.trigCassetteHousingGroup.visible = (tStyle === 'cassette');

    if (this.hammerVariantGroups && this._benchFcgLoaded) {
      this.hammerVariantGroups.milspec.visible = (tStyle === 'milspec');
      this.hammerVariantGroups.enhanced.visible = (tStyle === 'enhanced');
      this.hammerVariantGroups.twostage.visible = (tStyle === 'twostage');
      this.hammerVariantGroups.cassette.visible = (tStyle === 'cassette');
    }

    const useFlatShoe = b.triggerShoe === 'flat';
    for (const m of this._shoeCurvedMeshes) m.visible = !useFlatShoe;
    for (const m of this._shoeFlatMeshes) m.visible = useFlatShoe;

    // 4. Optic group (Iron Sights, 1x Enclosed Red Dot / M68 CCO, Fixed 4x TA31 ACOG, 1-8x24 LPVO) (A2-A4)
    const oKind = resolvedParts.optic?.visual?.opticKind || 'lpvo';
    this.equippedOpticKind = oKind;
    if (this.opticIronsGroup) this.opticIronsGroup.visible = (oKind === 'irons');
    if (this.opticRedDotGroup) this.opticRedDotGroup.visible = (oKind === 'reddot') && !this._pbrV4Cco;
    if (this.opticPrismGroup) this.opticPrismGroup.visible = (oKind === 'prism4x') && !this._pbrV4Acog;
    if (this.scopeOpticGroup) this.scopeOpticGroup.visible = (oKind === 'lpvo');
    for (const fb of this._foldedBuisMeshes) {
      fb.visible = (oKind !== 'irons');
    }

    // 5. Barrel profile & Lining finish
    const rScale = resolvedParts.barrel?.visual?.radiusScale ?? 1.0;
    const lining = resolvedParts.lining;
    if (this._sculptedBarrelProfileMeshes) {
      for (const bm of this._sculptedBarrelProfileMeshes) {
        bm.scale.set(rScale, rScale, 1.0);
        if (lining && bm.material && bm.material === this.originalShellMats.get(bm)) {
          bm.material.color.setHex(lining.pbrHex);
          bm.material.roughness = lining.rough;
          bm.material.metalness = lining.metal;
          bm.material.needsUpdate = true;
        }
      }
    }
    if (this.barrelHeavyFlutesGroup) {
      this.barrelHeavyFlutesGroup.visible = Boolean(resolvedParts.barrel?.visual?.heavyFlutes);
    }

    // 6. Magazine selection
    if (resolvedParts.mag?.arMagId && !opts.preserveInteractiveState) {
      this.setMagazine(resolvedParts.mag.arMagId);
    }

    // 7. Cycle-Twin Buffer (Carbine, H1, H2, H3), Gas System (Carbine vs Mid) & Adjustable Gas Block (A5-A7, B5)
    const bufId = b.buffer || 'buffer_h2';
    if (this.bufferCarbineGroup) this.bufferCarbineGroup.visible = (bufId === 'buffer_carbine');
    if (this.bufferH1Group) this.bufferH1Group.visible = (bufId === 'buffer_h1');
    if (this.bufferH2Group) this.bufferH2Group.visible = (bufId === 'buffer_h2');
    if (this.bufferH3Group) this.bufferH3Group.visible = (bufId === 'buffer_h3');

    const isMidGas = b.gasSystem === 'gas_mid';
    const gasOffset = isMidGas ? this._midGasPortOffsetZ : this._carbineGasPortOffsetZ;
    this.gasPortZ = this.boltFaceZ + gasOffset;
    if (this.gasBlockRootGroup) {
      this.gasBlockRootGroup.position.set(0, this.boreY, this.gasPortZ);
    }
    const usesAdjGas = Boolean(fullStats.cycle?.usesAdjustableBlock);
    if (this.gasBlockStandardGroup) this.gasBlockStandardGroup.visible = !usesAdjGas;
    if (this.gasBlockAdjustableGroup) this.gasBlockAdjustableGroup.visible = usesAdjGas;

    if (this.gasTubeCarbineGroup) this.gasTubeCarbineGroup.visible = !isMidGas;
    if (this.gasTubeMidGroup) this.gasTubeMidGroup.visible = isMidGas;

    this._syncPbrBuildState();
    if (this.peelDepth > 0.015) {
      this.setPeelDepth(this.peelDepth);
    }
  }

  setManualMagPush(u01) {
    if (u01 === null || u01 === undefined) {
      this._manualMagLift = null;
      return null;
    }
    const val = clamp01(Number(u01));
    if (this.mode !== 'mag_test') {
      this.setMode('mag_test');
    }
    this._manualMagLift = val;
    return val;
  }

  setClassroomDummyMode(enabled) {
    this.classroomDummyMode = Boolean(enabled);
    const bm = this.ballistics?.brassMat;
    const cm = this.ballistics?.copperMat;
    if (bm && this._origBrassProps) {
      if (this.classroomDummyMode) {
        bm.color.setHex(0x0284c7); // Anodized Safety-Blue classroom dummy body
        bm.roughness = 0.28;
        bm.metalness = 0.72;
        bm.map = null;
      } else {
        bm.color.setHex(this._origBrassProps.colorHex);
        bm.roughness = this._origBrassProps.roughness;
        bm.metalness = this._origBrassProps.metalness;
        bm.map = this._origBrassProps.map;
      }
      bm.needsUpdate = true;
    }
    if (cm && this._origCopperProps) {
      if (this.classroomDummyMode) {
        cm.color.setHex(0xf97316); // Blaze-Orange inert classroom dummy tip
        cm.roughness = 0.34;
        cm.metalness = 0.22;
        cm.map = null;
      } else {
        cm.color.setHex(this._origCopperProps.colorHex);
        cm.roughness = this._origCopperProps.roughness;
        cm.metalness = this._origCopperProps.metalness;
        cm.map = this._origCopperProps.map;
      }
      cm.needsUpdate = true;
    }
    return this.classroomDummyMode;
  }

  setPartsTransferExplode(t01) {
    if (t01 === null || t01 === undefined) {
      this._manualExplodeProgress = null;
    } else {
      this._manualExplodeProgress = clamp01(Number(t01));
    }
    return this._manualExplodeProgress;
  }

  restartMagTestCycle() {
    this._magTestPhase = 0.0;
    this._lastClickBeep = false;
  }

  setXRay(enabled) {
    this.xray = Boolean(enabled);
    this.setPeelDepth(this.xray ? 0.62 : 0.0);
  }

  // Ciechanowski Mechanical-Watch Progressive Peel:
  // 0.0 = Photoreal PBR M4A1 -> 0.55 = PBR Receiver/Handguard Ghosted (exposing solid Speed-Tac ST3 NP3+ 16.6k Carrier + Windowed 30-Rd Mag!) -> 0.85..1.0 = Deep Bolt X-Ray & Split!
  setPeelDepth(u01) {
    const u = clamp01(Number(u01) || 0);
    this.peelDepth = u;
    if (u <= 0.015) {
      this.xray = false;
      for (const m of [...this.carrierShellMeshes, ...this.receiverShellMeshes]) {
        const orig = this.originalShellMats.get(m);
        if (orig) m.material = orig;
        if (m.userData._peelBaseY !== undefined) m.position.y = m.userData._peelBaseY;
      }
      return 0;
    }
    this.xray = u >= 0.45;
    // Stage 1 (0.015..0.48): Dissolve outer PBR receiver, magwell, handguard & buffer shell so Speed-Tac Carrier & Windowed Mag shine!
    const recK = smoothstep(0.015, 0.48, u);
    this.peelReceiverMat.opacity = 0.86 - recK * 0.76; // 0.86 -> 0.10
    for (const m of this.receiverShellMeshes) {
      m.material = this.peelReceiverMat;
      if (m.userData._peelBaseY === undefined) m.userData._peelBaseY = m.position.y;
      const spread = smoothstep(0.65, 1.0, u);
      const dirY = m.userData._pbrPeelDirY !== undefined
        ? m.userData._pbrPeelDirY
        : (/Lower/i.test(m.name || m.parent?.name || '') ? -0.09 : 0.09);
      m.position.y = m.userData._peelBaseY + spread * dirY;
    }
    // Stage 2 (0.72..0.96): Keep Speed-Tac ST3 NP3+ Carrier 100% solid through 0..0.72, then dissolve to expose internal 7-lug bolt & gas rings!
    if (u <= 0.72) {
      for (const m of this.carrierShellMeshes) {
        const orig = this.originalShellMats.get(m);
        if (orig) m.material = orig;
      }
    } else {
      const carK = smoothstep(0.72, 0.96, u);
      this.peelCarrierMat.opacity = 0.88 - carK * 0.75; // 0.88 -> 0.13
      for (const m of this.carrierShellMeshes) {
        m.material = this.peelCarrierMat;
      }
    }
    return u;
  }

  setShowcaseTime(tSec) {
    if (tSec === null || tSec === undefined || !Number.isFinite(tSec)) {
      this._showcaseTime = null;
      this._showcaseSnapPending = false;
      this._lastClickBeep = false;
      this._lastFireBeat = false;
      this._lastEjectBeat = false;
      return;
    }
    const nextT = Math.max(0, Math.min(38.0, tSec));
    if (this._showcaseTime === null || Math.abs(nextT - this._showcaseTime) > 0.10) {
      this._showcaseSnapPending = true;
    }
    this._showcaseTime = nextT;
  }

  toggleCycleOrSlap() {
    if (this.mode === 'cycle') {
      this.setVariant('flat');
      this.setMode('mag_test');
      return 'Testing Closed-Bolt Magazine Compatibility vs Standard Flat Carrier...';
    } else if (this.mode === 'mag_test' && this.variant === 'flat') {
      this.setVariant('speedtac');
      return 'Testing Speed-Tac U.S. Pat. 11,204,208 B1 Dual-Relief Pockets...';
    }
    this.setMode('cycle');
    this.setVariant('speedtac');
    return 'Live AR-15 8-Cycle Function Active.';
  }

  _refreshMagTelemetry() {
    const def = MAG_DEFS[this.magId] || MAG_DEFS.usgi_30;
    const works = this.variant === 'speedtac' ? Boolean(def.speedtacWorks) : Boolean(def.flatWorks);
    this._seatingForceLbs = this.variant === 'speedtac' ? def.speedtacForceLbs : def.flatForceLbs;
    this._magCompatStatus = this.variant === 'speedtac' ? def.speedtacStatus : def.flatStatus;
    if (this.onMagStateChange) {
      this.onMagStateChange({
        variant: this.variant,
        magId: this.magId,
        works,
        status: this._magCompatStatus,
        seatingForceLbs: this._seatingForceLbs,
      });
    }
  }

  getTelemetry() {
    const sc = this._showcaseTime;
    const effectiveMode = sc !== null
      ? (sc >= 9.2 && sc < 23.5 ? (sc >= 16.5 && sc < 19.2 ? 'cnc_cut' : 'mag_test') : 'cycle')
      : this.mode;
    return {
      variant: this.variant,
      finish: this.finish,
      classroomDummyMode: this.classroomDummyMode,
      explodeProgress: this._explodeFrac,
      mode: this.mode,
      effectiveMode,
      magId: this.magId,
      magCompatStatus: this._magCompatStatus,
      cycleName: this._cycleName,
      cycleIdx: this._cycleIdx,
      manualCycleIdx: this._manualCycleIdx,
      xray: Boolean(this.xray),
      peelDepth: this.peelDepth,
      showcaseActive: sc !== null,
      fcgPinsSeated: this._fcgPinsSeated,
      seatingForceLbs: this._seatingForceLbs,
      roundCount: this.roundCount,
      cycleSpeed: this.cycleSpeed,
      cyclePaused: this.cyclePaused,
      manualCncProgress: this._manualCncProgress,
      pbrLoaded: Boolean(this.pbrLoaded),
      pbrTelemetry: this.pbrTelemetry,
    };
  }

  // ---------------------------------------------------------------------------
  // Deterministic 8-Cycle Kinematics Solver
  // ---------------------------------------------------------------------------
  _computeCycleKinematics(cycleFrac) {
    // 8 Phases across cycleFrac in [0, 1):
    // 0: Feeding (0.00..0.14)
    // 1: Chambering (0.14..0.28)
    // 2: Locking 22.5 deg (0.28..0.38)
    // 3: Firing (0.38..0.50)
    // 4: Unlocking 22.5 deg (0.50..0.60)
    // 5: Extracting (0.60..0.72)
    // 6: Ejecting (0.72..0.85)
    // 7: Cocking (0.85..1.00)
    const p = ((cycleFrac % 1) + 1) % 1;
    let phaseIdx = 0;
    let localF = 0;
    let strokeFrac = 0;
    let boltSpin = 0; // 0 = locked, 1 = unlocked 22.5 deg
    let hammerCock = 1.0; // 1 = cocked down, 0 = struck forward
    let triggerPull = 0;
    let fpStrike = 0;
    let fireFlash = 0;
    let feedVis = false, feedU = 0;
    let chamberVis = false;
    let ejectVis = false, ejectU = 0;

    if (p < 0.14) {
      phaseIdx = 0;
      localF = p / 0.14;
      const s = smoothstep(0, 1, localF);
      strokeFrac = 1.0 - s * 0.44; // 1.0 -> 0.56
      boltSpin = 1.0;
      hammerCock = 1.0;
      feedVis = true;
      feedU = s * 0.45;
    } else if (p < 0.28) {
      phaseIdx = 1;
      localF = (p - 0.14) / 0.14;
      const s = smoothstep(0, 1, localF);
      strokeFrac = 0.56 - s * 0.50; // 0.56 -> 0.06
      boltSpin = 1.0;
      hammerCock = 1.0;
      feedVis = s < 0.85;
      feedU = 0.45 + s * 0.55;
      chamberVis = s >= 0.85;
    } else if (p < 0.38) {
      phaseIdx = 2;
      localF = (p - 0.28) / 0.10;
      const s = smoothstep(0, 1, localF);
      strokeFrac = 0.06 * (1.0 - s);
      boltSpin = 1.0 - s; // rotates 22.5 deg into barrel extension locking-lug mortises!
      hammerCock = 1.0;
      chamberVis = true;
    } else if (p < 0.50) {
      phaseIdx = 3;
      localF = (p - 0.38) / 0.12;
      strokeFrac = 0.0;
      boltSpin = 0.0;
      triggerPull = Math.sin(Math.min(1, localF * 1.3) * Math.PI);
      const snap = smoothstep(0.18, 0.42, localF);
      hammerCock = 1.0 - snap; // hammer snaps forward onto firing pin!
      fpStrike = localF > 0.35 ? Math.sin(clamp01((localF - 0.35) / 0.45) * Math.PI) : 0.0;
      fireFlash = localF > 0.40 ? Math.sin(clamp01((localF - 0.40) / 0.55) * Math.PI) : 0.0;
      chamberVis = true;
    } else if (p < 0.60) {
      phaseIdx = 4;
      localF = (p - 0.50) / 0.10;
      const s = smoothstep(0, 1, localF);
      strokeFrac = s * 0.08;
      boltSpin = s; // unlocks 22.5 deg!
      hammerCock = 0.0;
      chamberVis = true;
    } else if (p < 0.72) {
      phaseIdx = 5;
      localF = (p - 0.60) / 0.12;
      const s = smoothstep(0, 1, localF);
      strokeFrac = 0.08 + s * 0.38; // 0.08 -> 0.46
      boltSpin = 1.0;
      hammerCock = smoothstep(0.25, 1.0, localF) * 0.55;
      chamberVis = s < 0.35;
    } else if (p < 0.85) {
      phaseIdx = 6;
      localF = (p - 0.72) / 0.13;
      const s = smoothstep(0, 1, localF);
      strokeFrac = 0.46 + s * 0.38; // 0.46 -> 0.84
      boltSpin = 1.0;
      hammerCock = 0.55 + s * 0.35;
      ejectVis = true;
      ejectU = localF;
    } else {
      phaseIdx = 7;
      localF = (p - 0.85) / 0.15;
      const s = smoothstep(0, 1, localF);
      strokeFrac = 0.84 + s * 0.16; // 0.84 -> 1.00 (buffer spring compressed!)
      boltSpin = 1.0;
      hammerCock = 0.90 + s * 0.10;
      ejectVis = localF < 0.45;
      ejectU = 1.0 + localF;
    }

    return {
      phaseIdx,
      phaseName: CYCLE_NAMES[phaseIdx],
      strokeFrac,
      boltSpin,
      hammerCock,
      triggerPull,
      fpStrike,
      fireFlash,
      feedVis,
      feedU,
      chamberVis,
      ejectVis,
      ejectU,
    };
  }

  _applyPinInsertion(pinT) {
    // pinT in [0..1]:
    // 0.00..0.32 -> Hammer Pin slides -0.78 -> 0 into bore
    // 0.25..0.58 -> Trigger Pin slides -0.78 -> 0 into bore
    // 0.48..0.78 -> Safety Selector slides -0.75 -> 0 and rotates to FIRE
    // 0.65..0.92 -> Anti-Walk Clips snap onto L/R ends
    // 0.72..1.00 -> Firing-Pin Retaining Cotter Pin slides cleanly into carrier bore!
    this._fcgPinsSeated = pinT >= 0.96;

    const hT = smoothstep(0.00, 0.32, pinT);
    const tT = smoothstep(0.25, 0.58, pinT);
    const sT = smoothstep(0.48, 0.78, pinT);
    const cT = smoothstep(0.65, 0.92, pinT);
    const cotT = smoothstep(0.72, 1.00, pinT);

    if (this.hammerPinMesh) this.hammerPinMesh.position.x = -0.82 * (1 - hT);
    if (this.triggerPinMesh) this.triggerPinMesh.position.x = -0.82 * (1 - tT);
    if (this.selectorDrum) {
      this.selectorDrum.position.x = -0.78 * (1 - sT);
      this.selectorDrum.rotation.x = -Math.PI * 0.5 * (1 - sT); // SAFE -> FIRE
    }
    if (this.antiWalkClipL) this.antiWalkClipL.position.x = -0.265 - 0.42 * (1 - cT);
    if (this.antiWalkClipR) this.antiWalkClipR.position.x = 0.265 + 0.42 * (1 - cT);
    if (this.cotterPinMesh && this.cotterPinBaseLocal) {
      // Slide out along -X in carrier local space (which is normalized * 5.5)
      this.cotterPinMesh.position.set(
        this.cotterPinBaseLocal.x - 4.2 * (1 - cotT),
        this.cotterPinBaseLocal.y,
        this.cotterPinBaseLocal.z
      );
    }
  }

  update(dt, elapsed = 0) {
    if (!this.carrierPivot) return;
    const sdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    if (!this.cyclePaused) {
      this.phaseT += sdt * this.cycleSpeed;
    }

    let activeCycleFrac = ((this.phaseT % 2.8) / 2.8);
    let pinT = this._manualPinProgress !== null ? this._manualPinProgress : 1.0;
    let railTarget = this.mode === 'mag_test' ? 1.0 : 0.0;
    let cncCutting = false;
    let cncProg = 0;
    let magLift = 0.98;
    let bindFlash = 0;
    let latchFlash = 0;
    let roundSquash = 0;
    let forceClosedBolt = false;

    // -------------------------------------------------------------------------
    // Unified 38.0s 6-Act Showcase Timeline (when setShowcaseTime active)
    // -------------------------------------------------------------------------
    if (this._showcaseTime !== null) {
      const t = this._showcaseTime;
      if (t < 5.2) {
        // ACT 1: Engraved Ballistics & Macro (Mag rail & CNC docked; bolt partially open to display top engraved copper bullet!)
        this.setVariant('speedtac');
        this.setMagazine('usgi_30');
        railTarget = 0.0; // Temporal Stage Discipline!
        cncCutting = false;
        pinT = 1.0;
        activeCycleFrac = 0.03 + (t / 5.2) * 0.16; // p in [0.03..0.19]: feedRoundProxy stays visible & clear of barrel extension across t=0..5.2s
      } else if (t < 9.2) {
        // ACT 2: FCG Pin Insertion (5.2..6.6s) + Full 8 Cycles of Function (6.6..9.2s)
        this.setVariant('speedtac');
        this.setMagazine('usgi_30');
        railTarget = 0.0; // Temporal Stage Discipline!
        cncCutting = false;
        if (t < 6.6) {
          pinT = (t - 5.2) / 1.4;
          activeCycleFrac = 0.95; // held open while cotter & FCG pins seat
        } else {
          pinT = 1.0;
          activeCycleFrac = ((t - 6.6) / 2.6) % 1.0;
        }
      } else if (t < 16.5) {
        // ACT 3: Pre-Cut Standard Flat BCG · Differential 4-Mag Compatibility (4 x 1.825s = 7.30s)
        this.setVariant('flat');
        railTarget = 1.0;
        cncCutting = false;
        pinT = 1.0;
        forceClosedBolt = true;
        const seg = t - 9.2;
        if (seg < 1.825) this.setMagazine('usgi_28');
        else if (seg < 3.650) this.setMagazine('usgi_30');
        else if (seg < 5.475) this.setMagazine('pmag_30');
        else this.setMagazine('lancer_30');

        const localT = (seg % 1.825) / 1.825;
        this._magTestPhase = localT;
      } else if (t < 23.5) {
        // ACT 4: 5-Axis CNC Dual-Relief Cut (16.5..19.2s) -> Post-Cut ALL 4 Mags Click-Lock (4 x 1.075s = 4.30s)
        railTarget = 1.0;
        pinT = 1.0;
        forceClosedBolt = true;
        if (t < 19.2) {
          this.setVariant('speedtac');
          this.setMagazine('usgi_30');
          cncCutting = true;
          cncProg = (t - 16.5) / 2.7;
          this._magTestPhase = 0.05; // Mag lowered clear while 4-flute end-mill cuts twin -0.100" pockets!
        } else {
          this.setVariant('speedtac');
          cncCutting = false;
          const post = t - 19.2;
          if (post < 1.075) this.setMagazine('usgi_30');
          else if (post < 2.150) this.setMagazine('pmag_30');
          else if (post < 3.225) this.setMagazine('lancer_30');
          else this.setMagazine('usgi_28');
          this._magTestPhase = (post % 1.075) / 1.075;
        }
      } else {
        // ACTS 5-6: Continuous Precision Facility Cycling (Mag rail cleanly tucked/hidden)
        this.setVariant('speedtac');
        this.setMagazine('usgi_30');
        railTarget = 0.0;
        cncCutting = false;
        pinT = 1.0;
        activeCycleFrac = ((t - 23.5) * 0.45) % 1.0;
      }
      const railActive = (t >= 9.2 && t < 23.5);
      railTarget = railActive ? 1.0 : 0.0;
      if (this.magRailGroup) this.magRailGroup.visible = railActive;
    } else {
      // Interactive mode
      if (this._manualExactFrac !== null) {
        activeCycleFrac = this._manualExactFrac;
      } else if (this._manualCycleIdx !== null) {
        const starts = [0.0, 0.14, 0.28, 0.38, 0.50, 0.60, 0.72, 0.85];
        const spans = [0.14, 0.14, 0.10, 0.12, 0.10, 0.12, 0.13, 0.15];
        activeCycleFrac = starts[this._manualCycleIdx] + this._manualScrubFrac * spans[this._manualCycleIdx];
      }
      if (this.mode === 'mag_test') {
        forceClosedBolt = true;
        // Advance cleanly to 1.0 and HOLD so the magazine seats (or blocks) once cleanly without endless bobbing!
        this._magTestPhase = Math.min(1.0, this._magTestPhase + sdt * 0.72);
      }
      if (this.mode === 'cnc_cut') {
        forceClosedBolt = true;
        cncCutting = true;
        cncProg = this._manualCncProgress !== null ? this._manualCncProgress : (elapsed * 0.45) % 1.0;
      }
      if (this.mode === 'parts_transfer') {
        forceClosedBolt = true;
        this._explodePhase = (this._explodePhase + sdt * 0.34) % 1.0;
      }
    }

    // Temporal Stage Deployment for 4-Mag Indexing Rail (deterministic in showcase mode)
    if (this._showcaseTime !== null) {
      this._railDeployFrac = railTarget;
    } else {
      this._railDeployFrac += (railTarget - this._railDeployFrac) * Math.min(1, sdt * 10.0);
    }
    if (this.magRailGroup) {
      this.magRailGroup.position.y = 0.16 + this._railDeployFrac * 0.72; // 0.16 docked -> 0.88 deployed
      if (this._showcaseTime === null) {
        this.magRailGroup.visible = (railTarget > 0.02 || this._railDeployFrac > 0.02);
      }
    }

    // Physical Magwell Swap Lateral Rail Translation (snaps deterministically on showcase jumps)
    this._magSwapFrac = Math.min(1.0, this._magSwapFrac + sdt * 4.5);
    const curUnit = this.magUnits.get(this.magId);
    if (curUnit && this.magElevatorGroup) {
      const targetRailX = -curUnit.baseX;
      if (this._showcaseTime !== null && this._showcaseSnapPending) {
        this.magElevatorGroup.position.x = targetRailX;
        this._magSwapFrac = 1.0;
        this._showcaseSnapPending = false;
      } else {
        this.magElevatorGroup.position.x += (targetRailX - this.magElevatorGroup.position.x) * Math.min(1, sdt * 12.0);
      }
    }

    // Apply Pin Insertion Animation
    this._applyPinInsertion(pinT);

    // -------------------------------------------------------------------------
    // Compute Kinematics (Closed-Bolt Mag Test vs 8-Cycle Function)
    // -------------------------------------------------------------------------
    let kin;
    if (forceClosedBolt) {
      kin = {
        phaseIdx: 2,
        phaseName: 'Closed-Bolt Mag Test',
        strokeFrac: 0.0,
        boltSpin: 0.0,
        hammerCock: 1.0,
        triggerPull: 0.0,
        fpStrike: 0.0,
        fireFlash: 0.0,
        feedVis: false,
        feedU: 0,
        chamberVis: false,
        ejectVis: false,
        ejectU: 0,
      };
    } else {
      kin = this._computeCycleKinematics(activeCycleFrac);
    }
    this._cycleIdx = kin.phaseIdx;
    this._cycleName = kin.phaseName;

    // Magazine Seating & Differential Malfunction Logic
    const def = MAG_DEFS[this.magId] || MAG_DEFS.usgi_30;
    const magWorks = this.variant === 'speedtac' ? Boolean(def.speedtacWorks) : Boolean(def.flatWorks);
    const inShowcase = this._showcaseTime !== null;

    // Show dedicated stationary seated magazine whenever rifle is actively cycling!
    const partsTransferActive = (this._showcaseTime === null && this.mode === 'parts_transfer');
    if (this.seatedCycleMagGroup) {
      const showSeatedCycMag = !this.pbrLoaded && !forceClosedBolt && !cncCutting && !partsTransferActive && this._railDeployFrac < 0.25;
      this.seatedCycleMagGroup.visible = showSeatedCycMag;
      if (showSeatedCycMag && this.seatedCycleRounds) {
        // Animate top round stripping & stack advancing during Feeding/Chambering!
        const stripHide = kin.feedVis && kin.feedU > 0.08;
        const pushUp = kin.phaseIdx >= 5 ? smoothstep(0.60, 0.95, activeCycleFrac) : 1.0;
        this.seatedCycleRounds.forEach((rnd, rIdx) => {
          if (rIdx === 0) {
            rnd.visible = !stripHide;
          } else {
            rnd.visible = true;
            const adv = stripHide ? (1.0 - pushUp) * 0.0 : (kin.feedVis ? kin.feedU * this.ballistics.DY : 0.0);
            rnd.position.y = rnd.userData.baseY + adv * 0.65;
          }
        });
      }
    }

    if (forceClosedBolt && !cncCutting && !partsTransferActive) {
      if (this._manualMagLift !== null && !inShowcase) {
        // Direct Tactile Finger/Mouse Magazine Push Physics!
        const u = this._manualMagLift;
        if (magWorks) {
          magLift = u >= 0.94 ? 1.0 : (u / 0.94);
          roundSquash = magLift * 0.014;
          if (u >= 0.94) {
            latchFlash = 0.85;
            if (!this._lastClickBeep) {
              this._lastClickBeep = true;
              this.audio?.playMagSeat?.(true);
            }
          } else if (u < 0.86) {
            this._lastClickBeep = false;
          }
        } else {
          // Physical brick-wall stop at 0.845 against Standard Flat steel underside!
          if (u <= 0.82) {
            magLift = (u / 0.82) * 0.84;
            roundSquash = magLift * 0.010;
            this._lastClickBeep = false;
          } else {
            const over = (u - 0.82) / 0.18;
            magLift = 0.84 + over * 0.014;
            roundSquash = 0.012 + over * 0.018;
            bindFlash = 0.35 + over * 0.65;
            if (!this._lastClickBeep) {
              this._lastClickBeep = true;
              this.audio?.playMagSeat?.(false);
            }
          }
        }
      } else {
        const mt = this._magTestPhase;
        if (magWorks) {
          // Rises smoothly to 1.0, latches with crisp click, and HOLDS seated in interactive mode!
          if (mt < 0.48) {
            magLift = smoothstep(0, 0.48, mt);
            roundSquash = magLift * 0.012;
          } else if (!inShowcase || mt < 0.88) {
            magLift = 1.0;
            const k = Math.min(1.0, (mt - 0.48) / 0.40);
            latchFlash = Math.exp(-k * 3.2);
            if (!this._lastClickBeep) {
              this._lastClickBeep = true;
              if (!inShowcase) {
                if (this.audio?.playMagSeat) this.audio.playMagSeat(true);
                else if (this.audio?.playGiantMagSeatClick) this.audio.playGiantMagSeatClick(this.group.position);
              }
            }
          } else {
            magLift = 1.0 - smoothstep(0.88, 1.0, mt) * 0.72;
            this._lastClickBeep = false;
          }
        } else {
          // Blocked against flat steel underside (or out-of-spec mag): rises, impacts at 0.85, and HOLDS short of catch!
          if (mt < 0.42) {
            magLift = smoothstep(0, 0.42, mt) * 0.86;
          } else if (!inShowcase || mt < 0.78) {
            const k = Math.min(1.0, (mt - 0.42) / 0.36);
            const impact = Math.sin(k * Math.PI);
            magLift = 0.84 + impact * 0.025;
            roundSquash = 0.015 * Math.max(0.35, impact);
            bindFlash = inShowcase ? impact : Math.max(0.42, impact);
            if (!this._lastClickBeep && k > 0.08) {
              this._lastClickBeep = true;
              if (!inShowcase) {
                if (this.audio?.playMagSeat) this.audio.playMagSeat(false);
                else if (this.audio?.playCutawayClick) this.audio.playCutawayClick(false);
              }
            }
          } else {
            magLift = 0.85 - smoothstep(0.78, 1.0, mt) * 0.52;
            this._lastClickBeep = false;
          }
        }
      }
    } else if (cncCutting) {
      magLift = 0.05;
    } else {
      magLift = this._railDeployFrac > 0.4 ? 0.98 : 0.0;
    }

    // Apply Selected Magazine Elevator Height & Internal Stack Compression
    for (const [id, unit] of this.magUnits.entries()) {
      const isActive = (id === this.magId);
      const liftY = isActive ? (magLift * 0.502) : 0.0;
      unit.group.position.y = liftY;
      unit.group.rotation.z = (isActive && bindFlash > 0.05) ? bindFlash * 0.06 * Math.sin(elapsed * 46) : 0;

      if (isActive) {
        unit.rounds.forEach((r, ri) => {
          const factor = Math.max(0.25, 1.0 - ri * 0.16);
          r.position.y = unit.roundBaseYs[ri] - roundSquash * factor;
        });
        unit.follower.position.y = unit.followerBaseY - roundSquash * 0.55;
        unit.spring.scale.y = Math.max(0.55, 1.0 - roundSquash * 1.45);
      }
    }

    // Sync PBR Windowed 30-Rd / STANAG Mag seating height & closed-bolt interference vibration
    if (this.pbrMagPivot) {
      const showPbrSeated = !cncCutting && !partsTransferActive && (!forceClosedBolt || this._showcaseTime === null);
      this.pbrMagPivot.visible = showPbrSeated;
      if (showPbrSeated) {
        const seatDrop = forceClosedBolt ? ((1.0 - magLift) * 0.028) : 0.0;
        this.pbrMagPivot.position.y = -0.0066 - seatDrop;
        this.pbrMagPivot.rotation.z = (forceClosedBolt && bindFlash > 0.05)
          ? bindFlash * 0.045 * Math.sin(elapsed * 46)
          : 0.0;
      }
    }
    if (this.pbrLoaded && this.magRailGroup && this._showcaseTime === null) {
      this.magRailGroup.visible = false;
    }

    // Apply Receiver Magazine Catch Bar & 2.60mm Shortfall Indicator
    const isLatched = magLift >= 0.95 && magWorks;
    if (this.magCatchBar) {
      this.magCatchBar.position.x = isLatched ? -0.175 : -0.235;
      this.magCatchBar.material.color.setHex(isLatched ? 0x22c55e : (bindFlash > 0.05 ? 0xef4444 : 0xf59e0b));
    }
    if (this.magCatchShortfallIndicator) {
      const showShortfall = forceClosedBolt && !magWorks && bindFlash > 0.08;
      this.magCatchShortfallIndicator.visible = showShortfall;
      this.magCatchShortfallIndicator.material.opacity = showShortfall ? 0.85 : 0.0;
    }

    // -------------------------------------------------------------------------
    // Apply BCG, Bolt 22.5 deg Rotation, Firing Pin, Extractor, Ejector & Buffer!
    // -------------------------------------------------------------------------
    const base = this.carrierPivot.userData.basePos;
    // Cycle-Twin Engine Telemetry (B1 & B2: strokeFracMax, bufferImpactMps, ejectionClock, launchVelocityMps, shortStroke)
    const cyc = this._activeBenchStats?.cycle || null;
    const refCyc = referenceCycle();
    const shortStroke = Boolean(cyc?.shortStroke);
    const strokeCap = cyc?.display?.strokeFracMax ?? 1.0;
    const effStrokeFrac = Math.min(kin.strokeFrac, strokeCap);
    const pNorm = ((activeCycleFrac % 1) + 1) % 1;
    const isLiveCycle = !forceClosedBolt && !cncCutting;

    if (partsTransferActive) {
      this._cycleName = 'Parts Transfer';
      const exp = this._manualExplodeProgress !== null
        ? this._manualExplodeProgress
        : (0.14 + 0.86 * (0.5 - 0.5 * Math.cos(this._explodePhase * Math.PI * 2)));
      this._explodeFrac = exp;
      // Float stripped Speed-Tac carrier out in clear studio space (-X side) for full-span uncropped 360 inspection
      this.carrierPivot.position.set(-1.15, this.boreY + 0.14, 6.85);
      this.carrierPivot.rotation.set(0.04, 0.12, 0.0);
      this.boltSpinPivot.position.set(0, 0, exp * 1.18);
      this.boltSpinPivot.rotation.z = exp * 0.3927;
      const invS = 1.0 / Math.max(0.02, this._normScale || 1.0);
      if (this.camPinMesh && this.camPinBaseLocal) {
        this.camPinMesh.position.set(
          this.camPinBaseLocal.x,
          this.camPinBaseLocal.y + exp * 0.52 * invS,
          this.camPinBaseLocal.z
        );
      }
      if (this.firingPinMesh && this.firingPinBaseLocal) {
        this.firingPinMesh.position.set(
          this.firingPinBaseLocal.x,
          this.firingPinBaseLocal.y,
          this.firingPinBaseLocal.z - exp * 1.38 * invS
        );
      }
      if (this.cotterPinMesh && this.cotterPinBaseLocal) {
        this.cotterPinMesh.position.set(
          this.cotterPinBaseLocal.x - exp * 0.85 * invS,
          this.cotterPinBaseLocal.y,
          this.cotterPinBaseLocal.z
        );
      }
      if (this.explodeDatumGroup) this.explodeDatumGroup.visible = true;
    } else {
      this._explodeFrac = 0;
      if (this.explodeDatumGroup) this.explodeDatumGroup.visible = false;
      this.boltSpinPivot.position.set(0, 0, 0);
      if (this.camPinMesh && this.camPinBaseLocal) {
        this.camPinMesh.position.copy(this.camPinBaseLocal);
      }
      if (this.firingPinMesh && this.firingPinBaseLocal) {
        this.firingPinMesh.position.copy(this.firingPinBaseLocal);
      }
      if (cncCutting) {
        // Present carrier rolled open in clear studio space (-0.92, 2.28, 7.55) so zero lower-receiver parts cross behind plaque!
        this.carrierPivot.position.set(-0.92, 2.28, 7.55);
        this.carrierPivot.rotation.set(0, 0, -Math.PI * 0.84);
        if (this.etchPlaneRight) this.etchPlaneRight.rotation.z = Math.PI;
        if (this.etchPlaneLeft) this.etchPlaneLeft.rotation.z = Math.PI;
      } else {
        this.carrierPivot.position.set(
          base.x,
          base.y + bindFlash * 0.016 * Math.sin(elapsed * 52),
          base.z - effStrokeFrac * this.maxStroke
        );
        this.carrierPivot.rotation.set(0, 0, 0);
        if (this.etchPlaneRight) this.etchPlaneRight.rotation.z = 0;
        if (this.etchPlaneLeft) this.etchPlaneLeft.rotation.z = 0;
      }
      this.boltSpinPivot.rotation.z = kin.boltSpin * 0.3927; // 22.5 deg radial lug lockup!
    }

    // B2: Visible Receiver Buffer-Impact Micro-Shake scaled by stats.cycle.bufferImpactMps!
    const impactMps = cyc?.bufferImpactMps ?? refCyc.vImpact;
    const impactRatio = shortStroke ? 0.0 : (impactMps / Math.max(0.1, refCyc.vImpact));
    if (isLiveCycle && !partsTransferActive && !inShowcase && impactRatio > 0.01 && pNorm >= 0.73 && pNorm <= 0.89) {
      const impU = (pNorm - 0.73) / 0.16;
      const impWave = Math.exp(-impU * 4.2) * Math.sin(impU * Math.PI * 3.0);
      this.group.position.set(0, impWave * 0.0085 * impactRatio, -Math.abs(impWave) * 0.024 * impactRatio);
      this.group.rotation.x = -impWave * 0.0040 * impactRatio;
    } else {
      this.group.position.set(0, 0, 0);
      this.group.rotation.x = 0;
    }

    if (this.extractorPivot) {
      this.extractorPivot.rotation.y = Math.sin(kin.boltSpin * Math.PI) * 0.09;
    }
    if (this.ejectorMesh) {
      if (this.ejectorMesh.userData.baseZ === undefined) this.ejectorMesh.userData.baseZ = this.ejectorMesh.position.z;
      this.ejectorMesh.position.z = this.ejectorMesh.userData.baseZ - (effStrokeFrac < 0.2 ? 0.12 * (1 - effStrokeFrac * 5) : 0);
    }
    if (this.firingPinMesh && !partsTransferActive) {
      if (this.firingPinMesh.userData.baseZ === undefined) this.firingPinMesh.userData.baseZ = this.firingPinMesh.position.z;
      this.firingPinMesh.position.z = this.firingPinMesh.userData.baseZ + kin.fpStrike * 0.24;
    }
    if (this.boltRingPivots && this.boltRingPivots.length > 0) {
      this.boltRingPivots.forEach((rp, idx) => {
        rp.rotation.z = elapsed * (0.4 * (idx % 2 === 0 ? 1 : -1)) + idx * 2.09;
      });
    }

    // Buffer Weight, Sliding Dead-Blow Tungsten/Steel Weights (Carbine/H1/H2/H3) & 11-Coil Buffer Spring!
    const rearDisp = effStrokeFrac * this.maxStroke;
    if (this.bufferWeightMesh) {
      this.bufferWeightMesh.position.z = this._bufWeightBatteryZ - rearDisp;
      const pCyc = pNorm;
      let targetSlide = 0.0;
      if (pCyc >= 0.50 && pCyc < 0.76) targetSlide = +0.044;
      else if (pCyc >= 0.76 && pCyc < 0.94) targetSlide = shortStroke ? +0.012 : (-0.046 * Math.min(1.4, Math.max(0.4, impactRatio)));
      else if (pCyc >= 0.94 || pCyc < 0.30) targetSlide = -0.038;
      else targetSlide = +0.046 * Math.exp(-Math.max(0, pCyc - 0.32) * 8.0);

      if (this._manualExactFrac !== null || this._manualCycleIdx !== null || this.cyclePaused) {
        this._h2SlideOffset = targetSlide;
      } else {
        this._h2SlideOffset += (targetSlide - this._h2SlideOffset) * Math.min(1.0, sdt * 20.0);
      }
      if (this.h2SlidingWeights && this.h2SlidingWeights.length > 0) {
        this.h2SlidingWeights.forEach((pw, wi) => {
          const stagger = 1.0 - wi * 0.14;
          pw.position.z = pw.userData.baseZ + this._h2SlideOffset * stagger;
        });
      }
      if (this._cycleTwinSlidingPucks && this._cycleTwinSlidingPucks.length > 0) {
        for (const puck of this._cycleTwinSlidingPucks) {
          const stagger = 1.0 - (puck.userData.puckIdx || 0) * 0.14;
          puck.position.z = puck.userData.baseZ + this._h2SlideOffset * stagger;
        }
      }
    }
    if (this.bufferSpringMesh) {
      const compressedLen = Math.max(0.55, this._bufSpringLenBattery - rearDisp);
      this.bufferSpringMesh.scale.set(1, 1, compressedLen / this._bufSpringLenBattery);
    }

    // Subtle Optic Recoil Micro-Impulse at Ignition
    if (this.scopeOpticGroup) {
      this.scopeOpticGroup.position.z = -kin.fireFlash * 0.018;
      this.scopeOpticGroup.rotation.x = -kin.fireFlash * 0.0045;
    }

    // FCG Hammer, Trigger Shoe & Disconnector Hook Kinematics
    if (this.hammerPivot) this.hammerPivot.rotation.x = -kin.hammerCock * 1.15;
    if (this.triggerPivot) this.triggerPivot.rotation.x = kin.triggerPull * 0.22;
    if (this.disconnectorHook) this.disconnectorHook.rotation.x = -kin.hammerCock * 0.16;

    // -------------------------------------------------------------------------
    // Ballistic Feed, Chambering, Live Projectile Separation, Gas Pulse & Ejection Clock!
    // -------------------------------------------------------------------------
    this._activeCycleFrac = pNorm;
    this._lastKin = kin;

    if (this.feedRoundProxy) {
      this.feedRoundProxy.visible = kin.feedVis && isLiveCycle;
      if (this.feedRoundProxy.visible) {
        const fu = kin.feedU;
        this.feedRoundProxy.position.set(
          -0.025 * (1 - fu),
          (this.boreY - 0.24) + fu * 0.24,
          this.magZ + fu * (this.boltFaceZ + 0.52 - this.magZ)
        );
        this.feedRoundProxy.rotation.set(-0.22 * Math.sin(fu * Math.PI), 0, 0);
      }
    }

    // Intact round in chamber BEFORE primer ignition (pNorm < 0.425)
    const preIgnitionChamber = isLiveCycle && kin.chamberVis && pNorm < 0.425;
    if (this.chamberRoundProxy) {
      this.chamberRoundProxy.visible = preIgnitionChamber;
    }

    // Spent empty brass case in chamber / extracting AFTER bullet separates (0.425 <= pNorm < 0.72)
    if (this.spentChamberCaseMesh) {
      const showSpentCase = isLiveCycle && pNorm >= 0.425 && pNorm < 0.72;
      this.spentChamberCaseMesh.visible = showSpentCase;
      if (showSpentCase) {
        // Pulls straight rearward with the bolt face during Unlocking & Extracting!
        const caseZ = (this.boltFaceZ + 0.52) - effStrokeFrac * this.maxStroke;
        this.spentChamberCaseMesh.position.set(0, this.boreY, caseZ);
      }
    }

    // LIVE COPPER PROJECTILE SEPARATION, RIFLED BORE FLIGHT, MUZZLE FLASH & TARGET IMPACT!
    const muzzleZ = this.muzzleZ || (this.boltFaceZ + 3.92);
    const trapZ = (this.targetTrapZ || 17.65) - 0.16;
    const bulletStartZ = this.boltFaceZ + 0.92;

    if (this.firedBulletGroup) {
      const bulletActive = isLiveCycle && pNorm >= 0.425 && pNorm <= 0.62;
      this.firedBulletGroup.visible = bulletActive;
      if (bulletActive) {
        const bu = clamp01((pNorm - 0.425) / 0.195);
        // 0..0.52: Accelerates down cutaway 1:7" rifled barrel; 0.52..1.0: Supersonic free flight to downrange bullet trap!
        let bz;
        if (bu <= 0.52) {
          const k = Math.pow(bu / 0.52, 1.35);
          bz = bulletStartZ + k * (muzzleZ + 0.25 - bulletStartZ);
        } else {
          const k = (bu - 0.52) / 0.48;
          bz = (muzzleZ + 0.25) + k * (trapZ - (muzzleZ + 0.25));
        }
        this.firedBulletGroup.position.set(0, this.boreY, bz);
        // Rapid right-hand 1:7" axial gyroscopic spin!
        this.firedBulletMesh.rotation.z = -bu * Math.PI * 14.0;
        if (this.bulletWakeMesh) {
          this.bulletWakeMesh.visible = !this.classroomDummyMode;
          this.bulletWakeMesh.scale.set(1, 1, 0.6 + bu * 1.1);
          this.bulletWakeMesh.material.opacity = (1.0 - smoothstep(0.78, 1.0, bu)) * 0.82;
        }
        if (this.supersonicShockGroup) {
          const showShock = Boolean(this.shockwavesEnabled && !this.classroomDummyMode);
          this.supersonicShockGroup.visible = showShock;
          if (showShock) {
            const freeAir = smoothstep(0.42, 0.56, bu); // Blossoms into full Mach cone as projectile clears muzzle!
            const fadeEnd = 1.0 - smoothstep(0.84, 1.0, bu);
            this.supersonicShockGroup.scale.set(0.45 + freeAir * 0.95, 0.45 + freeAir * 0.95, 0.6 + freeAir * 0.85);
            this.machConeMat.opacity = (0.16 + freeAir * 0.36) * fadeEnd;
            this.bowShockMat.opacity = (0.35 + freeAir * 0.45) * fadeEnd;
          }
        }
      }
    }

    // Coaxial Carrier Side Exhaust Gas-Vent Shock Puffs (pNorm 0.50..0.58 as internal piston vents!)
    if (this.carrierSideVentGroup) {
      const ventOn = isLiveCycle && this.shockwavesEnabled && !this.classroomDummyMode && pNorm >= 0.495 && pNorm <= 0.585;
      this.carrierSideVentGroup.visible = ventOn;
      if (ventOn) {
        const vu = clamp01((pNorm - 0.495) / 0.090);
        const vBell = Math.sin(vu * Math.PI);
        this.carrierSideVentGroup.scale.set(0.6 + vu * 0.85, 0.7 + vBell * 0.5, 0.7 + vBell * 0.5);
        this.carrierSideVentMat.opacity = vBell * 0.55;
      }
    }

    // Direct-Impingement Gas Pulse racing BACKWARD through stainless gas tube (pNorm 0.465..0.525)!
    if (this.gasTubePulseMesh) {
      const gasActive = isLiveCycle && !this.classroomDummyMode && pNorm >= 0.465 && pNorm <= 0.525;
      this.gasTubePulseMesh.visible = gasActive;
      if (gasActive) {
        const gu = clamp01((pNorm - 0.465) / 0.060);
        const gzStart = this.gasPortZ || (this.boltFaceZ + 2.30);
        const gzEnd = this.boltFaceZ - 0.65;
        this.gasTubePulseMesh.position.set(0, this.boreY + 0.24, gzStart + (gzEnd - gzStart) * gu);
        this.gasTubePulseMesh.material.opacity = Math.sin(gu * Math.PI) * 0.92;
      }
    }

    // 3-Prong Muzzle Flash & Supersonic Mach Shock Ring as bullet clears muzzle (pNorm ~ 0.515..0.575)
    if (this.muzzleFlashGroup) {
      const mfActive = isLiveCycle && !this.classroomDummyMode && pNorm >= 0.515 && pNorm <= 0.585;
      this.muzzleFlashGroup.visible = mfActive;
      if (mfActive) {
        const mu = clamp01((pNorm - 0.515) / 0.070);
        const flare = Math.sin(mu * Math.PI);
        const sc = 0.55 + flare * 0.95;
        this.muzzleFlashGroup.scale.setScalar(sc);
        this.muzzleFlashGroup.rotation.z = elapsed * 24.0;
        if (this.muzzleFlashLight) this.muzzleFlashLight.intensity = flare * 7.5;
        if (this.machShockRing) {
          this.machShockRing.scale.setScalar(0.8 + mu * 2.8);
          this.machShockRing.position.z = mu * 0.45;
          this.machShockRing.material.opacity = (1.0 - mu) * 0.72;
        }
      } else if (this.muzzleFlashLight) {
        this.muzzleFlashLight.intensity = 0;
      }
    }

    // Downrange Target Trap Spark Halo on bullet impact (pNorm ~ 0.61..0.68)
    if (this.targetImpactRing) {
      const impActive = isLiveCycle && !this.classroomDummyMode && pNorm >= 0.61 && pNorm <= 0.69;
      this.targetImpactRing.visible = impActive;
      if (impActive) {
        const iu = clamp01((pNorm - 0.61) / 0.08);
        this.targetImpactRing.scale.setScalar(0.7 + iu * 2.4);
        this.targetImpactRing.material.opacity = (1.0 - iu) * 0.85;
      }
    }

    // B1: Spent Brass Ejection · thrown along stats.cycle.ejectionClock (1.0..5.0 decimal hours, 12:00 = +Z muzzle, 3:00 = -X right)
    // with speed scaled by stats.cycle.launchVelocityMps; shortStroke dribbles weakly out at 5:00!
    if (this.ejectedBrassMesh) {
      this.ejectedBrassMesh.visible = kin.ejectVis && isLiveCycle;
      if (this.ejectedBrassMesh.visible) {
        const eu = kin.ejectU;
        const clockHours = shortStroke ? 5.0 : (cyc?.ejectionClock ?? CYCLE.clock_at_ref);
        const theta = (clockHours / 12.0) * Math.PI * 2.0;
        const dirX = -Math.sin(theta);
        const dirZ = Math.cos(theta);
        const vScale = (cyc?.launchVelocityMps ?? refCyc.v0) / Math.max(0.1, refCyc.v0);

        if (shortStroke) {
          // Weak dribble over ejection port lip at 5:00
          const dribDist = 0.42;
          this.ejectedBrassMesh.position.set(
            -0.28 + dirX * eu * dribDist,
            this.boreY + 0.08 + Math.sin(Math.min(1, eu) * Math.PI) * 0.11 - eu * eu * 1.18,
            (this.boltFaceZ - 0.55) + dirZ * eu * dribDist
          );
          this.ejectedBrassMesh.rotation.set(eu * 3.8, -eu * 2.4, -eu * 4.6);
        } else {
          const horizRange = 1.72 * vScale;
          const loftArc = 0.58 * Math.min(1.4, Math.max(0.6, vScale));
          this.ejectedBrassMesh.position.set(
            -0.30 + dirX * eu * horizRange,
            this.boreY + 0.14 + Math.sin(Math.min(1, eu) * Math.PI) * loftArc - eu * eu * 0.68,
            (this.boltFaceZ - 0.55) + dirZ * eu * horizRange
          );
          this.ejectedBrassMesh.rotation.set(eu * 12.0 * vScale, -eu * 8.5 * vScale, -eu * 15.0 * vScale);
        }
      }
    }

    // Distinct Malfunction Visuals (pmag_30 Bolt-Over-Base vs lancer_30 Double-Feed Jam!)
    const showJam = forceClosedBolt && !magWorks && bindFlash > 0.06;
    if (this.boltOverBaseRound) {
      this.boltOverBaseRound.visible = showJam && def.failMode === 'bolt_over_base';
      if (this.boltOverBaseRound.visible) {
        this.boltOverBaseRound.rotation.z = 0.12 + 0.05 * Math.sin(elapsed * 42);
      }
    }
    const showDoubleFeed = showJam && def.failMode === 'double_feed';
    if (this.doubleFeedRoundA && this.doubleFeedRoundB) {
      this.doubleFeedRoundA.visible = showDoubleFeed;
      this.doubleFeedRoundB.visible = showDoubleFeed;
    }

    // Primer Flash & Gas-Key Impulse Ring
    const flashSuppress = this.classroomDummyMode ? 0.0 : 1.0;
    if (this.primerFlashLight) this.primerFlashLight.intensity = kin.fireFlash * 5.8 * flashSuppress;
    if (this.gasJetRing) {
      this.gasJetRing.material.opacity = kin.fireFlash * 0.75 * flashSuppress;
      this.gasJetRing.scale.setScalar(0.8 + kin.fireFlash * 0.85);
    }

    // Audio hooks for firing & brass ejection (interactive mode only; showcase uses _sync6ActFoley)
    if (this.audio && this._showcaseTime === null) {
      if (kin.fireFlash > 0.6 && !this._lastFireBeat) {
        this._lastFireBeat = true;
        if (this.audio.playSearHammerSnap) this.audio.playSearHammerSnap();
      } else if (kin.fireFlash < 0.15) {
        this._lastFireBeat = false;
      }
      if (kin.ejectVis && !this._lastEjectBeat) {
        this._lastEjectBeat = true;
        if (this.audio.playBrassEjectClink) this.audio.playBrassEjectClink();
      } else if (!kin.ejectVis) {
        this._lastEjectBeat = false;
      }
    }

    // -------------------------------------------------------------------------
    // Live 5-Axis Carbide End-Mill Cutting Twin -0.100" Pockets + Progressive Reveal!
    // -------------------------------------------------------------------------
    if (this.cncWorkLight) {
      this.cncWorkLight.intensity = cncCutting ? 1.35 : 0.0;
    }
    if (this.cncPedestalBounce) {
      this.cncPedestalBounce.intensity = cncCutting ? 1.15 : 0.0;
    }
    if (this.cncCutterRig && this.endMillFlute) {
      this.cncCutterRig.visible = cncCutting;
      if (this.cutSparkPoints) this.cutSparkPoints.visible = cncCutting;
      for (const chip of this.swarfChips) chip.visible = cncCutting;

      if (cncCutting) {
        const p1 = clamp01(cncProg / 0.35);
        const p2 = clamp01((cncProg - 0.38) / 0.36);

        let sx = -1;
        let zLocal = this._magLocalZ;
        let lift = 0;
        if (cncProg <= 0.35) {
          sx = -1;
          zLocal = this._magLocalZ - 0.52 + p1 * 1.04;
        } else if (cncProg < 0.38) {
          const uStep = (cncProg - 0.35) / 0.03;
          sx = -1 + 2 * uStep;
          zLocal = this._magLocalZ + 0.52 - uStep * 1.04;
          lift = Math.sin(uStep * Math.PI) * 0.09;
        } else if (cncProg <= 0.74) {
          sx = 1;
          zLocal = this._magLocalZ - 0.52 + p2 * 1.04;
        } else {
          const uFin = (cncProg - 0.74) / 0.26;
          sx = 1 - uFin;
          zLocal = this._magLocalZ + 0.52 - uFin * 0.52;
          lift = uFin > 0.7 ? ((uFin - 0.7) / 0.3) * 0.16 : 0;
        }

        // Progressive twin -0.104" concave pocket reveal (flatBlockPlate hidden so concave valleys shine!)
        if (this.flatBlockPlate) this.flatBlockPlate.visible = false;
        if (this.flatCenterBar) this.flatCenterBar.visible = false;
        if (this.twinPocketGroup) this.twinPocketGroup.visible = true;
        if (this.pocketUnitL) {
          this.pocketUnitL.visible = p1 > 0.01;
          this.pocketUnitL.scale.z = Math.max(0.01, p1);
          this.pocketUnitL.position.z = this._magLocalZ - (1 - p1) * 0.52;
        }
        if (this.stockStripL) {
          this.stockStripL.visible = p1 < 0.99;
          this.stockStripL.scale.z = Math.max(0.01, 1 - p1);
          this.stockStripL.position.z = this._magLocalZ + p1 * 0.52;
        }
        if (this.pocketUnitR) {
          this.pocketUnitR.visible = p2 > 0.01;
          this.pocketUnitR.scale.z = Math.max(0.01, p2);
          this.pocketUnitR.position.z = this._magLocalZ - (1 - p2) * 0.52;
        }
        if (this.stockStripR) {
          this.stockStripR.visible = p2 < 0.99;
          this.stockStripR.scale.z = Math.max(0.01, 1 - p2);
          this.stockStripR.position.z = this._magLocalZ + p2 * 0.52;
        }

        this.carrierPivot.updateMatrixWorld(true);
        const worldCutPt = this.carrierPivot.localToWorld(
          new THREE.Vector3(sx * 0.088, this._underY + 0.044 - lift, zLocal)
        );
        const cutX = worldCutPt.x;
        const cutY = worldCutPt.y;
        const cutZ = worldCutPt.z;

        this.cncCutterRig.position.set(cutX, cutY, cutZ);
        this.endMillFlute.rotation.y = elapsed * 78.0;

        if (this.cutSparkPoints) {
          const attr = this.cutSparkPoints.geometry.attributes.position;
          for (let i = 0; i < this.cutSparkBase.length; i++) {
            const b = this.cutSparkBase[i];
            const age = (elapsed * 3.8 + b.phase) % 1.0;
            attr.setXYZ(i, cutX + b.vx * age, (cutY + 0.03) + b.vy * age - 1.3 * age * age, cutZ + b.vz * age);
          }
          attr.needsUpdate = true;
        }
        for (const chip of this.swarfChips) {
          const ud = chip.userData;
          const age = (elapsed * 2.2 + ud.phase) % 1.0;
          chip.position.set(
            cutX + ud.vx * age,
            (cutY + 0.02) + ud.vy * age - 1.45 * age * age,
            cutZ + ud.vz * age
          );
          chip.rotation.set(elapsed * 9 + ud.phase * 6, elapsed * 11, elapsed * 7);
        }
      } else {
        // Restore normal variant plate/pocket state outside cncCutting
        if (this.flatBlockPlate) this.flatBlockPlate.visible = (this.variant === 'flat');
        if (this.flatCenterBar) this.flatCenterBar.visible = (this.variant === 'flat');
        if (this.stockStripL) this.stockStripL.visible = false;
        if (this.stockStripR) this.stockStripR.visible = false;
        if (this.twinPocketGroup) this.twinPocketGroup.visible = (this.variant === 'speedtac');
        if (this.pocketUnitL) {
          this.pocketUnitL.visible = true;
          this.pocketUnitL.scale.z = 1.0;
          this.pocketUnitL.position.z = this._magLocalZ;
        }
        if (this.pocketUnitR) {
          this.pocketUnitR.visible = true;
          this.pocketUnitR.scale.z = 1.0;
          this.pocketUnitR.position.z = this._magLocalZ;
        }
      }
    }

    // Halos & Relief Laser Indicator
    if (this.bindRing) {
      this.bindRing.material.opacity = bindFlash * 0.9;
      this.bindRing.scale.setScalar(1.0 + bindFlash * 0.35);
    }
    if (this.latchHalo) {
      this.latchHalo.material.opacity = latchFlash * 0.85;
      this.latchHalo.scale.setScalar(1.0 + (1.0 - latchFlash) * 0.35);
    }
    if (this.reliefLaserLine) {
      const showLaser = this.variant === 'speedtac' && (cncCutting || (forceClosedBolt && magWorks));
      this.reliefLaserLine.material.opacity = showLaser ? (0.45 + 0.25 * Math.sin(elapsed * 12)) : 0.0;
    }
  }
}
