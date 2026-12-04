// Speed-Tac ST-208 Tandem Starfighter Joyride — Foreman Tony & Carl Williams (1:25 Scale Inside Live AR-15!)
// Features:
//   • Blender-sculpted ST-208 Tandem Micro-Interceptor (.glb) with articulated vectored nacelles
//   • Foreman Tony (front pilot: yellow hardhat, builder gloves on twin sticks, whipping walrus handlebar mustache)
//   • Carl Williams (rear co-pilot: blue cap, spinning orange incident beacon, 42 Strikes, hands-up panic/hype!)
//   • Snappy 6-DOF starfighter physics (4.2 m/s cruise, 11.5 m/s Shift Afterburner, 360° Barrel Roll, 64 warp streaks)
//   • 3 Camera Modes: Starfighter Chase Cam, 🤳 Tony & Carl Selfie Hood-Cam, and 🎯 First-Person Cockpit HUD Cam
//   • Zero SpotLight / Zero runtime shader-recompile stutter for locked 60–120 FPS!

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

export const JOYRIDE_STOPS = [
  {
    id: 'relief_pockets',
    num: '01',
    shortLabel: '1 · Relief Pockets',
    holoTag: 'DUAL-RELIEF CHANNEL',
    holoPos: [0.00, 2.20, 6.58],
    title: 'Inside Speed-Tac Dual-Relief Pockets',
    desc: 'Flying razor-close beneath the bolt carrier: watch Speed-Tac’s twin machined relief channels clear the top round on a closed bolt.',
    commsSpeaker: 'TONY',
    commsLine: '“Eyes up, Carl Williams—twin Dual-Relief channels right overhead. Full 30-round stack clears with daylight to spare!”',
    tStart: 0.0,
    tEnd: 7.5,
  },
  {
    id: 'ramps_lugs',
    num: '02',
    shortLabel: '2 · Ramps & 7 Lugs',
    holoTag: 'M4 RAMPS · 7 LUGS',
    holoPos: [0.00, 2.36, 7.72],
    title: 'Twin M4 Feed Ramps & 7-Lug Breech Lockup',
    desc: 'Banked up the polished concave M4 feed ramps as the cartridge chambers and the 7-lug bolt rotates 22.5° into battery.',
    commsSpeaker: 'TONY',
    commsLine: '“Climbing the M4 ramps into the 7-lug extension. Notice we never touch lockup, bolt face, or headspace.”',
    tStart: 7.5,
    tEnd: 15.0,
  },
  {
    id: 'rifled_bore',
    num: '03',
    shortLabel: '3 · Rifled Bore & Bullet',
    holoTag: 'HELICAL RIFLED BORE',
    holoPos: [0.00, 2.40, 9.85],
    title: 'Helical Rifled Barrel & Projectile Flight',
    desc: 'Rocketing down the cutaway 1:7" rifled bore surrounded by 6 helical lands as the copper projectile spirals toward the muzzle.',
    commsSpeaker: 'CARL',
    commsLine: '“Six helical lands spinning all around us! Tony, whatever you do, please don’t punch Afterburner inside the barrel—”',
    tStart: 15.0,
    tEnd: 22.5,
  },
  {
    id: 'gas_cam_eject',
    num: '04',
    shortLabel: '4 · Gas Key & Ejection',
    holoTag: 'GAS KEY · 3 GAS RINGS',
    holoPos: [0.00, 2.52, 6.92],
    title: 'Direct-Impingement Gas Key, Cam Pin & Right-Side Ejection',
    desc: 'Following the stainless gas tube back into the staked carrier key, past the 3 McFarland gas rings, as brass ejects starboard.',
    commsSpeaker: 'TONY',
    commsLine: '“Riding the gas tube back past our factory-staked key and three McFarland rings. Watch the hot brass off starboard!”',
    tStart: 22.5,
    tEnd: 30.0,
  },
  {
    id: 'fcg_sear',
    num: '05',
    shortLabel: '5 · Hammer & Sear',
    holoTag: 'FCG SEAR & DISCONNECTOR',
    holoPos: [0.00, 1.82, 5.48],
    title: 'Fire Control Group: Hammer, Trigger & Disconnector',
    desc: 'Diving beside the lower receiver FCG pocket as the carrier resets the J-hook hammer onto the disconnector and gold trigger sear.',
    commsSpeaker: 'CARL',
    commsLine: '“Whoa, watch the J-hook hammer! If that sear clips my cap beacon, Tony’s putting Strike 43 on my clipboard!”',
    tStart: 30.0,
    tEnd: 36.5,
  },
  {
    id: 'buffer_tunnel',
    num: '06',
    shortLabel: '6 · 11-Coil Buffer',
    holoTag: 'H2 BUFFER · 11-COIL SPRING',
    holoPos: [0.00, 2.40, 2.95],
    title: 'Buffer Extension Tunnel & 11-Coil Recoil Spring',
    desc: 'Threading the receiver extension behind the reciprocating H2 buffer weight as the 11-coil stainless spring compresses and returns.',
    commsSpeaker: 'TONY',
    commsLine: '“Threading all 11 stainless buffer coils. Silky return stroke—hang tight, Carl, bringing ST-208 back around!”',
    tStart: 36.5,
    tEnd: 42.0,
  },
];

export const JOYRIDE_DURATION = 42.0;

const CREW_BOOST_LINES = [
  { speaker: 'CARL', line: '“AAAAGH TONY MY CLIPBOARD!! HANDS UP—WE JUST WENT FULL AFTERBURNER!!”' },
  { speaker: 'TONY', line: '“Twin nacelles at 110%—mustache wax holding steady at Mach 2.4! Grab the yellow bar, Carl!”' },
  { speaker: 'CARL', line: '“MY INCIDENT BEACON IS SPINNING AT 9,000 RPM!! THIS WAS NOT IN THE SHOP BRIEFING!”' },
  { speaker: 'TONY', line: '“Look at ST-208 eat up this bore! Smooth as electroless NP3+ on 8620 steel!”' },
];

const CREW_ROLL_LINES = [
  { speaker: 'TONY', line: '“360° horological clearance roll—check that twin-pocket symmetry, Carl Williams!”' },
  { speaker: 'CARL', line: '“SWEET MOTHER OF MIL-SPEC—WE’RE INVERTED INSIDE AN AR-15!!”' },
  { speaker: 'TONY', line: '“Zero rattle, zero bind! Keep your blue gloves inside the airframe, Carl!”' },
];

const WAYPOINTS = [
  // Stop 1 (0..7.5s): Dive into magwell throat -> fly longitudinally INSIDE Speed-Tac's Dual-Relief Pocket channel!
  { t: 0.0,  pos: [-0.32, 2.08, 5.95], look: [0.00, 2.20, 6.75] },
  { t: 2.5,  pos: [-0.09, 2.19, 6.18], look: [-0.04, 2.22, 7.05] },
  { t: 5.2,  pos: [-0.08, 2.20, 6.62], look: [0.00, 2.24, 7.45] },
  { t: 7.4,  pos: [-0.10, 2.25, 7.02], look: [0.00, 2.36, 7.85] },

  // Stop 2 (7.5..15.0s): Climb right up the polished M4 Feed Ramps & through the 7-Lug Barrel Extension!
  { t: 10.0, pos: [-0.08, 2.31, 7.34], look: [0.00, 2.40, 8.25] },
  { t: 12.6, pos: [-0.07, 2.39, 7.68], look: [0.00, 2.40, 9.10] },
  { t: 14.9, pos: [-0.06, 2.40, 8.25], look: [0.00, 2.40, 10.60] },

  // Stop 3 (15.0..22.5s): Fly RIGHT DOWN THE RIFLED BARREL BORE surrounded by the 6 helical lands!
  { t: 17.6, pos: [-0.05, 2.40, 9.15], look: [0.00, 2.40, 11.80] },
  { t: 20.2, pos: [-0.08, 2.41, 10.45], look: [0.00, 2.40, 14.20] },
  { t: 22.4, pos: [-0.18, 2.62, 10.10], look: [0.00, 2.58, 7.40] },

  // Stop 4 (22.5..30.0s): Fly BACKWARD along the Stainless Gas Tube -> Carrier Gas Key, 3 Gas Rings & Right Port!
  { t: 25.0, pos: [-0.14, 2.60, 7.85], look: [0.00, 2.46, 6.55] },
  { t: 27.6, pos: [-0.22, 2.44, 7.05], look: [0.00, 2.38, 6.20] },
  { t: 29.9, pos: [-0.20, 2.12, 6.08], look: [0.00, 1.84, 5.35] },

  // Stop 5 (30.0..36.5s): Hover cleanly outside -X cutaway of Lower Receiver FCG Pocket framing Hammer, Gold Trigger & Sear!
  { t: 31.2, pos: [-0.68, 1.84, 5.74], look: [0.00, 1.76, 5.48] },
  { t: 33.8, pos: [-0.64, 1.80, 5.38], look: [0.00, 1.78, 5.52] },
  { t: 36.1, pos: [-0.36, 2.28, 4.35], look: [0.00, 2.40, 2.65] },

  // Stop 6 (36.5..42.0s): Fly INSIDE the 11-Coil Helical Buffer Spring Tunnel & loop back to Magwell!
  { t: 38.2, pos: [-0.04, 2.40, 3.45], look: [0.00, 2.40, 1.65] },
  { t: 40.5, pos: [-0.28, 2.28, 4.55], look: [0.00, 2.18, 6.20] },
  { t: 42.0, pos: [-0.32, 2.08, 5.95], look: [0.00, 2.20, 6.75] },
];

function makeHoloBadgeSprite(numStr, labelStr) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = 'rgba(6, 10, 18, 0.96)';
  ctx.beginPath();
  ctx.roundRect(8, 16, 496, 96, 16);
  ctx.fill();

  ctx.strokeStyle = '#38d6f5';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#f4c45a';
  ctx.font = '800 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`CHECKPOINT ${numStr}`, 28, 46);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(labelStr, 28, 84);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.34, 0.085, 1);
  return sp;
}

function makeShipTailPlateMesh() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 88, 14);
  ctx.fill();
  ctx.strokeStyle = '#f4c45a';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#38d6f5';
  ctx.font = '900 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ST-208', 128, 34);

  ctx.fillStyle = '#f4c45a';
  ctx.font = '800 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('CARL: 42 STRIKES', 128, 68);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.024, 0.009), mat);
  mesh.position.set(0, 0.0135, -0.058);
  mesh.rotation.y = Math.PI; // Faces rear (-Z) so Chase Cam reads it crisp & upright!
  return mesh;
}

export class MiniatureJoyrideController {
  constructor({ scene, camera, world, audio = null, onStateChange = null, onComms = null }) {
    this.scene = scene;
    this.camera = camera;
    this.world = world;
    this.audio = audio || world?.audio || null;
    this.onStateChange = onStateChange;
    this.onComms = onComms;

    this.active = false;
    this.pilotMode = false;
    this.viewMode = 'chase'; // 'chase' | 'selfie' | 'cockpit'
    this.microFreeze = false;
    this.playing = true;
    this.t = 0.0;

    // Fast Tour & Starfighter Flight State ("and it's slow lol" -> SOLVED!)
    this.tourSpeedMult = 2.0; // Default brisk 2.0x tour speed (cycles 1x -> 2x -> 4x)
    this.boostTimer = 0.0;    // Timed Afterburner burst from UI button or hotkey
    this.isBoosting = false;
    this._wasShiftBoost = false;
    this._rollTimer = 0.0;
    this._rollDuration = 0.68;
    this._rollDir = 1.0;

    this.craftPos = new THREE.Vector3(-0.32, 2.08, 5.95);
    this.craftLook = new THREE.Vector3(0.0, 2.20, 6.75);
    this._prevCraftPos = this.craftPos.clone();
    this._pilotVel = new THREE.Vector3();
    this._chaseCamPos = new THREE.Vector3(-0.32, 2.15, 5.72);
    this._chaseCamInitialized = false;
    this.currentSpeedMps = 0.0;

    this.pilotYaw = 0.0;
    this.pilotPitch = 0.05;
    this.bankAngle = 0.0;
    this._turnRateSmooth = 0.0;
    this._pitchRateSmooth = 0.0;

    // Crew Radio Comms State
    this.currentComms = {
      speaker: 'TONY',
      line: JOYRIDE_STOPS[0].commsLine,
      urgent: false,
    };
    this._boostLineIdx = 0;
    this._rollLineIdx = 0;
    this._lastCommsStopId = '';
    this._inEastSpineZone = false;

    // Scene Graph & Articulated Crew Pivots
    this.craftGroup = null;
    this.fallbackShipGroup = null;
    this.shipRoot = null;
    this.podPivotL = null;
    this.podPivotR = null;
    this.plumeOuterL = null;
    this.plumeOuterR = null;
    this.plumeCoreL = null;
    this.plumeCoreR = null;
    this.shockRingsL = [];
    this.shockRingsR = [];
    this.tonyBodyGroup = null;
    this.tonyHandsGroup = null;
    this.tonyHeadPivot = null;
    this.tonyMustacheL = null;
    this.tonyMustacheR = null;
    this.carlRootGroup = null;
    this.carlHeadPivot = null;
    this.carlBeaconPivot = null;
    this.carlArmPivotL = null;
    this.carlArmPivotR = null;
    this.glbLoaded = false;

    this.holoGroup = null;
    this.checkpoints = [];
    this.scannerFan = null;
    this.probePointLight = null;
    this.warpStreaks = null;
    this._warpPositions = null;
    this._warpSeeds = null;

    this._prevCycleSpeed = 1.0;

    // Reusable scratch vectors (zero per-frame GC churn!)
    this._vFwd = new THREE.Vector3();
    this._vRight = new THREE.Vector3();
    this._vUp = new THREE.Vector3(0, 1, 0);
    this._vRenderPos = new THREE.Vector3();
    this._vCamTarget = new THREE.Vector3();
    this._vDesiredCam = new THREE.Vector3();

    this._buildMicroCraftMesh();
    this._buildWarpSpeedStreaks();
    this._buildHoloCheckpoints();
    this._loadSculptedCrewStarfighter();
  }

  _emitComms(speaker, line, urgent = false, playChirp = false) {
    this.currentComms = { speaker, line, urgent: Boolean(urgent) };
    if (playChirp && this.audio?.playCommsChirp) {
      this.audio.playCommsChirp();
    }
    if (this.onComms) {
      this.onComms(this.currentComms);
    }
  }

  _buildHoloCheckpoints() {
    const grp = new THREE.Group();
    grp.name = 'SpeedTac_JoyrideHoloCheckpoints';
    grp.visible = false;

    for (const s of JOYRIDE_STOPS) {
      const node = new THREE.Group();
      node.position.set(...s.holoPos);

      const outerMat = new THREE.MeshBasicMaterial({
        color: 0x38d6f5,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xf4c45a,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.0035, 8, 32), outerMat);
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.0028, 8, 28), innerMat);
      const badge = makeHoloBadgeSprite(s.num, s.holoTag);
      badge.position.set(0, 0.105, 0);

      node.add(outerRing, innerRing, badge);
      grp.add(node);
      this.checkpoints.push({ stop: s, node, outerRing, innerRing, outerMat, innerMat, badge });
    }

    this.holoGroup = grp;
    this.scene.add(grp);
  }

  _makeThrusterPlumeSet() {
    const holder = new THREE.Group();
    holder.position.set(0, 0, -0.028);

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0x38d6f5,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Cone tip pointing along -Z (exhaust streaming aft)
    const outerGeo = new THREE.ConeGeometry(0.0068, 0.038, 14, 1, true);
    outerGeo.rotateX(-Math.PI * 0.5);
    outerGeo.translate(0, 0, -0.019);
    const outer = new THREE.Mesh(outerGeo, outerMat);

    const coreGeo = new THREE.ConeGeometry(0.0038, 0.024, 12);
    coreGeo.rotateX(-Math.PI * 0.5);
    coreGeo.translate(0, 0, -0.012);
    const core = new THREE.Mesh(coreGeo, coreMat);

    const rings = [];
    for (let k = 0; k < 2; k++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xf4c45a,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const rMesh = new THREE.Mesh(new THREE.RingGeometry(0.0018, 0.0048 - k * 0.001, 14), rMat);
      rMesh.position.set(0, 0, -0.012 - k * 0.013);
      holder.add(rMesh);
      rings.push(rMesh);
    }

    holder.add(outer, core);
    return { holder, outer, core, rings };
  }

  _buildMicroCraftMesh() {
    const g = new THREE.Group();
    g.name = 'SpeedTac_MicroProbeCraft';
    g.visible = false;

    // 1. Lightweight Instant Fallback Group (hidden automatically once joyride_st208_crew_ship.glb resolves)
    const fb = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e2634, metalness: 0.86, roughness: 0.24 });
    const bodyGeo = new THREE.CapsuleGeometry(0.016, 0.055, 8, 14);
    bodyGeo.rotateX(Math.PI * 0.5);
    fb.add(new THREE.Mesh(bodyGeo, hullMat));
    g.add(fb);
    this.fallbackShipGroup = fb;

    // 2. Sculpted ST-208 Ship + Articulated Tony & Carl Hierarchy
    const shipRoot = new THREE.Group();
    shipRoot.name = 'ST208_TandemStarfighter';
    g.add(shipRoot);
    this.shipRoot = shipRoot;

    // Twin Vectored Nacelle Pivots (exact Blender origin offsets: ±0.038, -0.003, -0.024)
    this.podPivotL = new THREE.Group();
    this.podPivotL.position.set(0.038, -0.003, -0.024);
    this.podPivotR = new THREE.Group();
    this.podPivotR.position.set(-0.038, -0.003, -0.024);
    shipRoot.add(this.podPivotL, this.podPivotR);

    const plumeL = this._makeThrusterPlumeSet();
    const plumeR = this._makeThrusterPlumeSet();
    this.podPivotL.add(plumeL.holder);
    this.podPivotR.add(plumeR.holder);
    this.plumeOuterL = plumeL.outer;
    this.plumeCoreL = plumeL.core;
    this.shockRingsL = plumeL.rings;
    this.plumeOuterR = plumeR.outer;
    this.plumeCoreR = plumeR.core;
    this.shockRingsR = plumeR.rings;

    // Foreman Tony Groups (Front Seat Pilot)
    this.tonyBodyGroup = new THREE.Group();
    this.tonyHandsGroup = new THREE.Group();
    this.tonyHeadPivot = new THREE.Group();
    this.tonyHeadPivot.position.set(0, 0.024, 0.010);

    this.tonyMustacheL = new THREE.Group();
    this.tonyMustacheL.position.set(0.004, -0.0035, 0.0098);
    this.tonyMustacheR = new THREE.Group();
    this.tonyMustacheR.position.set(-0.004, -0.0035, 0.0098);
    this.tonyHeadPivot.add(this.tonyMustacheL, this.tonyMustacheR);
    shipRoot.add(this.tonyBodyGroup, this.tonyHandsGroup, this.tonyHeadPivot);

    // Carl Williams Groups (Stadium-Elevated Rear RIO Rumble-Seat — 42 Strikes)
    this.carlRootGroup = new THREE.Group();
    this.carlHeadPivot = new THREE.Group();
    this.carlHeadPivot.position.set(0, 0.0355, -0.024);
    this.carlBeaconPivot = new THREE.Group();
    this.carlBeaconPivot.position.set(0, 0.0155, 0);
    this.carlHeadPivot.add(this.carlBeaconPivot);

    this.carlArmPivotL = new THREE.Group();
    this.carlArmPivotL.position.set(0.0115, 0.025, -0.023);
    this.carlArmPivotR = new THREE.Group();
    this.carlArmPivotR.position.set(-0.0115, 0.025, -0.023);
    this.carlRootGroup.add(this.carlHeadPivot, this.carlArmPivotL, this.carlArmPivotR);
    shipRoot.add(this.carlRootGroup);

    // Subtle Dark Smoked Windscreen Lip (zero emissive glare so Cockpit & Selfie Cams stay crystal-clear!)
    const windGeo = new THREE.CylinderGeometry(0.0175, 0.020, 0.0045, 20, 1, true, -Math.PI * 0.40, Math.PI * 0.80);
    const windMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.15,
      metalness: 0.35,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    });
    const windscreen = new THREE.Mesh(windGeo, windMat);
    windscreen.position.set(0, 0.0142, 0.026);
    windscreen.rotation.x = -0.22;
    shipRoot.add(windscreen);

    // Engraved Tail Plate ("ST-208 • CARL: 42 STRIKES")
    shipRoot.add(makeShipTailPlateMesh());

    // Twin Volumetric Xenon Headlamp Cones (zero-shader-cost additive cones!)
    const coneGeo = new THREE.ConeGeometry(0.036, 0.24, 14, 1, true);
    coneGeo.rotateX(-Math.PI * 0.5);
    coneGeo.translate(0, 0, 0.13);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff4d6,
      transparent: true,
      opacity: 0.038,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const sx of [-1, 1]) {
      const beam = new THREE.Mesh(coneGeo, coneMat);
      beam.position.set(sx * 0.013, 0.002, 0.056);
      shipRoot.add(beam);
    }

    // Forward Green Metrology Laser Scanner Fan
    const scanGeo = new THREE.BufferGeometry();
    scanGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          0, -0.006, 0.068,
          -0.065, -0.024, 0.22,
          0.065, -0.024, 0.22,
        ]),
        3
      )
    );
    this.scannerFan = new THREE.Mesh(
      scanGeo,
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    shipRoot.add(this.scannerFan);

    // PERFORMANCE & EXPOSURE FIX: Forward headlamp PointLight placed 0.24m ahead of the nose (decay=1.0, gentle intensity)
    // so it illuminates rifle rifling ahead WITHOUT causing inverse-square white bloom washout on Tony & Carl!
    this.probePointLight = new THREE.PointLight(0xe0f2fe, 0.0, 1.8, 1.0);
    this.probePointLight.castShadow = false;
    this.scene.add(this.probePointLight);

    this.craftGroup = g;
    this.scene.add(g);
  }

  _buildWarpSpeedStreaks() {
    const count = 64;
    const positions = new Float32Array(count * 6);
    const seeds = new Float32Array(count * 4); // [x, y, zPhase, lenScale]
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2.0 + (i % 5) * 0.37;
      const rad = 0.048 + ((i * 19) % 100) / 100 * 0.19;
      seeds[i * 4 + 0] = Math.cos(ang) * rad;
      seeds[i * 4 + 1] = Math.sin(ang) * rad * 0.72 + 0.015;
      seeds[i * 4 + 2] = ((i * 37) % 100) / 100;
      seeds[i * 4 + 3] = 0.7 + ((i * 13) % 10) * 0.07;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.name = 'SpeedTac_MicroProbeCraft_WarpStreaks';
    lines.frustumCulled = false;
    lines.visible = false;
    this.craftGroup.add(lines);
    this.warpStreaks = lines;
    this._warpPositions = positions;
    this._warpSeeds = seeds;
  }

  _loadSculptedCrewStarfighter() {
    const loader = new GLTFLoader();
    loader.load(
      './assets/models/joyride_st208_crew_ship.glb?v=20261203i',
      (gltf) => {
        const meshes = [];
        gltf.scene.traverse((node) => {
          if (node.isMesh) meshes.push(node);
        });

        for (const m of meshes) {
          m.castShadow = false;
          m.receiveShadow = false;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (!mat) continue;
            if ('envMapIntensity' in mat) {
              mat.envMapIntensity = 0.92;
            }
            if ('emissiveIntensity' in mat && mat.emissiveIntensity > 0.85) {
              mat.emissiveIntensity = 0.78;
            }
          }

          const nm = m.name || '';
          if (nm.startsWith('Pod_L_')) {
            this.podPivotL.add(m);
          } else if (nm.startsWith('Pod_R_')) {
            this.podPivotR.add(m);
          } else if (nm.startsWith('TonyMustache_L_')) {
            this.tonyMustacheL.add(m);
          } else if (nm.startsWith('TonyMustache_R_')) {
            this.tonyMustacheR.add(m);
          } else if (nm.startsWith('TonyHead_')) {
            this.tonyHeadPivot.add(m);
          } else if (nm === 'Tony_Torso' || nm === 'Tony_Collar') {
            this.tonyBodyGroup.add(m);
          } else if (nm.startsWith('Tony_Arm_') || nm.startsWith('Tony_Glove_')) {
            this.tonyHandsGroup.add(m);
          } else if (nm.startsWith('CarlBeacon_')) {
            this.carlBeaconPivot.add(m);
          } else if (nm.startsWith('CarlHead_')) {
            this.carlHeadPivot.add(m);
          } else if (nm.startsWith('CarlArm_L_')) {
            this.carlArmPivotL.add(m);
          } else if (nm.startsWith('CarlArm_R_')) {
            this.carlArmPivotR.add(m);
          } else if (nm.startsWith('Carl_')) {
            this.carlRootGroup.add(m);
          } else {
            this.shipRoot.add(m);
          }
        }

        if (this.fallbackShipGroup) {
          this.fallbackShipGroup.visible = false;
        }
        this.glbLoaded = true;
        this._syncCrewVisibilityForCamera();
      },
      undefined,
      (err) => {
        console.warn('[ST-208 Joyride] Fallback craft active:', err);
      }
    );
  }

  _syncCrewVisibilityForCamera() {
    if (!this.craftGroup) return;
    this.craftGroup.visible = Boolean(this.active);
    const inCockpit = this.viewMode === 'cockpit';
    // In First-Person Cockpit Cam, hide Tony's head/torso & Carl behind the lens while keeping
    // Tony's yellow builder gloves on the twin golden flight sticks + the glowing holo-dash!
    if (this.tonyHeadPivot) this.tonyHeadPivot.visible = !inCockpit;
    if (this.tonyBodyGroup) this.tonyBodyGroup.visible = !inCockpit;
    if (this.carlRootGroup) this.carlRootGroup.visible = !inCockpit;
    if (this.tonyHandsGroup) this.tonyHandsGroup.visible = true;
  }

  enter(stopIndex = 0) {
    const ar = this.world?.arCycle3D;
    if (!this.active) {
      this._prevCycleSpeed = ar?.cycleSpeed ?? 1.0;
    }
    this.active = true;
    this.pilotMode = false;
    this.microFreeze = false;
    this.playing = true;
    this.boostTimer = 0.0;
    this.isBoosting = false;
    this._rollTimer = 0.0;
    this._pilotVel.set(0, 0, 0);
    this._chaseCamInitialized = false;

    const stop = JOYRIDE_STOPS[Math.max(0, Math.min(JOYRIDE_STOPS.length - 1, stopIndex))] || JOYRIDE_STOPS[0];
    this.t = stop.tStart;
    this._lastCommsStopId = stop.id;
    this._emitComms(stop.commsSpeaker, stop.commsLine, false, false);

    if (ar) {
      ar.setVariant('speedtac');
      ar.setMode('cycle');
      ar.setCyclePaused(false);
      ar.setCycleSpeed(0.38);
    }

    this.camera.near = 0.006;
    this.camera.far = 160;
    this.camera.fov = this._baseFovForView();
    this.camera.updateProjectionMatrix();

    this._syncSplinePose(0.016);
    this._prevCraftPos.copy(this.craftPos);
    this._syncCrewVisibilityForCamera();
    if (this.holoGroup) this.holoGroup.visible = true;
    if (this.probePointLight) this.probePointLight.intensity = 0.42;
    if (this.onStateChange) this.onStateChange(true, this.getCurrentStop());
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    this.pilotMode = false;
    this.microFreeze = false;
    this.boostTimer = 0.0;
    this.isBoosting = false;
    this._rollTimer = 0.0;
    if (this.craftGroup) this.craftGroup.visible = false;
    if (this.warpStreaks) this.warpStreaks.visible = false;
    if (this.holoGroup) this.holoGroup.visible = false;
    if (this.probePointLight) this.probePointLight.intensity = 0.0;

    const ar = this.world?.arCycle3D;
    if (ar) {
      ar.setCycleSpeed(this._prevCycleSpeed || 1.0);
      ar.setCyclePaused(false);
    }
    this.camera.up.set(0, 1, 0);
    this.camera.near = 0.04;
    this.camera.far = 160;
    this.camera.fov = 50;
    this.camera.updateProjectionMatrix();

    if (this.onStateChange) this.onStateChange(false, null);
  }

  toggle() {
    if (this.active) this.exit();
    else this.enter(0);
    return this.active;
  }

  _baseFovForView() {
    if (this.viewMode === 'cockpit') return 64;
    if (this.viewMode === 'selfie') return 58;
    return 52;
  }

  cycleTourSpeed() {
    const tiers = [1.0, 2.0, 4.0];
    const idx = tiers.findIndex((v) => Math.abs(v - this.tourSpeedMult) < 0.15);
    this.tourSpeedMult = tiers[(idx + 1) % tiers.length];
    if (this.pilotMode) {
      this.setPilotMode(false);
      this.playing = true;
    }
    if (this.tourSpeedMult >= 3.5) {
      this._emitComms('CARL', '“4x EXPRESS TOUR?! TONY WE’RE THREADING SEVEN BOLT LUGS AT SUPERSONIC SPEED!!”', true, true);
    } else if (this.tourSpeedMult >= 1.8) {
      this._emitComms('TONY', '“2x Starfighter Cruise set—snappy tour pace right through all 6 internal stations.”', false, true);
    } else {
      this._emitComms('TONY', '“1x Inspection Cruise—steady horological pass through the receiver.”', false, true);
    }
    return this.tourSpeedMult;
  }

  triggerBoostPulse(durationSec = 1.65) {
    if (!this.active) return;
    this.boostTimer = Math.max(this.boostTimer, durationSec);
    this.audio?.playAfterburnerBoost?.(this.craftPos);
    const pick = CREW_BOOST_LINES[this._boostLineIdx % CREW_BOOST_LINES.length];
    this._boostLineIdx++;
    this._emitComms(pick.speaker, pick.line, true, false);
  }

  triggerBarrelRoll(dir = 1) {
    if (!this.active) return;
    if (this._rollTimer <= 0.05) {
      this._rollDir = dir >= 0 ? 1.0 : -1.0;
      this._rollTimer = this._rollDuration;
      this.audio?.playBarrelRollWhir?.(this.craftPos);
      const pick = CREW_ROLL_LINES[this._rollLineIdx % CREW_ROLL_LINES.length];
      this._rollLineIdx++;
      this._emitComms(pick.speaker, pick.line, true, false);
    }
  }

  notifyCarrierSwap(variant) {
    if (!this.active) return;
    if (variant === 'flat') {
      this._emitComms(
        'CARL',
        '“WHOA TONY DUCK!! Standard Flat carrier overhead—zero relief, top round is pinned solid against flat steel!”',
        true,
        true
      );
    } else {
      this._emitComms(
        'TONY',
        '“Speed-Tac Dual-Relief restored (U.S. Pat. 11,204,208 B1)! Twin pockets overhead—all 30 click home.”',
        false,
        true
      );
    }
  }

  toggleMicroFreeze(force = null) {
    this.microFreeze = force !== null ? Boolean(force) : !this.microFreeze;
    const ar = this.world?.arCycle3D;
    if (ar && this.active) {
      ar.setCycleSpeed(this.microFreeze ? 0.06 : 0.38);
      ar.setCyclePaused(false);
    }
    if (this.active) {
      this._emitComms(
        this.microFreeze ? 'TONY' : 'CARL',
        this.microFreeze
          ? '“0.06x Horological Time-Dilation engaged—inspect every chamfer and lug at micro-scale.”'
          : '“Time-freeze off—holding onto my blue cap again!”',
        false,
        true
      );
    }
    return this.microFreeze;
  }

  jumpToStop(idx) {
    if (!this.active) {
      this.enter(idx);
      return;
    }
    const stop = JOYRIDE_STOPS[Math.max(0, Math.min(JOYRIDE_STOPS.length - 1, idx))];
    if (!stop) return;
    this.pilotMode = false;
    this.playing = true;
    this._chaseCamInitialized = false;
    this.t = stop.tStart + 0.15;
    this._syncSplinePose(0.016);
    this._prevCraftPos.copy(this.craftPos);
    this._lastCommsStopId = stop.id;
    this._emitComms(stop.commsSpeaker, stop.commsLine, false, true);
    if (this.onStateChange) this.onStateChange(true, stop);
  }

  setTourTime(tSec) {
    if (!this.active) this.enter(0);
    this.pilotMode = false;
    this.playing = false;
    this.t = ((tSec % JOYRIDE_DURATION) + JOYRIDE_DURATION) % JOYRIDE_DURATION;
    this._syncSplinePose(0.016);
  }

  setViewMode(mode) {
    const valid = (mode === 'selfie' || mode === 'cockpit') ? mode : 'chase';
    this.viewMode = valid;
    this._chaseCamInitialized = false;
    if (this.active) {
      this._syncCrewVisibilityForCamera();
      this.camera.fov = this._baseFovForView();
      this.camera.updateProjectionMatrix();
      if (valid === 'selfie') {
        this._emitComms('TONY', '“Hood Selfie-Cam live! Looking sharp, Carl Williams—wave to the shop!”', false, true);
      } else if (valid === 'cockpit') {
        this._emitComms('TONY', '“First-Person Cockpit HUD up—yellow gloves on the sticks, nose prongs locked!”', false, true);
      } else {
        this._emitComms('CARL', '“Chase Drone locked behind ST-208—check out those twin shock-diamond plumes!”', false, true);
      }
    }
    return this.viewMode;
  }

  cycleViewMode() {
    const order = ['chase', 'selfie', 'cockpit'];
    const next = order[(order.indexOf(this.viewMode) + 1) % order.length];
    return this.setViewMode(next);
  }

  setPilotMode(enabled) {
    const next = Boolean(enabled);
    if (next && !this.pilotMode) {
      const dir = new THREE.Vector3().subVectors(this.craftLook, this.craftPos).normalize();
      this.pilotYaw = Math.atan2(dir.x, dir.z);
      this.pilotPitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.92, 0.92));
      this._pilotVel.set(0, 0, 0);
      this._emitComms(
        'TONY',
        '“Manual sticks live! [WASD] cruise, [Arrows/Mouse] bank & turn, [Shift] Afterburner, [R] Barrel Roll!”',
        false,
        true
      );
    }
    this.pilotMode = next;
    if (this.onStateChange) this.onStateChange(this.active, this.getCurrentStop());
  }

  handlePointerLook(dx, dy) {
    if (!this.active) return false;
    if (!this.pilotMode) {
      this.setPilotMode(true);
    }
    const prevYaw = this.pilotYaw;
    const prevPitch = this.pilotPitch;
    this.pilotYaw -= dx * 0.0046;
    this.pilotPitch = THREE.MathUtils.clamp(this.pilotPitch - dy * 0.0038, -1.22, 1.22);
    this._turnRateSmooth = THREE.MathUtils.lerp(this._turnRateSmooth, (prevYaw - this.pilotYaw) * 18.0, 0.35);
    this._pitchRateSmooth = THREE.MathUtils.lerp(this._pitchRateSmooth, (this.pilotPitch - prevPitch) * 18.0, 0.35);
    return true;
  }

  getCurrentStop() {
    const wrapped = ((this.t % JOYRIDE_DURATION) + JOYRIDE_DURATION) % JOYRIDE_DURATION;
    for (const s of JOYRIDE_STOPS) {
      if (wrapped >= s.tStart && wrapped < s.tEnd) return s;
    }
    return JOYRIDE_STOPS[0];
  }

  getSpeedReadout() {
    if (this._rollTimer > 0) {
      return '360° ROLL 🌀';
    }
    if (this.isBoosting) {
      const machB = Math.max(2.4, (this.currentSpeedMps * 25.0) / 80.0);
      return `MACH ${machB.toFixed(1)} ⚡`;
    }
    if (!this.pilotMode && !this.playing && this.currentSpeedMps < 0.05) {
      return 'HOVER • 0.0';
    }
    const mach = Math.max(0.6, (this.currentSpeedMps * 25.0) / 55.0);
    return `MACH ${mach.toFixed(1)}`;
  }

  _evalTimedWaypoint(tSec, key) {
    const pts = WAYPOINTS;
    const n = pts.length - 1;
    let seg = 0;
    for (let i = 0; i < n; i++) {
      if (tSec >= pts[i].t && tSec <= pts[i + 1].t) {
        seg = i;
        break;
      }
    }
    const span = Math.max(0.001, pts[seg + 1].t - pts[seg].t);
    const s = THREE.MathUtils.clamp((tSec - pts[seg].t) / span, 0, 1);
    const p0 = pts[(seg - 1 + n) % n][key];
    const p1 = pts[seg][key];
    const p2 = pts[seg + 1][key];
    const p3 = pts[(seg + 2) % n][key];
    const s2 = s * s;
    const s3 = s2 * s;
    const cr = (v0, v1, v2, v3) =>
      0.5 * ((2 * v1) + (-v0 + v2) * s + (2 * v0 - 5 * v1 + 4 * v2 - v3) * s2 + (-v0 + 3 * v1 - 3 * v2 + v3) * s3);
    return new THREE.Vector3(
      cr(p0[0], p1[0], p2[0], p3[0]),
      cr(p0[1], p1[1], p2[1], p3[1]),
      cr(p0[2], p1[2], p2[2], p3[2])
    );
  }

  _syncSplinePose(dt) {
    const wrapped = ((this.t % JOYRIDE_DURATION) + JOYRIDE_DURATION) % JOYRIDE_DURATION;
    const targetPos = this._evalTimedWaypoint(wrapped, 'pos');
    const targetLook = this._evalTimedWaypoint(wrapped, 'look');
    const prevX = this.craftPos.x;
    const prevY = this.craftPos.y;
    this.craftPos.copy(targetPos);
    this.craftLook.copy(targetLook);
    const lateralVel = (this.craftPos.x - prevX) / Math.max(0.001, dt);
    const vertVel = (this.craftPos.y - prevY) / Math.max(0.001, dt);
    // Moving right (-X in +Z ship frame) -> positive bankAngle dips right (-X) wing cleanly!
    const desiredBank = THREE.MathUtils.clamp(-lateralVel * 0.42, -0.52, 0.52);
    this.bankAngle = THREE.MathUtils.lerp(this.bankAngle, desiredBank, 0.16);
    this._turnRateSmooth = THREE.MathUtils.lerp(this._turnRateSmooth, -lateralVel * 0.6, 0.15);
    this._pitchRateSmooth = THREE.MathUtils.lerp(this._pitchRateSmooth, vertVel * 0.45, 0.15);
  }

  update(dt, elapsed, keys) {
    if (!this.active) return false;
    const safeDt = Math.max(0.001, Math.min(0.05, dt || 0.016));

    // Afterburner state: either timed UI pulse OR holding Shift!
    const shiftHeld = Boolean(keys && keys.has('shift'));
    if (shiftHeld && !this._wasShiftBoost) {
      this.audio?.playAfterburnerBoost?.(this.craftPos);
      const pick = CREW_BOOST_LINES[this._boostLineIdx % CREW_BOOST_LINES.length];
      this._boostLineIdx++;
      this._emitComms(pick.speaker, pick.line, true, false);
    }
    this._wasShiftBoost = shiftHeld;

    if (this.boostTimer > 0) {
      this.boostTimer = Math.max(0, this.boostTimer - safeDt);
    }
    this.isBoosting = shiftHeld || this.boostTimer > 0;

    // 360° Barrel Roll timer
    let rollSpinOffset = 0.0;
    if (this._rollTimer > 0) {
      this._rollTimer = Math.max(0, this._rollTimer - safeDt);
      const u = 1.0 - this._rollTimer / this._rollDuration;
      const eased = u * u * (3.0 - 2.0 * u);
      rollSpinOffset = eased * Math.PI * 2.0 * this._rollDir;
    }

    const manualInput = keys && (
      keys.has('w') || keys.has('s') || keys.has('a') || keys.has('d') ||
      keys.has('arrowup') || keys.has('arrowdown') || keys.has('arrowleft') || keys.has('arrowright') ||
      keys.has('q') || keys.has('e')
    );
    if (manualInput && !this.pilotMode) {
      this.setPilotMode(true);
    }

    this._prevCraftPos.copy(this.craftPos);

    if (this.pilotMode) {
      let fwd = 0, right = 0, up = 0, yawTurn = 0;
      if (keys) {
        if (keys.has('w') || keys.has('arrowup')) fwd += 1;
        if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
        if (keys.has('d')) right += 1;
        if (keys.has('a')) right -= 1;
        // Left/Right Arrows bank & yaw smoothly so keyboard-only flying feels like Rogue Squadron!
        if (keys.has('arrowright')) yawTurn += 1;
        if (keys.has('arrowleft')) yawTurn -= 1;
        if (keys.has('e') || keys.has(' ')) up += 1;
        if (keys.has('q') || keys.has('control')) up -= 1;
      }
      // During a button-triggered boost in Pilot Mode with no WASD held, rocket forward automatically!
      if (this.boostTimer > 0 && fwd === 0 && right === 0 && up === 0) {
        fwd = 1;
      }

      if (yawTurn !== 0) {
        this.pilotYaw -= yawTurn * 1.95 * safeDt;
      }
      this._turnRateSmooth = THREE.MathUtils.lerp(this._turnRateSmooth, yawTurn * 1.1 + right * 0.55, 0.16);
      this._pitchRateSmooth = THREE.MathUtils.lerp(this._pitchRateSmooth, up * 0.55, 0.16);

      // FAST STARFIGHTER VELOCITY: 4.2 m/s agile cruise, 11.5 m/s Afterburner Boost!
      const baseCruise = this.microFreeze ? 1.65 : 4.2;
      const maxSpd = this.isBoosting ? 11.5 : baseCruise;

      const cp = Math.cos(this.pilotPitch);
      const dir = this._vFwd.set(
        Math.sin(this.pilotYaw) * cp,
        Math.sin(this.pilotPitch),
        Math.cos(this.pilotYaw) * cp
      );
      const rVec = this._vRight.set(-Math.cos(this.pilotYaw), 0, Math.sin(this.pilotYaw));

      const targetVel = new THREE.Vector3();
      targetVel.addScaledVector(dir, fwd * maxSpd);
      targetVel.addScaledVector(rVec, right * maxSpd * 0.82);
      targetVel.y += up * maxSpd * 0.78;

      const accelSmooth = 1.0 - Math.exp(-10.5 * safeDt);
      this._pilotVel.lerp(targetVel, accelSmooth);
      this.craftPos.addScaledVector(this._pilotVel, safeDt);

      // Full Two-Spine Obsidian Hall Flight Envelope (fly from West Rifle right over to East CNC & Robots!)
      this.craftPos.x = THREE.MathUtils.clamp(this.craftPos.x, -11.2, 18.2);
      this.craftPos.y = THREE.MathUtils.clamp(this.craftPos.y, 0.38, 7.6);
      this.craftPos.z = THREE.MathUtils.clamp(this.craftPos.z, -12.2, 17.2);

      this.craftLook.copy(this.craftPos).addScaledVector(dir, 0.55);

      // Crisp fighter bank into strafe + yaw turns!
      const targetBank = THREE.MathUtils.clamp((right * 0.42) + (yawTurn * 0.48), -0.68, 0.68);
      this.bankAngle = THREE.MathUtils.lerp(this.bankAngle, targetBank, 1.0 - Math.exp(-9.0 * safeDt));

      // East Spine flyby callout!
      const nowEast = this.craftPos.x > 3.8;
      if (nowEast && !this._inEastSpineZone) {
        this._inEastSpineZone = true;
        this._emitComms(
          'TONY',
          '“Buzzing the East Manufacturing Spine—5-axis CNC trunnion on E1 and laser CMM holding sub-thou!”',
          false,
          true
        );
      } else if (!nowEast && this.craftPos.x < 2.2) {
        this._inEastSpineZone = false;
      }
    } else {
      if (this.playing) {
        const baseRate = this.microFreeze ? 0.25 : this.tourSpeedMult;
        const boostMult = this.isBoosting ? 2.5 : 1.0;
        this.t = (this.t + safeDt * baseRate * boostMult) % JOYRIDE_DURATION;
      }
      this._syncSplinePose(safeDt);

      const curStop = this.getCurrentStop();
      if (curStop && curStop.id !== this._lastCommsStopId && this.playing) {
        this._lastCommsStopId = curStop.id;
        this._emitComms(curStop.commsSpeaker, curStop.commsLine, false, false);
      }
    }

    // Measure live airspeed
    const instSpeed = this.craftPos.distanceTo(this._prevCraftPos) / safeDt;
    this.currentSpeedMps = THREE.MathUtils.lerp(this.currentSpeedMps, instSpeed, 0.22);

    // Animate 3D Holographic Checkpoints inside the rifle!
    for (let i = 0; i < this.checkpoints.length; i++) {
      const cp = this.checkpoints[i];
      const dist = this.craftPos.distanceTo(cp.node.position);
      const near = dist < 0.85;
      cp.outerRing.rotation.z = elapsed * 1.6 + i;
      cp.innerRing.rotation.z = -elapsed * 2.4 - i;
      cp.outerMat.color.setHex(near ? 0x4ade80 : 0x38d6f5);
      cp.outerMat.opacity = near ? 0.72 : 0.32;
      cp.innerMat.opacity = near ? 0.76 : 0.36;
      const sc = near ? (1.0 + 0.08 * Math.sin(elapsed * 9.0)) : 0.85;
      cp.outerRing.scale.setScalar(sc);
      // Smoothly fade badge when ultra-close (<0.38m) or in reverse Selfie-Cam so it never blocks the crew!
      const closeFade = THREE.MathUtils.smoothstep(dist, 0.16, 0.42);
      const distFade = THREE.MathUtils.clamp(1.35 - dist * 0.50, 0.18, 0.92);
      cp.badge.visible = this.viewMode !== 'selfie' && closeFade > 0.02;
      cp.badge.material.opacity = distFade * closeFade;
    }

    // Hover micro-vibration + engine purr
    const bobAmp = this.isBoosting ? 0.0018 : 0.0032;
    const bobY = Math.sin(elapsed * (this.isBoosting ? 24.0 : 4.4)) * bobAmp;
    const renderCraftPos = this._vRenderPos.copy(this.craftPos);
    renderCraftPos.y += bobY;

    this.craftGroup.position.copy(renderCraftPos);
    this.craftGroup.lookAt(this.craftLook);
    this.craftGroup.rotateZ(this.bankAngle + rollSpinOffset);
    this._syncCrewVisibilityForCamera();

    const fwdDir = this._vFwd.subVectors(this.craftLook, renderCraftPos).normalize();
    const rightDir = this._vRight.crossVectors(this._vUp, fwdDir).normalize(); // +X = Pilot's Left, -X = Pilot's Right
    if (rightDir.lengthSq() < 1e-5) rightDir.set(1, 0, 0);
    const orthoUp = new THREE.Vector3().crossVectors(fwdDir, rightDir).normalize();

    // Update forward headlamp PointLight WELL AHEAD of ship (+0.32m) so Tony, Carl & hood have ZERO bloom washout!
    if (this.probePointLight) {
      this.probePointLight.position.copy(renderCraftPos)
        .addScaledVector(fwdDir, 0.32)
        .addScaledVector(orthoUp, 0.06);
      this.probePointLight.intensity = this.isBoosting ? 0.68 : 0.38;
      this.probePointLight.color.setHex(this.isBoosting ? 0xbae6fd : 0xe0f2fe);
    }

    // =========================================================================
    // PIXAR SECONDARY ANIMATION: TONY, CARL, THRUSTER PODS & WARP STREAKS!
    // =========================================================================
    const speedNorm = THREE.MathUtils.clamp(this.currentSpeedMps / 8.5, 0, 1.35);
    const boostExcite = (this.isBoosting || this._rollTimer > 0) ? 1.0 : 0.0;
    const isFlatAlert = (this.world?.arCycle3D?.variant === 'flat');

    // 1. Twin Vectored Nacelles pitch & differential roll-vectoring + Shock-Diamond Plumes!
    const podPitch = THREE.MathUtils.clamp(-this._pitchRateSmooth * 0.38 + (this.isBoosting ? 0.10 : 0.0), -0.42, 0.42);
    const podDiff = THREE.MathUtils.clamp(this._turnRateSmooth * 0.28 + (this._rollTimer > 0 ? 0.45 * this._rollDir : 0), -0.48, 0.48);
    if (this.podPivotL) this.podPivotL.rotation.x = podPitch - podDiff;
    if (this.podPivotR) this.podPivotR.rotation.x = podPitch + podDiff;

    const plumeBaseLen = this.isBoosting ? 2.65 : (0.85 + speedNorm * 0.75);
    const plumeFlicker = 1.0 + 0.18 * Math.sin(elapsed * 46.0);
    const plumeRad = this.isBoosting ? 1.38 : 1.0;
    for (const outer of [this.plumeOuterL, this.plumeOuterR]) {
      if (!outer) continue;
      outer.scale.set(plumeRad, plumeRad, plumeBaseLen * plumeFlicker);
      outer.material.color.setHex(this.isBoosting ? 0x60a5fa : 0x38d6f5);
      outer.material.opacity = this.isBoosting ? 0.96 : 0.82;
    }
    for (const core of [this.plumeCoreL, this.plumeCoreR]) {
      if (!core) continue;
      core.scale.set(plumeRad * 1.1, plumeRad * 1.1, plumeBaseLen * (1.05 + 0.22 * Math.cos(elapsed * 58.0)));
      core.material.color.setHex(this.isBoosting ? 0xffffff : 0xfef08a);
    }
    for (let k = 0; k < this.shockRingsL.length; k++) {
      const sPulse = (this.isBoosting ? 1.35 : 0.82) + 0.18 * Math.sin(elapsed * 38.0 + k * 1.8);
      const zDist = -0.012 - k * (this.isBoosting ? 0.024 : 0.012);
      this.shockRingsL[k].scale.setScalar(sPulse);
      this.shockRingsL[k].position.z = zDist;
      this.shockRingsR[k].scale.setScalar(sPulse);
      this.shockRingsR[k].position.z = zDist;
    }

    // 2. Foreman Tony: Confident ace head-lead into turns + Slipstream-Whipping Walrus Handlebar Mustache!
    if (this.tonyHeadPivot) {
      const tonyTargetYaw = THREE.MathUtils.clamp(-this._turnRateSmooth * 0.32 + Math.sin(elapsed * 1.7) * 0.05, -0.45, 0.45);
      const tonyTargetPitch = THREE.MathUtils.clamp(-this._pitchRateSmooth * 0.22 - boostExcite * 0.10, -0.28, 0.25);
      this.tonyHeadPivot.rotation.y = THREE.MathUtils.lerp(this.tonyHeadPivot.rotation.y, tonyTargetYaw, 0.18);
      this.tonyHeadPivot.rotation.x = THREE.MathUtils.lerp(this.tonyHeadPivot.rotation.x, tonyTargetPitch, 0.18);
    }
    if (this.tonyMustacheL && this.tonyMustacheR) {
      const windSweep = 0.08 + speedNorm * 0.34 + boostExcite * 0.28;
      const flutterL = Math.sin(elapsed * (this.isBoosting ? 54.0 : 26.0)) * (0.04 + speedNorm * 0.10 + boostExcite * 0.12);
      const flutterR = Math.cos(elapsed * (this.isBoosting ? 51.0 : 24.0) + 0.7) * (0.04 + speedNorm * 0.10 + boostExcite * 0.12);
      this.tonyMustacheL.rotation.y = windSweep + flutterL;
      this.tonyMustacheR.rotation.y = -(windSweep + flutterR);
      this.tonyMustacheL.rotation.z = flutterL * 0.65;
      this.tonyMustacheR.rotation.z = -flutterR * 0.65;
    }

    // 3. Carl Williams: Spinning Orange Incident Beacon, Nervous Look-Around, G-Force Head Snapback & HANDS UP!!
    if (this.carlBeaconPivot) {
      const beaconSpinSpd = (boostExcite > 0 || isFlatAlert) ? 24.0 : 8.5;
      this.carlBeaconPivot.rotation.y += safeDt * beaconSpinSpd;
    }
    const carlPanic = (boostExcite > 0 || isFlatAlert || speedNorm > 0.82);
    if (this.carlHeadPivot) {
      const nervousYaw = carlPanic
        ? Math.sin(elapsed * 16.0) * 0.22
        : Math.sin(elapsed * 2.6) * 0.26 + this._turnRateSmooth * 0.24;
      const gSnapPitch = carlPanic ? (-0.28 + Math.sin(elapsed * 20.0) * 0.06) : (Math.sin(elapsed * 3.1) * 0.05);
      this.carlHeadPivot.rotation.y = THREE.MathUtils.lerp(this.carlHeadPivot.rotation.y, nervousYaw, 0.20);
      this.carlHeadPivot.rotation.x = THREE.MathUtils.lerp(this.carlHeadPivot.rotation.x, gSnapPitch, 0.20);
    }
    if (this.carlArmPivotL && this.carlArmPivotR) {
      // At rotation.x = 0, Carl's blue gloves grip the yellow safety bar; at -2.02 rad, BOTH arms wave high above his cap!
      const armTargetX = carlPanic ? (-2.02 + Math.sin(elapsed * 24.0) * 0.22) : 0.04;
      const armTargetX_R = carlPanic ? (-2.02 + Math.cos(elapsed * 24.0) * 0.22) : 0.04;
      const armSplayZ = carlPanic ? 0.30 : 0.0;
      this.carlArmPivotL.rotation.x = THREE.MathUtils.lerp(this.carlArmPivotL.rotation.x, armTargetX, 0.22);
      this.carlArmPivotR.rotation.x = THREE.MathUtils.lerp(this.carlArmPivotR.rotation.x, armTargetX_R, 0.22);
      this.carlArmPivotL.rotation.z = THREE.MathUtils.lerp(this.carlArmPivotL.rotation.z, -armSplayZ, 0.22);
      this.carlArmPivotR.rotation.z = THREE.MathUtils.lerp(this.carlArmPivotR.rotation.z, armSplayZ, 0.22);
    }

    if (this.scannerFan) {
      this.scannerFan.material.opacity = this.isBoosting ? 0.04 : (0.11 + 0.06 * Math.sin(elapsed * 6.0));
    }

    // 4. Supersonic Warp Speed-Streaks (64 additive streaks rushing past ST-208 at high speed / Afterburner!)
    if (this.warpStreaks) {
      const streakVis = this.isBoosting ? 0.58 : THREE.MathUtils.clamp((this.currentSpeedMps - 2.2) * 0.08, 0.0, 0.28);
      if (streakVis > 0.01) {
        this.warpStreaks.visible = true;
        this.warpStreaks.material.opacity = streakVis;
        this.warpStreaks.material.color.setHex(this.isBoosting ? 0xbae6fd : 0x38d6f5);
        const posArr = this._warpPositions;
        const seeds = this._warpSeeds;
        const streakLen = (0.06 + speedNorm * 0.14) * (this.isBoosting ? 1.85 : 1.0);
        const flow = elapsed * (this.isBoosting ? 6.5 : 3.0);
        for (let i = 0; i < 64; i++) {
          const sx = seeds[i * 4 + 0];
          const sy = seeds[i * 4 + 1];
          const phase = (seeds[i * 4 + 2] - flow) % 1.0;
          const u = phase < 0 ? phase + 1.0 : phase;
          const zFront = -0.25 + u * 0.92;
          const zBack = zFront - streakLen * seeds[i * 4 + 3];
          const b = i * 6;
          posArr[b + 0] = sx;
          posArr[b + 1] = sy;
          posArr[b + 2] = zFront;
          posArr[b + 3] = sx;
          posArr[b + 4] = sy;
          posArr[b + 5] = zBack;
        }
        this.warpStreaks.geometry.attributes.position.needsUpdate = true;
      } else {
        this.warpStreaks.visible = false;
      }
    }

    // =========================================================================
    // 3 CINEMATIC SPACESHIP CAMERA MODES + DYNAMIC AFTERBURNER FOV WARP
    // =========================================================================
    const targetFov = this._baseFovForView() + (this.isBoosting ? 12.0 : Math.min(4.5, speedNorm * 3.5));
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1.0 - Math.exp(-9.0 * safeDt));
      this.camera.updateProjectionMatrix();
    }

    if (this.viewMode === 'selfie') {
      // 🤳 TONY & CARL HOOD SELFIE-CAM: Tight collision-safe hood mount (+0.105m fwd, +0.062m up, +0.032m port)
      // Mathematically clears Tony's hardhat so BOTH Tony (mustache/eyes/gloves) AND Carl (visor/beacon/hands-up) shine!
      this.camera.up.set(0, 1, 0);
      const selfiePos = this._vDesiredCam.copy(renderCraftPos)
        .addScaledVector(fwdDir, 0.105)
        .addScaledVector(orthoUp, 0.062)
        .addScaledVector(rightDir, 0.032);
      this.camera.position.copy(selfiePos);
      const selfieLook = this._vCamTarget.copy(renderCraftPos)
        .addScaledVector(fwdDir, -0.008)
        .addScaledVector(orthoUp, 0.026);
      this.camera.lookAt(selfieLook);
    } else if (this.viewMode === 'cockpit') {
      // 🎯 FIRST-PERSON COCKPIT HUD CAM: Crisp view over Tony's yellow builder gloves, golden sticks, holo-dash & nose prongs!
      const rollTilt = this.bankAngle * 0.35 + rollSpinOffset * 0.25;
      this.camera.up.copy(orthoUp).applyAxisAngle(fwdDir, rollTilt);
      const cockPos = this._vDesiredCam.copy(renderCraftPos)
        .addScaledVector(orthoUp, 0.032)
        .addScaledVector(fwdDir, -0.006);
      this.camera.position.copy(cockPos);
      const cockLook = this._vCamTarget.copy(renderCraftPos)
        .addScaledVector(fwdDir, 0.52)
        .addScaledVector(orthoUp, -0.008);
      this.camera.lookAt(cockLook);
    } else {
      // 🚀 STARFIGHTER CHASE CAM: Spring-damped follow framing swept delta wings, Tony & Carl, and twin plasma plumes!
      this.camera.up.set(0, 1, 0);
      const chasePullback = this.isBoosting ? -0.235 : -0.198;
      const desiredChase = this._vDesiredCam.copy(renderCraftPos)
        .addScaledVector(fwdDir, chasePullback)
        .addScaledVector(orthoUp, 0.062)
        .addScaledVector(rightDir, this.bankAngle * 0.035);
      if (!this._chaseCamInitialized) {
        this._chaseCamPos.copy(desiredChase);
        this._chaseCamInitialized = true;
      } else {
        const camSpring = 1.0 - Math.exp(-16.0 * safeDt);
        this._chaseCamPos.lerp(desiredChase, camSpring);
      }
      this.camera.position.copy(this._chaseCamPos);
      const chaseLook = this._vCamTarget.copy(renderCraftPos)
        .addScaledVector(fwdDir, 0.28)
        .addScaledVector(orthoUp, 0.004);
      this.camera.lookAt(chaseLook);
    }

    return true;
  }
}
