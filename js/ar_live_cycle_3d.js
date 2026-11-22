// Speed-Tac Clean-Sheet AR-15 Mechanical Rig & Ballistic Kinematics (Three.js)
// Features:
//  - Cutaway Upper Receiver (12-slot Picatinny rail, ejection port, cam-pin relief track)
//  - Barrel Extension (7 radial locking-lug mortises, 22.5 deg bolt lockup) + Twin M4 Feed Ramps + Cutaway Chamber
//  - Cutaway Buffer Tube + Buffer Weight + 11-Coil Helical Buffer Spring (strictly behind carrier — zero impalement)
//  - Cutaway Lower Receiver FCG Pocket + Animated Hammer/Trigger/Selector/Anti-Walk/Cotter Pin Insertion
//  - Full 8 Cycles of Function (continuous & manual scrubbing via setCyclePhase)
//  - Differential 4-Magazine Compatibility & Live Physical Magwell Swap (usgi_28, usgi_30, pmag_30, lancer_30)
//  - Standard Flat (0.00mm) vs Speed-Tac Dual-Relief (-0.100" / -2.54mm) machined live by 4-flute TiAlN end-mill + 3D swarf

import * as THREE from '../vendor/three.module.js';
import { createEngravedCartridgeAssets } from './giant_magazine.js';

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
    label: '28-RD DOWNLOADED USGI',
    style: 'usgi',
    bodyColor: 0x4b5563,
    lipColor: 0x94a3b8,
    followerColor: 0x22c55e,
    trans: false,
    roundCount: 28,
    flatWorks: true,
    flatForceLbs: 16.4,
    speedtacForceLbs: 14.8,
    flatStatus: 'PASS — 28-RD CLEARS FLAT BCG',
    speedtacStatus: 'PASS — 1-FINGER CLICK-LOCK',
    failMode: 'none',
  },
  usgi_30: {
    id: 'usgi_30',
    label: '30-RD FULL USGI ALUM',
    style: 'usgi',
    bodyColor: 0x3b4452,
    lipColor: 0x9ca3af,
    followerColor: 0xe65c1c,
    trans: false,
    roundCount: 30,
    flatWorks: false,
    flatForceLbs: 74.8,
    speedtacForceLbs: 18.6,
    flatStatus: 'FAIL — 2.60mm CATCH SHORTFALL BIND',
    speedtacStatus: 'PASS — 1-FINGER CLICK-LOCK',
    failMode: 'shortfall_bind',
  },
  pmag_30: {
    id: 'pmag_30',
    label: '30-RD PMAG GEN M3',
    style: 'pmag',
    bodyColor: 0x1b1e23,
    lipColor: 0xf59e0b,
    followerColor: 0xf59e0b,
    trans: false,
    roundCount: 30,
    flatWorks: false,
    flatForceLbs: 71.2,
    speedtacForceLbs: 18.2,
    flatStatus: 'FAIL — UNSEATED DROP-FREE / BOLT-OVER-BASE',
    speedtacStatus: 'PASS — 1-FINGER CLICK-LOCK',
    failMode: 'bolt_over_base',
  },
  lancer_30: {
    id: 'lancer_30',
    label: '30-RD LANCER L5 / HIGH-SPRING',
    style: 'lancer',
    bodyColor: 0x475569,
    lipColor: 0x38d6f5,
    followerColor: 0xef4444,
    trans: true,
    roundCount: 30,
    flatWorks: false,
    flatForceLbs: 76.4,
    speedtacForceLbs: 18.8,
    flatStatus: 'FAIL — DOUBLE-FEED JAM IN PORT',
    speedtacStatus: 'PASS — 1-FINGER CLICK-LOCK',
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
    this.mode = 'cycle'; // 'cycle' | 'mag_test' | 'cnc_cut' | 'idle'
    this.magId = 'usgi_30';
    this.roundCount = 30;
    this.xray = false;
    this.phaseT = 0;
    this.cycleSpeed = 1.0;
    this.cyclePaused = false;

    this._manualCycleIdx = null;
    this._manualScrubFrac = 0.5;
    this._manualPinProgress = null; // null = auto/seated, 0..1 = manual scrub
    this._manualCncProgress = null; // null = auto loop, 0..1 = manual CNC scrub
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
    this.extractorMesh = null;
    this.ejectorMesh = null;
    this.firingPinMesh = null;
    this.extractorPivot = null;
    this.boltRingMeshes = [];
    this.boltRingPivots = [];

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
    this.ballistics = createEngravedCartridgeAssets();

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

    this._buildBCGFromTemplate(steelBumpTex, steelRoughTex);
    this._buildCutawayUpperAndBarrel();
    this._buildCutawayBufferTube();
    this._buildCutawayLowerAndFCG(steelBumpTex);
    this._buildMagIndexingRailAndMags();
    this._buildBallisticProxies();
    this._buildCncCutterAndSwarf();
    this._buildStudioAccents();

    this.setVariant('speedtac');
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
      if (!mesh.material || typeof mesh.material.clone !== 'function') return;
      const cloned = mesh.material.clone();
      if (cloned.color) cloned.color.setHex(0x8e96a2);
      cloned.bumpMap = steelBumpTex;
      cloned.bumpScale = 0.026;
      cloned.roughnessMap = steelRoughTex;
      cloned.roughness = 0.62;
      cloned.metalness = 0.83;
      cloned.envMapIntensity = 1.08;
      cloned.needsUpdate = true;
      mesh.material = cloned;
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
        this.boltSpinPivot.add(boltScaleRoot);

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

    // Carrier Underside Variants:
    // 1) Standard Flat Carrier Underside (0.00mm relief -> blocks 30th round!)
    const magLocalZ = this.magZ - this.boltFaceZ; // ~ -1.07
    const underY = -0.215;
    this._magLocalZ = magLocalZ;
    this._underY = underY;

    this.flatBlockPlate = new THREE.Group();
    this.flatBlockPlate.name = 'BCG_StandardFlatUnderside';
    const flatMat = new THREE.MeshStandardMaterial({
      color: 0x525c6b,
      bumpMap: steelBumpTex,
      bumpScale: 0.022,
      roughnessMap: steelRoughTex,
      metalness: 0.84,
      roughness: 0.42,
    });

    // Chamfered cylindrical-chord flat carrier plate (replaces BoxGeometry brick)
    const flatShape = new THREE.Shape();
    flatShape.moveTo(-0.145, underY - 0.022);
    flatShape.lineTo(0.145, underY - 0.022);
    flatShape.lineTo(0.175, underY + 0.008);
    flatShape.lineTo(0.165, underY + 0.028);
    flatShape.lineTo(-0.165, underY + 0.028);
    flatShape.lineTo(-0.175, underY + 0.008);
    flatShape.closePath();
    const flatCenterGeo = extrudeProfile(flatShape, 1.12, 0.010, 3);
    flatCenterGeo.translate(0, 0, -0.56);
    this.flatCenterBar = new THREE.Mesh(flatCenterGeo, flatMat);
    this.flatCenterBar.position.set(0, 0, magLocalZ);
    this.flatBlockPlate.add(this.flatCenterBar);

    // Removable L/R stock strips used during Act 4 progressive CNC pocket reveal
    const makeStockStrip = (sx) => {
      const grp = new THREE.Group();
      const sShape = new THREE.Shape();
      sShape.moveTo(-0.056, underY - 0.021);
      sShape.lineTo(0.056, underY - 0.021);
      sShape.lineTo(0.058, underY + 0.025);
      sShape.lineTo(-0.058, underY + 0.025);
      sShape.closePath();
      const geo = extrudeProfile(sShape, 1.04, 0.007, 2);
      geo.translate(0, 0, -0.52);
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

    // 2) Speed-Tac Dual-Relief (-0.100" / -2.54mm true recessed twin relief pockets along L/R underside rails)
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
      emissiveIntensity: 0.14,
      roughness: 0.32,
      metalness: 0.88,
    });

    // Center guide rib between twin relief pockets
    const ribShape = new THREE.Shape();
    ribShape.moveTo(-0.020, underY - 0.022);
    ribShape.lineTo(0.020, underY - 0.022);
    ribShape.lineTo(0.024, underY + 0.028);
    ribShape.lineTo(-0.024, underY + 0.028);
    ribShape.closePath();
    const ribGeo = extrudeProfile(ribShape, 1.12, 0.006, 2);
    ribGeo.translate(0, 0, -0.56);
    const centerGuideRib = new THREE.Mesh(ribGeo, flatMat);
    centerGuideRib.position.set(0, 0, magLocalZ);
    this.twinPocketGroup.add(centerGuideRib);

    const buildPocketUnit = (sx) => {
      const unit = new THREE.Group();
      unit.position.set(0, 0, magLocalZ);

      // Chamfered recessed ceiling (+0.046m = -0.100" at 18x scale)
      const ceilShape = new THREE.Shape();
      ceilShape.moveTo(sx * 0.030, underY + 0.036);
      ceilShape.lineTo(sx * 0.146, underY + 0.036);
      ceilShape.lineTo(sx * 0.152, underY + 0.052);
      ceilShape.lineTo(sx * 0.024, underY + 0.052);
      ceilShape.closePath();
      const ceilGeo = extrudeProfile(ceilShape, 1.04, 0.005, 2);
      ceilGeo.translate(0, 0, -0.52);
      const ceilMesh = new THREE.Mesh(ceilGeo, pocketFloorMat);
      ceilMesh.name = 'PocketCeiling';
      unit.add(ceilMesh);

      // Outer contoured skirt wall & inner 45-deg chamfered rib
      const outerShape = new THREE.Shape();
      outerShape.moveTo(sx * 0.140, underY - 0.002);
      outerShape.lineTo(sx * 0.162, underY + 0.002);
      outerShape.lineTo(sx * 0.168, underY + 0.046);
      outerShape.lineTo(sx * 0.142, underY + 0.046);
      outerShape.closePath();
      const outerGeo = extrudeProfile(outerShape, 1.04, 0.005, 2);
      outerGeo.translate(0, 0, -0.52);
      unit.add(new THREE.Mesh(outerGeo, chamferGoldMat));

      const innerShape = new THREE.Shape();
      innerShape.moveTo(sx * 0.022, underY - 0.002);
      innerShape.lineTo(sx * 0.036, underY - 0.002);
      innerShape.lineTo(sx * 0.036, underY + 0.046);
      innerShape.lineTo(sx * 0.020, underY + 0.046);
      innerShape.closePath();
      const innerGeo = extrudeProfile(innerShape, 1.04, 0.004, 2);
      innerGeo.translate(0, 0, -0.52);
      unit.add(new THREE.Mesh(innerGeo, chamferGoldMat));

      // End-mill radiused corner fillets at front/rear of pocket
      const capGeo = new THREE.CylinderGeometry(0.058, 0.062, 0.046, 16);
      for (const sz of [-0.52, 0.52]) {
        const cap = new THREE.Mesh(capGeo, chamferGoldMat);
        cap.position.set(sx * 0.088, underY + 0.022, sz);
        unit.add(cap);
      }
      return unit;
    };

    this.pocketUnitL = buildPocketUnit(-1);
    this.pocketUnitR = buildPocketUnit(1);
    this.twinPocketGroup.add(this.pocketUnitL, this.pocketUnitR);
    this.carrierPivot.add(this.twinPocketGroup);

    // Fiber-laser engraved carrier flank patent marking plate
    const etchCanvas = document.createElement('canvas');
    etchCanvas.width = 1024; etchCanvas.height = 192;
    const ec = etchCanvas.getContext('2d');
    ec.clearRect(0, 0, 1024, 192);
    ec.fillStyle = 'rgba(18, 22, 28, 0.65)';
    ec.fillRect(0, 24, 1024, 144);
    ec.strokeStyle = '#f4c45a';
    ec.lineWidth = 4;
    ec.strokeRect(4, 28, 1016, 136);
    ec.fillStyle = '#f4c45a';
    ec.font = '800 42px ui-monospace, SFMono-Regular, Menlo, monospace';
    ec.textAlign = 'center';
    ec.textBaseline = 'middle';
    ec.fillText('SPEED-TAC · U.S. PAT. 11,204,208 B1', 512, 74);
    ec.fillStyle = '#e2e8f0';
    ec.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
    ec.fillText('TWIN -0.100" (-2.54mm) CLOSED-BOLT RELIEF', 512, 128);
    const etchTex = new THREE.CanvasTexture(etchCanvas);
    etchTex.colorSpace = THREE.SRGBColorSpace;
    const etchPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.65, 0.28),
      new THREE.MeshStandardMaterial({
        map: etchTex,
        emissiveMap: etchTex,
        emissive: 0xf4c45a,
        emissiveIntensity: 0.32,
        transparent: true,
        roughness: 0.26,
        metalness: 0.85,
        depthWrite: false,
      })
    );
    etchPlane.rotation.y = Math.PI * 0.5;
    etchPlane.position.set(0.228, 0.04, -1.35);
    this.carrierPivot.add(etchPlane);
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

    // Forged Cutaway Upper Receiver Half-Shell (Right +X wall & arched top spine intact; Left -X cleanly cutaway!)
    const upperArchProfile = (includeRightLower) => {
      const s = new THREE.Shape();
      s.moveTo(-0.238, 0.32);
      s.lineTo(-0.238, 0.39);
      s.lineTo(-0.115, 0.465);
      s.lineTo(0.115, 0.465);
      s.lineTo(0.285, 0.36);
      if (includeRightLower) {
        s.lineTo(0.295, -0.26);
        s.lineTo(0.220, -0.26);
        // Inner bore arc around +X side from -0.20 up to +0.238
        for (let i = 0; i <= 10; i++) {
          const ang = -Math.PI * 0.35 + (i / 10) * Math.PI * 0.85;
          s.lineTo(Math.cos(ang) * 0.238, Math.sin(ang) * 0.238);
        }
      } else {
        s.lineTo(0.295, 0.24);
        s.lineTo(0.228, 0.24);
        for (let i = 0; i <= 6; i++) {
          const ang = Math.PI * 0.20 + (i / 6) * Math.PI * 0.30;
          s.lineTo(Math.cos(ang) * 0.238, Math.sin(ang) * 0.238);
        }
      }
      s.quadraticCurveTo(-0.12, 0.29, -0.238, 0.32);
      s.closePath();
      return s;
    };

    // Rear solid upper section (boltFaceZ - 3.44 .. -1.74)
    const rearUpperGeo = extrudeProfile(upperArchProfile(true), 1.70, 0.014, 3);
    rearUpperGeo.translate(0, this.boreY, this.boltFaceZ - 3.44);
    addShell(new THREE.Mesh(rearUpperGeo, this.darkAnodizedMat), 'UpperReceiver_RightRear');

    // Ejection-port arch section (boltFaceZ - 1.74 .. -0.24)
    const ejArchGeo = extrudeProfile(upperArchProfile(false), 1.50, 0.012, 3);
    ejArchGeo.translate(0, this.boreY, this.boltFaceZ - 1.74);
    addShell(new THREE.Mesh(ejArchGeo, this.darkAnodizedMat), 'UpperReceiver_Spine');

    // Ejection-port lower L-flange rail
    const ejLowShape = new THREE.Shape();
    ejLowShape.moveTo(0.215, -0.26);
    ejLowShape.lineTo(0.295, -0.26);
    ejLowShape.lineTo(0.295, -0.14);
    ejLowShape.lineTo(0.225, -0.14);
    ejLowShape.closePath();
    const ejLowGeo = extrudeProfile(ejLowShape, 1.50, 0.010, 2);
    ejLowGeo.translate(0, this.boreY, this.boltFaceZ - 1.74);
    addShell(new THREE.Mesh(ejLowGeo, this.darkAnodizedMat));

    // Front receiver bridge (boltFaceZ - 0.24 .. +0.02)
    const frontBridgeGeo = extrudeProfile(upperArchProfile(true), 0.26, 0.012, 3);
    frontBridgeGeo.translate(0, this.boreY, this.boltFaceZ - 0.24);
    addShell(new THREE.Mesh(frontBridgeGeo, this.darkAnodizedMat));

    // Swept 35-deg Brass Deflector Wedge behind ejection port on +X side
    const deflShape = new THREE.Shape();
    deflShape.moveTo(0.26, 0.0);
    deflShape.lineTo(0.46, 0.02);
    deflShape.lineTo(0.32, 0.22);
    deflShape.lineTo(0.26, 0.20);
    deflShape.closePath();
    const deflGeo = extrudeProfile(deflShape, 0.24, 0.012, 3);
    deflGeo.rotateX(Math.PI * 0.5);
    deflGeo.translate(0, this.boreY + 0.14, this.boltFaceZ - 1.92);
    addShell(new THREE.Mesh(deflGeo, this.darkAnodizedMat), 'UpperReceiver_BrassDeflector');

    // Left (-X) Cutaway Cam-Pin Relief Track L-Rail
    const camShape = new THREE.Shape();
    camShape.moveTo(-0.275, 0.30);
    camShape.lineTo(-0.205, 0.30);
    camShape.lineTo(-0.205, 0.38);
    camShape.lineTo(-0.260, 0.39);
    camShape.closePath();
    const camGeo = extrudeProfile(camShape, 3.40, 0.008, 2);
    camGeo.translate(0, this.boreY, this.boltFaceZ - 3.42);
    addShell(new THREE.Mesh(camGeo, this.gunmetalMat), 'UpperReceiver_CamTrackRail');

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
    upperGroup.add(new THREE.Mesh(chGeo, this.gunmetalMat));

    // True 45-deg Dovetail MIL-STD-1913 Picatinny Top Rail (Base + 12 beveled cross-lugs)
    const picBaseShape = new THREE.Shape();
    picBaseShape.moveTo(-0.11, 0.465);
    picBaseShape.lineTo(0.11, 0.465);
    picBaseShape.lineTo(0.165, 0.520);
    picBaseShape.lineTo(-0.165, 0.520);
    picBaseShape.closePath();
    const picBaseGeo = extrudeProfile(picBaseShape, 3.32, 0.008, 2);
    picBaseGeo.translate(0, this.boreY, this.boltFaceZ - 3.36);
    addShell(new THREE.Mesh(picBaseGeo, this.darkAnodizedMat), 'UpperReceiver_PicatinnyBase');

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
      addShell(lug);
    }

    // Barrel Extension with 7 Radial Locking-Lug Mortises (22.5 deg engagement!)
    const extGroup = new THREE.Group();
    extGroup.name = 'AR15_BarrelExtension';
    extGroup.position.set(0, this.boreY, this.boltFaceZ + 0.22);
    upperGroup.add(extGroup);
    this.cadParts.set('AR15_BarrelExtension', extGroup);

    // Cutaway outer collar (open on -X side theta = 2.1..4.2 rad so locking lugs are visible!)
    const extOuterGeo = new THREE.CylinderGeometry(0.265, 0.265, 0.48, 32, 1, false, -Math.PI * 0.65, Math.PI * 1.42);
    extOuterGeo.rotateX(Math.PI * 0.5);
    const extOuter = new THREE.Mesh(extOuterGeo, this.gunmetalMat);
    extGroup.add(extOuter);

    // 7 Trapezoidal Radial Locking Lugs (forming 7 mortise recesses at 45 deg intervals)
    const lugToothShape = new THREE.Shape();
    lugToothShape.moveTo(-0.042, -0.048);
    lugToothShape.lineTo(0.042, -0.048);
    lugToothShape.lineTo(0.032, 0.048);
    lugToothShape.lineTo(-0.032, 0.048);
    lugToothShape.closePath();
    const lugToothGeo = extrudeProfile(lugToothShape, 0.175, 0.005, 2);
    lugToothGeo.translate(0, 0, -0.0875);
    for (let li = 0; li < 7; li++) {
      const ang = (li - 3) * (Math.PI / 4); // -135, -90, -45, 0 (top), +45, +90, +135 deg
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
      ramp.rotation.x = -0.36; // angled upward toward chamber centerline (+Z, +Y)
      ramp.rotation.z = sx * 0.24;
      upperGroup.add(ramp);
    }

    // Cutaway Chamber & Fluted Barrel Stub (Z = boltFaceZ + 0.44 .. +2.95)
    const chamberGeo = new THREE.CylinderGeometry(0.22, 0.24, 1.10, 32, 1, false, -Math.PI * 0.62, Math.PI * 1.38);
    chamberGeo.rotateX(Math.PI * 0.5);
    const chamberWall = new THREE.Mesh(chamberGeo, this.gunmetalMat);
    chamberWall.position.set(0, this.boreY, this.boltFaceZ + 0.98);
    addShell(chamberWall, 'AR15_CutawayChamber');

    // Internal brass-burnished chamber liner arc
    const linerGeo = new THREE.CylinderGeometry(0.118, 0.132, 1.04, 28, 1, true, -Math.PI * 0.60, Math.PI * 1.34);
    linerGeo.rotateX(Math.PI * 0.5);
    const liner = new THREE.Mesh(linerGeo, this.chromeRampMat);
    liner.position.set(0, this.boreY, this.boltFaceZ + 0.96);
    upperGroup.add(liner);

    // Fluted Barrel Stub + Keyhole Low-Profile Gas Block + Stainless Gas Tube
    const barrelStub = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.165, 1.65, 24), this.darkAnodizedMat);
    barrelStub.rotation.x = Math.PI * 0.5;
    barrelStub.position.set(0, this.boreY, this.boltFaceZ + 2.34);
    upperGroup.add(barrelStub);

    const gbShape = new THREE.Shape();
    gbShape.absarc(0, 0, 0.195, -Math.PI * 1.15, Math.PI * 0.15, false);
    gbShape.lineTo(0.075, 0.27);
    gbShape.absarc(0, 0.24, 0.065, 0, Math.PI, false);
    gbShape.lineTo(-0.185, 0.08);
    gbShape.closePath();
    const gbGeo = extrudeProfile(gbShape, 0.24, 0.010, 3);
    gbGeo.translate(0, this.boreY, this.boltFaceZ + 2.26);
    upperGroup.add(new THREE.Mesh(gbGeo, this.gunmetalMat));

    const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 2.78, 12), this.chromeRampMat);
    gasTube.rotation.x = Math.PI * 0.5;
    gasTube.position.set(0, this.boreY + 0.24, this.boltFaceZ + 1.00);
    upperGroup.add(gasTube);
  }

  _buildCutawayBufferTube() {
    const bufGroup = new THREE.Group();
    bufGroup.name = 'AR15_BufferTubeAssembly';
    this.group.add(bufGroup);
    this.cadParts.set('AR15_BufferTubeAssembly', bufGroup);

    const tubeFrontZ = this.boltFaceZ - 3.44; // 4.21m
    const tubeBackZ = tubeFrontZ - 2.78;      // 1.43m
    const tubeLen = tubeFrontZ - tubeBackZ;

    // Cutaway Receiver Extension (open on -X side so buffer weight + 11-coil spring stay visible!)
    const tubeGeo = new THREE.CylinderGeometry(0.28, 0.28, tubeLen, 32, 1, true, -Math.PI * 0.64, Math.PI * 1.42);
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
    bufGroup.add(new THREE.Mesh(posRailGeo, this.darkAnodizedMat));

    // Reciprocating H2 Buffer Weight + Delrin Bumper (strictly behind carrier tail!)
    this.bufferWeightMesh = new THREE.Group();
    this.bufferWeightMesh.name = 'AR15_BufferWeight';
    const bufBody = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.38, 24), this.chromeRampMat);
    bufBody.rotation.x = Math.PI * 0.5;
    const bufBumper = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.08, 20), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 }));
    bufBumper.rotation.x = Math.PI * 0.5;
    bufBumper.position.z = -0.22;
    this.bufferWeightMesh.add(bufBody, bufBumper);
    // Carrier tail at battery is ~ boltFaceZ - 3.28 (= 4.37); buffer center at battery = 4.14 (rear = 3.92)
    this._bufWeightBatteryZ = this.boltFaceZ - 3.52;
    this.bufferWeightMesh.position.set(0, this.boreY, this._bufWeightBatteryZ);
    bufGroup.add(this.bufferWeightMesh);

    // 11-Coil Helical Stainless Buffer Spring (anchored at tubeBackZ + 0.08 -> front = 3.90 at battery!)
    // Strictly behind carrier at full forward battery — NEVER impaled!
    this._bufSpringAnchorZ = tubeBackZ + 0.08; // 1.51m
    this._bufSpringLenBattery = (this._bufWeightBatteryZ - 0.22) - this._bufSpringAnchorZ; // ~2.40m
    const pts = [];
    for (let k = 0; k <= 110; k++) {
      const u = k / 110;
      const ang = u * Math.PI * 2 * 11.0;
      pts.push(new THREE.Vector3(Math.cos(ang) * 0.145, Math.sin(ang) * 0.145, u * this._bufSpringLenBattery));
    }
    this.bufferSpringMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.017, 8, false),
      new THREE.MeshStandardMaterial({ color: 0xb0bac8, metalness: 0.90, roughness: 0.32 })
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
    lowerGroup.add(lowerRightWall);

    // Beveled FCG Pocket Floor & Cutaway Left (-X) Lower Pin-Bore Rim
    const floorShape = new THREE.Shape();
    floorShape.moveTo(-0.23, splitY - 0.76);
    floorShape.lineTo(0.23, splitY - 0.76);
    floorShape.lineTo(0.24, splitY - 0.67);
    floorShape.lineTo(-0.24, splitY - 0.67);
    floorShape.closePath();
    const floorGeo = extrudeProfile(floorShape, 1.52, 0.010, 2);
    floorGeo.translate(0, 0, this.boltFaceZ - 3.04);
    lowerGroup.add(new THREE.Mesh(floorGeo, this.darkAnodizedMat));

    const rimShape = new THREE.Shape();
    rimShape.moveTo(-0.25, splitY - 0.74);
    rimShape.lineTo(-0.19, splitY - 0.74);
    rimShape.lineTo(-0.19, splitY - 0.61);
    rimShape.lineTo(-0.24, splitY - 0.60);
    rimShape.closePath();
    const rimGeo = extrudeProfile(rimShape, 1.54, 0.008, 2);
    rimGeo.translate(0, 0, this.boltFaceZ - 3.05);
    lowerGroup.add(new THREE.Mesh(rimGeo, this.gunmetalMat));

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
    lowerGroup.add(new THREE.Mesh(tgGeo, this.darkAnodizedMat));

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
    lowerGroup.add(new THREE.Mesh(gripGeo, this.gunmetalMat));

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
    lowerGroup.add(new THREE.Mesh(mwFrontGeo, this.darkAnodizedMat));

    const mwRearShape = new THREE.Shape();
    mwRearShape.moveTo(this.magZ - 0.705, splitY);
    mwRearShape.lineTo(this.magZ - 0.625, splitY);
    mwRearShape.lineTo(this.magZ - 0.655, splitY - 0.52);
    mwRearShape.lineTo(this.magZ - 0.745, splitY - 0.52);
    mwRearShape.closePath();
    const mwRearGeo = extrudeProfile(mwRearShape, 0.46, 0.012, 3);
    mwRearGeo.rotateY(-Math.PI * 0.5);
    mwRearGeo.translate(0.23, 0, 0);
    lowerGroup.add(new THREE.Mesh(mwRearGeo, this.darkAnodizedMat));

    const mwRightShape = new THREE.Shape();
    mwRightShape.moveTo(0.195, splitY);
    mwRightShape.lineTo(0.255, splitY);
    mwRightShape.lineTo(0.285, splitY - 0.52);
    mwRightShape.lineTo(0.205, splitY - 0.52);
    mwRightShape.closePath();
    const mwRightGeo = extrudeProfile(mwRightShape, 1.38, 0.012, 3);
    mwRightGeo.translate(0, 0, this.magZ - 0.69);
    lowerGroup.add(new THREE.Mesh(mwRightGeo, this.darkAnodizedMat));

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
    const hMesh = new THREE.Mesh(hGeo, fcgSteel);
    for (const sx of [-0.11, 0.11]) {
      const hCoil = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 10, 24), fcgWireMat);
      hCoil.rotation.y = Math.PI * 0.5;
      hCoil.position.set(sx, 0, 0);
      this.hammerPivot.add(hCoil);
    }
    this.hammerPivot.add(hMesh);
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
    const tMesh = new THREE.Mesh(tGeo, fcgGoldPin);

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
    this.disconnectorHook = new THREE.Mesh(dGeo, fcgRedSear);
    this.triggerPivot.add(tMesh, this.disconnectorHook);
    this.fcgGroup.add(this.triggerPivot);

    this.triggerPinMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.52, 20), fcgGoldPin);
    this.triggerPinMesh.rotation.z = Math.PI * 0.5;
    this.triggerPinMesh.position.set(0, triggerY, triggerZ);
    this.fcgGroup.add(this.triggerPinMesh);

    // Anti-Walk Pin Tie-Bar Clips (-X and +X exterior FCG lock bars)
    const buildAntiWalkClip = () => {
      const grp = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.065, 0.62), this.darkAnodizedMat);
      bar.position.set(0, (hammerY + triggerY) * 0.5, (hammerZ + triggerZ) * 0.5);
      bar.rotation.x = Math.atan2(hammerY - triggerY, hammerZ - triggerZ);
      grp.add(bar);
      for (const [pz, py] of [[hammerZ, hammerY], [triggerZ, triggerY]]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.032, 6), fcgGoldPin);
        cap.rotation.z = Math.PI * 0.5;
        cap.position.set(0, py, pz);
        grp.add(cap);
      }
      return grp;
    };
    this.antiWalkClipL = buildAntiWalkClip();
    this.antiWalkClipL.position.x = -0.265;
    this.antiWalkClipR = buildAntiWalkClip();
    this.antiWalkClipR.position.x = 0.265;
    this.fcgGroup.add(this.antiWalkClipL, this.antiWalkClipR);

    // Fluted Safety Selector Drum + Lever
    this.selectorDrum = new THREE.Group();
    this.selectorDrum.position.set(0, selY, selZ);
    const selBody = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.54, 20), fcgSteel);
    selBody.rotation.z = Math.PI * 0.5;
    const selLever = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.08), fcgSteel);
    selLever.position.set(-0.27, 0.08, 0);
    this.selectorDrum.add(selBody, selLever);
    this.fcgGroup.add(this.selectorDrum);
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

    // Chambering Feed Round (nose pointing +Z toward M4 feed ramps & chamber!)
    this.feedRoundProxy = this.ballistics.createCartridgeMesh();
    this.feedRoundProxy.scale.setScalar(rndScale);
    this.feedRoundProxy.visible = false;
    this.group.add(this.feedRoundProxy);

    // Chambered / Firing Round inside Cutaway Chamber
    this.chamberRoundProxy = this.ballistics.createCartridgeMesh();
    this.chamberRoundProxy.scale.setScalar(rndScale);
    this.chamberRoundProxy.position.set(0, this.boreY, this.boltFaceZ + 0.52);
    this.chamberRoundProxy.visible = false;
    this.group.add(this.chamberRoundProxy);

    // Bolt-Over-Base Jammed Cartridge (pmag_30 pre-cut malfunction)
    this.boltOverBaseRound = this.ballistics.createCartridgeMesh();
    this.boltOverBaseRound.scale.setScalar(rndScale);
    this.boltOverBaseRound.position.set(0.03, this.boreY - 0.06, this.magZ + 0.36);
    this.boltOverBaseRound.rotation.set(-0.42, 0.14, 0.12);
    this.boltOverBaseRound.visible = false;
    this.group.add(this.boltOverBaseRound);

    // Double-Feed Jam Pair (lancer_30 pre-cut malfunction — two cartridges visibly wedged in ejection port/feedway)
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

    // Spinning Ejected Spent Brass Case (arcs rightward +X out of ejection port)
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
      new THREE.TorusGeometry(0.20, 0.018, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0x38d6f5, transparent: true, opacity: 0.0 })
    );
    this.gasJetRing.position.set(0, this.boreY + 0.36, this.boltFaceZ - 0.85);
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
      this._magTestPhase = 0.28;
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
          this._magTestPhase = 0.28;
          this._lastClickBeep = false;
        }
      }
    } else if (prevMode === 'mag_test' && this.mode === 'cycle') {
      this._lastClickBeep = false;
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
    if (nextId !== this.magId) {
      this._prevMagIdx = MAG_ORDER.indexOf(this.magId);
      this._curMagIdx = MAG_ORDER.indexOf(nextId);
      this._magSwapFrac = 0.0;
      this.magId = nextId;
      const def = MAG_DEFS[nextId];
      this.roundCount = def.roundCount;
      this._lastClickBeep = false;
      if (this._showcaseTime === null && this.mode === 'mag_test') {
        this._magTestPhase = 0.28;
      }
    }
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
      this._manualCycleIdx = idx;
      this._manualScrubFrac = clamp01(Number.isFinite(scrubFrac) ? scrubFrac : 0.5);
      this.mode = 'cycle';
    }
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

  setCncCutProgress(t01) {
    if (t01 === null || t01 === undefined) {
      this._manualCncProgress = null;
    } else {
      this._manualCncProgress = clamp01(t01);
    }
    return this._manualCncProgress;
  }

  restartMagTestCycle() {
    this._magTestPhase = 0.28;
    this._lastClickBeep = false;
  }

  setXRay(enabled) {
    this.xray = Boolean(enabled);
    for (const m of [...this.carrierShellMeshes, ...this.receiverShellMeshes]) {
      const orig = this.originalShellMats.get(m);
      if (orig) m.material = this.xray ? this.xrayShellMat : orig;
    }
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
      return 'Testing Speed-Tac U.S. Pat. 11,204,208 B1 Dual-Relief (-0.100")...';
    }
    this.setMode('cycle');
    this.setVariant('speedtac');
    return 'Live AR-15 8-Cycle Function Active.';
  }

  _refreshMagTelemetry() {
    const def = MAG_DEFS[this.magId] || MAG_DEFS.usgi_30;
    const works = this.variant === 'speedtac' || def.flatWorks;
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
      mode: this.mode,
      effectiveMode,
      magId: this.magId,
      magCompatStatus: this._magCompatStatus,
      cycleName: this._cycleName,
      cycleIdx: this._cycleIdx,
      manualCycleIdx: this._manualCycleIdx,
      xray: Boolean(this.xray),
      showcaseActive: sc !== null,
      fcgPinsSeated: this._fcgPinsSeated,
      seatingForceLbs: this._seatingForceLbs,
      roundCount: this.roundCount,
      cycleSpeed: this.cycleSpeed,
      cyclePaused: this.cyclePaused,
      manualCncProgress: this._manualCncProgress,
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
        // ACT 3: Pre-Cut Standard Flat BCG — Differential 4-Mag Compatibility (4 x 1.825s = 7.30s)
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
      if (this._manualCycleIdx !== null) {
        const starts = [0.0, 0.14, 0.28, 0.38, 0.50, 0.60, 0.72, 0.85];
        const spans = [0.14, 0.14, 0.10, 0.12, 0.10, 0.12, 0.13, 0.15];
        activeCycleFrac = starts[this._manualCycleIdx] + this._manualScrubFrac * spans[this._manualCycleIdx];
      }
      if (this.mode === 'mag_test') {
        forceClosedBolt = true;
        this._magTestPhase = (this._magTestPhase + sdt * 0.48) % 1.0;
      }
      if (this.mode === 'cnc_cut') {
        forceClosedBolt = true;
        cncCutting = true;
        cncProg = this._manualCncProgress !== null ? this._manualCncProgress : (elapsed * 0.45) % 1.0;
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
    const magWorks = (this.variant === 'speedtac') || def.flatWorks;

    if (forceClosedBolt && !cncCutting) {
      const mt = this._magTestPhase;
      if (magWorks) {
        // Cleanly rises to 1.0 and latches with 1-finger click!
        if (mt < 0.42) {
          magLift = smoothstep(0, 0.42, mt);
          roundSquash = magLift * 0.014;
        } else if (mt < 0.86) {
          magLift = 1.0;
          const k = (mt - 0.42) / 0.44;
          latchFlash = Math.exp(-k * 3.5);
          if (!this._lastClickBeep) {
            this._lastClickBeep = true;
            // During 6-Act Showcase, SpatialAudioEngine._sync6ActFoley is the single source of truth for cues
            if (this._showcaseTime === null) {
              if (this.audio?.playMagSeat) this.audio.playMagSeat(true);
              else if (this.audio?.playGiantMagSeatClick) this.audio.playGiantMagSeatClick(this.group.position);
            }
          }
        } else {
          magLift = 1.0 - smoothstep(0.86, 1.0, mt) * 0.72;
          this._lastClickBeep = false;
        }
      } else {
        // Pre-Cut Malfunctions differentiated per magazine!
        if (mt < 0.36) {
          magLift = smoothstep(0, 0.36, mt) * 0.86;
        } else if (mt < 0.74) {
          const k = (mt - 0.36) / 0.38;
          const impact = Math.sin(k * Math.PI);
          magLift = def.failMode === 'bolt_over_base' ? (0.85 - k * 0.28) : (0.86 + impact * 0.015);
          roundSquash = 0.014 * impact;
          bindFlash = impact;
          if (!this._lastClickBeep && k > 0.12) {
            this._lastClickBeep = true;
            if (this._showcaseTime === null) {
              if (this.audio?.playMagSeat) this.audio.playMagSeat(false);
              else if (this.audio?.playCutawayClick) this.audio.playCutawayClick(false);
            }
          }
        } else {
          magLift = 0.86 - smoothstep(0.74, 1.0, mt) * 0.52;
          this._lastClickBeep = false;
        }
      }
    } else if (cncCutting) {
      magLift = 0.05; // lowered clear of the 5-axis end-mill!
    } else {
      // Cycling mode: active magazine stays seated cleanly inside magwell!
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
    if (cncCutting) {
      // Present carrier rolled open clear of upper receiver & lowered mag for upright 5-axis milling
      this.carrierPivot.position.set(-0.58, 2.12, 7.55);
      this.carrierPivot.rotation.z = -Math.PI * 0.84;
    } else {
      this.carrierPivot.position.set(
        base.x,
        base.y + bindFlash * 0.016 * Math.sin(elapsed * 52),
        base.z - kin.strokeFrac * this.maxStroke
      );
      this.carrierPivot.rotation.z = 0;
    }
    this.boltSpinPivot.rotation.z = kin.boltSpin * 0.3927; // 22.5 deg radial lug lockup!

    if (this.extractorPivot) {
      this.extractorPivot.rotation.y = Math.sin(kin.boltSpin * Math.PI) * 0.09;
    }
    if (this.ejectorMesh) {
      if (this.ejectorMesh.userData.baseZ === undefined) this.ejectorMesh.userData.baseZ = this.ejectorMesh.position.z;
      this.ejectorMesh.position.z = this.ejectorMesh.userData.baseZ - (kin.strokeFrac < 0.2 ? 0.12 * (1 - kin.strokeFrac * 5) : 0);
    }
    if (this.firingPinMesh) {
      if (this.firingPinMesh.userData.baseZ === undefined) this.firingPinMesh.userData.baseZ = this.firingPinMesh.position.z;
      this.firingPinMesh.position.z = this.firingPinMesh.userData.baseZ + kin.fpStrike * 0.24;
    }
    if (this.boltRingPivots && this.boltRingPivots.length > 0) {
      this.boltRingPivots.forEach((rp, idx) => {
        rp.rotation.z = elapsed * (0.4 * (idx % 2 === 0 ? 1 : -1)) + idx * 2.09;
      });
    }

    // Buffer Weight & 11-Coil Buffer Spring strictly behind carrier!
    const rearDisp = kin.strokeFrac * this.maxStroke;
    if (this.bufferWeightMesh) {
      this.bufferWeightMesh.position.z = this._bufWeightBatteryZ - rearDisp;
    }
    if (this.bufferSpringMesh) {
      const compressedLen = Math.max(0.55, this._bufSpringLenBattery - rearDisp);
      this.bufferSpringMesh.scale.set(1, 1, compressedLen / this._bufSpringLenBattery);
    }

    // FCG Hammer, Curved Trigger Bow & Disconnector Hook Kinematics
    if (this.hammerPivot) this.hammerPivot.rotation.x = -kin.hammerCock * 1.15;
    if (this.triggerPivot) this.triggerPivot.rotation.x = kin.triggerPull * 0.22;
    if (this.disconnectorHook) this.disconnectorHook.rotation.x = -kin.hammerCock * 0.16;

    // -------------------------------------------------------------------------
    // Ballistic Feed, Chambering, Ejection & Differential Jam Visualization
    // -------------------------------------------------------------------------
    if (this.feedRoundProxy) {
      this.feedRoundProxy.visible = kin.feedVis && !forceClosedBolt;
      if (this.feedRoundProxy.visible) {
        const fu = kin.feedU;
        // Smoothly rises nose-first (+Z) from magwell feed lips (Z=6.58, Y=2.16) up twin M4 ramps into chamber (Z=7.95, Y=2.40)
        this.feedRoundProxy.position.set(
          0.03 * (1 - fu),
          (this.boreY - 0.24) + fu * 0.24,
          this.magZ + fu * (this.boltFaceZ + 0.52 - this.magZ)
        );
        this.feedRoundProxy.rotation.set(-0.22 * Math.sin(fu * Math.PI), 0, 0);
      }
    }
    if (this.chamberRoundProxy) {
      this.chamberRoundProxy.visible = kin.chamberVis && !forceClosedBolt;
    }
    if (this.ejectedBrassMesh) {
      this.ejectedBrassMesh.visible = kin.ejectVis && !forceClosedBolt;
      if (this.ejectedBrassMesh.visible) {
        const eu = kin.ejectU;
        this.ejectedBrassMesh.position.set(
          0.32 + eu * 1.85,
          this.boreY + 0.14 + Math.sin(Math.min(1, eu) * Math.PI) * 0.65 - eu * eu * 0.72,
          this.boltFaceZ - 0.55 - eu * 0.85
        );
        this.ejectedBrassMesh.rotation.set(eu * 12.0, eu * 8.5, eu * 15.0);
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
    if (this.primerFlashLight) this.primerFlashLight.intensity = kin.fireFlash * 5.8;
    if (this.gasJetRing) {
      this.gasJetRing.material.opacity = kin.fireFlash * 0.75;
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
      this.cncWorkLight.intensity = cncCutting ? 3.60 : 0.0;
    }
    if (this.cncPedestalBounce) {
      this.cncPedestalBounce.intensity = cncCutting ? 2.15 : 0.0;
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

        // Progressive twin -0.100" pocket reveal (NOT pre-swapped at t=16.5s)
        if (this.flatBlockPlate) this.flatBlockPlate.visible = true;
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
