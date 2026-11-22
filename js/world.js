// Speed-Tac Clean-Sheet 44m x 52m Two-Spine Obsidian Engineering & Automated Manufacturing Hall
// R1-compliant: 100% enclosed studio interior, zero human figures, zero rubbish/gag props, zero exterior.
// U.S. Pat. 11,204,208 B1 • "Fit depends on your magazine."

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { ARLiveCycle3D } from './ar_live_cycle_3d.js';
import { EastManufacturingSpine } from './east_manufacturing_spine.js';

export const HALL_BOUNDS = {
  minX: -16.0,
  maxX: 28.0,
  minZ: -18.0,
  maxZ: 34.0,
  height: 8.8,
  camMinX: -11.5,
  camMaxX: 18.5,
  camMinZ: -12.5,
  camMaxZ: 17.5,
  camMinY: 0.4,
  camMaxY: 7.8,
};

const BCG_CAD_MESH_NAMES = new Set([
  'SM_BoltRing_001',
  'SM_BoltRing_002',
  'SM_BoltRing_003',
  'SM_Extractor_Buffer',
  'SM_ExtractorSpring',
  'SM_M4_Bolt',
  'SM_M4_Bolt_Cam_Pin',
  'SM_M4_Bolt_Carrier',
  'SM_M4_Bolt_Carrier_Key',
  'SM_M4_Bolt_Carrier_Retaining_Pin',
  'SM_M4_Bolt_Ejector',
  'SM_M4_Bolt_Ejector_Spring',
  'SM_M4_Bolt_Extractor',
  'SM_M4_BoltCarrier_Bolt_001',
  'SM_M4_BoltCarrier_Bolt_002',
  'SM_M4_Ejector_Spring_Pin',
  'SM_M4_Extractor_Pin',
  'SM_M4_Firing_Pin',
]);

const FORBIDDEN_NODE_PATTERN = /(machinist|cast_|brutus|slap|portapotty|porta_potty|skydome|azoutdoor|boombox|paulden|break_|dressing_|tiny\s*bay|office_mug|trafficcone|high\s*window|osha|stick_fig|yavapai|sanctuary)/i;

function isBcgCadMeshName(name) {
  if (!name) return false;
  if (BCG_CAD_MESH_NAMES.has(name)) return true;
  return /^(SM_M4_|SM_Bolt|SM_Extractor)/.test(name);
}

function makeHonedObsidianFloorTextures() {
  const sz = 1024;
  const cMap = document.createElement('canvas');
  cMap.width = sz;
  cMap.height = sz;
  const g = cMap.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = sz;
  cBump.height = sz;
  const gB = cBump.getContext('2d');

  const cRough = document.createElement('canvas');
  cRough.width = sz;
  cRough.height = sz;
  const gR = cRough.getContext('2d');

  // Honed dark slate-obsidian basalt gradient base (balanced for 70-115 studio luma)
  const grad = g.createLinearGradient(0, 0, sz, sz);
  grad.addColorStop(0.0, '#343e4f');
  grad.addColorStop(0.5, '#2b3443');
  grad.addColorStop(1.0, '#313b4c');
  g.fillStyle = grad;
  g.fillRect(0, 0, sz, sz);

  gB.fillStyle = '#808080';
  gB.fillRect(0, 0, sz, sz);

  // Target floor roughness ~0.24 (byte ~61) with subtle stone honing variation
  gR.fillStyle = '#3d3d3d';
  gR.fillRect(0, 0, sz, sz);

  // Subtle mineral veining & micro-polish zones
  for (let i = 0; i < 48; i++) {
    const u1 = ((Math.sin(i * 19.3 + 0.7) * 28411.7) % 1 + 1) % 1;
    const u2 = ((Math.sin(i * 53.1 + 4.9) * 19283.1) % 1 + 1) % 1;
    const x = u1 * sz;
    const y = u2 * sz;
    const rad = 52 + (i % 6) * 28;
    const rg = g.createRadialGradient(x, y, 4, x, y, rad);
    rg.addColorStop(0.0, i % 2 === 0 ? 'rgba(34, 41, 54, 0.24)' : 'rgba(12, 15, 20, 0.26)');
    rg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();

    const rrg = gR.createRadialGradient(x, y, 4, x, y, rad);
    rrg.addColorStop(0.0, i % 2 === 0 ? 'rgba(50, 50, 50, 0.45)' : 'rgba(72, 72, 72, 0.40)');
    rrg.addColorStop(1.0, 'rgba(61, 61, 61, 0)');
    gR.fillStyle = rrg;
    gR.beginPath();
    gR.arc(x, y, rad, 0, Math.PI * 2);
    gR.fill();
  }

  // Fine mineral grain
  for (let i = 0; i < 4800; i++) {
    const u1 = ((Math.sin(i * 12.9898 + 1.2) * 43758.5453) % 1 + 1) % 1;
    const u2 = ((Math.sin(i * 78.233 + 3.4) * 19341.2317) % 1 + 1) % 1;
    const x = u1 * sz;
    const y = u2 * sz;
    const s = 1.2 + (i % 2);
    g.fillStyle = i % 2 === 0 ? 'rgba(42, 49, 62, 0.16)' : 'rgba(10, 12, 16, 0.22)';
    g.fillRect(x, y, s, s);
    const bVal = 122 + (i % 14);
    gB.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    gB.fillRect(x, y, s, s);
  }

  // Precision 2x2 architectural slab joint lines (tiled every 5.2m -> 2.6m sub-grid)
  const step = sz / 2;
  for (let k = 0; k < 2; k++) {
    const p = k * step;
    g.fillStyle = 'rgba(8, 10, 14, 0.78)';
    g.fillRect(p, 0, 3, sz);
    g.fillRect(0, p, sz, 3);
    g.fillStyle = 'rgba(84, 96, 118, 0.22)';
    g.fillRect(p + 3, 0, 1.5, sz);
    g.fillRect(0, p + 3, sz, 1.5);

    gB.fillStyle = '#484848';
    gB.fillRect(p, 0, 3, sz);
    gB.fillRect(0, p, sz, 3);

    gR.fillStyle = '#8a8a8a';
    gR.fillRect(p, 0, 3, sz);
    gR.fillRect(0, p, sz, 3);
  }

  const mapTex = new THREE.CanvasTexture(cMap);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  const bumpTex = new THREE.CanvasTexture(cBump);
  const roughTex = new THREE.CanvasTexture(cRough);
  for (const tx of [mapTex, bumpTex, roughTex]) {
    tx.wrapS = THREE.RepeatWrapping;
    tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set(8.46, 10.0); // 44m / 5.2m = 8.46, 52m / 5.2m = 10.0
    tx.anisotropy = 8;
  }
  return { mapTex, bumpTex, roughTex };
}

function makeAcousticSteelWallTextures() {
  const sz = 512;
  const cMap = document.createElement('canvas');
  cMap.width = sz;
  cMap.height = sz;
  const g = cMap.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = sz;
  cBump.height = sz;
  const gB = cBump.getContext('2d');

  g.fillStyle = '#2d3748';
  g.fillRect(0, 0, sz, sz);
  gB.fillStyle = '#808080';
  gB.fillRect(0, 0, sz, sz);

  // Precision vertical ribbed anodized steel acoustic panels
  const ribCount = 16;
  const ribW = sz / ribCount;
  for (let i = 0; i < ribCount; i++) {
    const x = i * ribW;
    const rg = g.createLinearGradient(x, 0, x + ribW, 0);
    rg.addColorStop(0.0, '#1f2634');
    rg.addColorStop(0.22, '#3a475d');
    rg.addColorStop(0.72, '#2f3a4d');
    rg.addColorStop(1.0, '#1b222e');
    g.fillStyle = rg;
    g.fillRect(x, 0, ribW, sz);

    const bg = gB.createLinearGradient(x, 0, x + ribW, 0);
    bg.addColorStop(0.0, '#4a4a4a');
    bg.addColorStop(0.25, '#c8c8c8');
    bg.addColorStop(0.75, '#929292');
    bg.addColorStop(1.0, '#444444');
    gB.fillStyle = bg;
    gB.fillRect(x, 0, ribW, sz);

    // Subtle acoustic micro-fluting inside channel
    g.fillStyle = 'rgba(8, 10, 14, 0.35)';
    for (let y = 8; y < sz; y += 16) {
      g.fillRect(x + ribW * 0.42, y, ribW * 0.16, 6);
    }
  }

  // Horizontal architectural reveal seams
  for (const py of [sz * 0.28, sz * 0.62, sz * 0.90]) {
    g.fillStyle = 'rgba(8, 10, 15, 0.65)';
    g.fillRect(0, py, sz, 3);
    g.fillStyle = 'rgba(110, 125, 148, 0.16)';
    g.fillRect(0, py + 3, sz, 1.5);
  }

  const mapTex = new THREE.CanvasTexture(cMap);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  const bumpTex = new THREE.CanvasTexture(cBump);
  for (const tx of [mapTex, bumpTex]) {
    tx.wrapS = THREE.RepeatWrapping;
    tx.wrapT = THREE.RepeatWrapping;
    tx.anisotropy = 4;
  }
  return { mapTex, bumpTex };
}

function makeMachinedSteelTextures() {
  const sz = 512;
  const cBump = document.createElement('canvas');
  cBump.width = sz;
  cBump.height = sz;
  const gB = cBump.getContext('2d');
  gB.fillStyle = '#808080';
  gB.fillRect(0, 0, sz, sz);

  const cRough = document.createElement('canvas');
  cRough.width = sz;
  cRough.height = sz;
  const gR = cRough.getContext('2d');
  gR.fillStyle = '#686868';
  gR.fillRect(0, 0, sz, sz);

  for (let y = 0; y < sz; y++) {
    const h = ((Math.sin(y * 12.9898 + 0.5) * 43758.5453) % 1 + 1) % 1;
    const vB = Math.round(108 + h * 40);
    gB.fillStyle = `rgb(${vB},${vB},${vB})`;
    gB.fillRect(0, y, sz, 1);
    const vR = Math.round(72 + h * 46);
    gR.fillStyle = `rgb(${vR},${vR},${vR})`;
    gR.fillRect(0, y, sz, 1);
  }

  const bumpTex = new THREE.CanvasTexture(cBump);
  const roughTex = new THREE.CanvasTexture(cRough);
  for (const tx of [bumpTex, roughTex]) {
    tx.wrapS = THREE.RepeatWrapping;
    tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set(3, 3);
  }
  return { bumpTex, roughTex };
}

function makePedestalPlaqueTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0e131b';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

  ctx.textAlign = 'center';
  ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#d9a441';
  ctx.fillText('WEST PROVING SPINE  •  U.S. PAT. 11,204,208 B1', c.width * 0.5, 68);

  ctx.font = '800 46px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
  ctx.fillStyle = '#f1f5f9';
  ctx.fillText('SPEED-TAC DUAL-RELIEF BCG LAB', c.width * 0.5, 140);

  ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('BORE DATUM Y = 2.40M  •  FIT DEPENDS ON YOUR MAGAZINE.', c.width * 0.5, 202);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Bay02World {
  constructor(scene, renderer, audioEngine = null, options = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.audio = audioEngine;
    this.onMagStateChange = options.onMagStateChange || null;

    this.hallGroup = new THREE.Group();
    this.hallGroup.name = 'ObsidianHall_44x52';
    this.scene.add(this.hallGroup);

    this.bcgCadTemplate = new THREE.Group();
    this.bcgCadTemplate.name = 'BCG_CAD_Template';
    this.bcgMeshCount = 0;

    this.arCycle3D = null;
    this.eastSpine = null;
    this.sharedMats = null;
    this.colliders = [];

    // Studio Lighting & Presets
    this.hemiLight = null;
    this.keyLight = null;
    this.westShadowKey = null;
    this.eastFillLight = null;
    this.westFillLight = null;
    this.westCutawayBounce = null;
    this.westSpot = null;
    this.aisleNorth = null;
    this.aisleSouth = null;
    this.eastLights = [];
    this.coveMats = [];
    this.envRenderTarget = null;
    this.lightingPresetIdx = 0;
    this.lightingPresets = ['Obsidian Studio', 'Inspection High-Key', 'Amber Forge Contrast'];

    this._lastMagState = null;
  }

  async init(onProgress = null) {
    this._setupStudioAtmosphere();
    this._buildProceduralEnvironmentMap();
    this._createSharedMaterials();
    this._buildObsidianHallShell();
    this._buildWestProvingPedestal();
    this._setupColliders();

    await this._loadFilteredBcgCad(onProgress);

    // Mount West Proving Spine (ARLiveCycle3D) at X=0.0, Z=6.2, boreY=2.40
    this.arCycle3D = new ARLiveCycle3D(this.scene, {
      bcgCadTemplate: this.bcgCadTemplate.clone(true),
      boreY: 2.40,
      centerZ: 6.2,
      audio: this.audio,
      onMagStateChange: (info) => {
        this._lastMagState = info;
        if (this.onMagStateChange) this.onMagStateChange(info);
      },
    });

    // Mount East Manufacturing Spine (Cells E1-E4 at X=+7.5, Z=+7.8,+2.6,-2.6,-7.8)
    this.eastSpine = new EastManufacturingSpine(this.scene, {
      mats: this.sharedMats,
      bcgCadTemplate: this.bcgCadTemplate.clone(true),
    });

    if (onProgress) onProgress(1.0);
    return {
      bcgMeshCount: this.bcgMeshCount,
      hallBounds: HALL_BOUNDS,
    };
  }

  _setupStudioAtmosphere() {
    this.scene.background = new THREE.Color(0x181e28);
    this.scene.fog = new THREE.FogExp2(0x181e28, 0.0036);
    if (this.renderer) {
      this.renderer.toneMappingExposure = 1.30;
    }

    // Balanced neutral-studio hemisphere so shadows never crush to black on East Spine
    this.hemiLight = new THREE.HemisphereLight(0xf4f8ff, 0x8ea0ba, 2.85);
    this.scene.add(this.hemiLight);

    // Broad Hall Key Light covering both West Spine (X=0) and East Spine (X=+7.5)
    this.keyLight = new THREE.DirectionalLight(0xfff5e6, 1.55);
    this.keyLight.position.set(-7.5, 11.5, 13.5);
    this.keyLight.target.position.set(3.5, 1.5, 2.0);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1.5;
    this.keyLight.shadow.camera.far = 44.0;
    this.keyLight.shadow.camera.left = -11.0;
    this.keyLight.shadow.camera.right = 13.0;
    this.keyLight.shadow.camera.top = 13.0;
    this.keyLight.shadow.camera.bottom = -13.0;
    this.keyLight.shadow.bias = -0.0004;
    this.scene.add(this.keyLight, this.keyLight.target);

    // Tight West Proving Spine Shadow Key (POL-2: 9.0m / 2048 = 4.39 mm/texel!)
    this.westShadowKey = new THREE.DirectionalLight(0xfff5e6, 0.95);
    this.westShadowKey.position.set(-4.2, 6.2, 8.8);
    this.westShadowKey.target.position.set(0.0, 2.2, 6.2);
    this.westShadowKey.castShadow = true;
    this.westShadowKey.shadow.mapSize.set(2048, 2048);
    this.westShadowKey.shadow.camera.near = 1.0;
    this.westShadowKey.shadow.camera.far = 16.0;
    this.westShadowKey.shadow.camera.left = -4.5;
    this.westShadowKey.shadow.camera.right = 4.5;
    this.westShadowKey.shadow.camera.top = 4.5;
    this.westShadowKey.shadow.camera.bottom = -4.5;
    this.westShadowKey.shadow.bias = -0.00025;
    this.westShadowKey.shadow.normalBias = 0.012;
    this.scene.add(this.westShadowKey, this.westShadowKey.target);

    // Dedicated East Spine Rim/Fill Directional Light so Cells E1-E4 (X=+7.5) have crisp metallic readability
    this.eastFillLight = new THREE.DirectionalLight(0xe6f1ff, 1.38);
    this.eastFillLight.position.set(17.5, 9.5, -8.5);
    this.eastFillLight.target.position.set(7.5, 1.4, 0.0);
    this.eastFillLight.castShadow = false;
    this.scene.add(this.eastFillLight, this.eastFillLight.target);

    // West Proving Spine cutaway spotlight & -X fill light (lifts macro & FCG pocket lumas without specular blowout)
    this.westSpot = new THREE.SpotLight(0xfff4e2, 3.15, 20.0, Math.PI * 0.38, 0.85, 1.0);
    this.westSpot.position.set(-2.8, 5.2, 6.4);
    this.westSpot.target.position.set(0.0, 2.0, 6.3);
    this.westSpot.castShadow = false;
    this.scene.add(this.westSpot, this.westSpot.target);

    this.westFillLight = new THREE.DirectionalLight(0xeaf2ff, 1.60);
    this.westFillLight.position.set(-10.5, 4.5, 7.5);
    this.westFillLight.target.position.set(0.0, 1.9, 6.2);
    this.westFillLight.castShadow = false;
    this.scene.add(this.westFillLight, this.westFillLight.target);

    // Soft upward bounce into West FCG pocket & Act 4 CNC underside + high pedestal fill (no floor specular glare)
    this.westCutawayBounce = new THREE.PointLight(0xdce8fa, 2.65, 9.5, 1.15);
    this.westCutawayBounce.position.set(-1.6, 1.35, 6.3);
    this.scene.add(this.westCutawayBounce);

    const westPedestalFill = new THREE.PointLight(0xe6f0ff, 0.95, 12.0, 1.0);
    westPedestalFill.position.set(2.4, 4.4, 7.0);
    this.scene.add(westPedestalFill);

    // Overhead East Spine cell fill lights (preventing any dark East Spine drop-off)
    for (const zPos of [7.8, 2.6, -2.6, -7.8]) {
      const pLight = new THREE.PointLight(0xf4f8ff, 1.55, 20.0, 1.05);
      pLight.position.set(6.2, 5.2, zPos);
      this.scene.add(pLight);
      this.eastLights.push(pLight);
    }

    // Center aisle architectural bounce lights (North cool + South warm-amber)
    this.aisleNorth = new THREE.PointLight(0xe8f0ff, 3.05, 36.0, 1.0);
    this.aisleNorth.position.set(3.8, 3.2, -5.0);
    this.scene.add(this.aisleNorth);

    this.aisleSouth = new THREE.PointLight(0xf7dcb0, 2.85, 36.0, 1.0);
    this.aisleSouth.position.set(3.8, 3.4, 8.5);
    this.scene.add(this.aisleSouth);
  }

  _buildProceduralEnvironmentMap() {
    if (!this.renderer || this.envRenderTarget) return;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x2b3446);

    const disposables = [];
    const addPanel = (w, h, color, x, y, z, rx = 0, ry = 0) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      envScene.add(m);
      disposables.push({ geo, mat });
    };

    // Overhead linear softbox strips aligned over West Spine (0), Center Aisle (+3.8), East Spine (+7.5) & flanking bays
    for (const [sx, col] of [[-5.0, 0xdbe6f5], [0.0, 0xfff5e4], [3.8, 0xf4f8ff], [7.5, 0xf6faff], [12.5, 0xdbe6f5]]) {
      addPanel(1.85, 30, col, sx, 12.2, 0, Math.PI * 0.5, 0);
    }
    // Perimeter architectural wall bounce panels (balanced cool titanium + brushed amber accents, no sky/sun)
    addPanel(30, 8.0, 0x8899b4, 0, 3.6, -18, 0, 0);
    addPanel(30, 8.0, 0x7c8ea8, 0, 3.6, 18, 0, Math.PI);
    addPanel(30, 7.5, 0xd6a25a, -16, 3.2, 0, 0, Math.PI * 0.5);
    addPanel(30, 7.5, 0x8ea9cc, 18, 3.4, 0, 0, -Math.PI * 0.5);
    addPanel(38, 38, 0x424e63, 0, -10, 0, -Math.PI * 0.5, 0);

    this.envRenderTarget = pmrem.fromScene(envScene, 0.035);
    this.scene.environment = this.envRenderTarget.texture;
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = 1.60;
    }

    for (const d of disposables) {
      d.geo.dispose();
      d.mat.dispose();
    }
    pmrem.dispose();
  }

  _createSharedMaterials() {
    const floorTex = makeHonedObsidianFloorTextures();
    const wallTex = makeAcousticSteelWallTextures();
    const steelTex = makeMachinedSteelTextures();

    this.sharedMats = {
      obsidianFloor: new THREE.MeshStandardMaterial({
        map: floorTex.mapTex,
        bumpMap: floorTex.bumpTex,
        bumpScale: 0.018,
        roughnessMap: floorTex.roughTex,
        color: 0xffffff,
        roughness: 0.28,
        metalness: 0.14,
        envMapIntensity: 1.30,
      }),
      obsidianPlinth: new THREE.MeshStandardMaterial({
        color: 0x354052,
        roughness: 0.28,
        metalness: 0.26,
        envMapIntensity: 1.30,
      }),
      anodizedFrame: new THREE.MeshStandardMaterial({
        color: 0x2c3442,
        roughness: 0.42,
        metalness: 0.70,
        envMapIntensity: 1.25,
      }),
      ceilingDeck: new THREE.MeshStandardMaterial({
        color: 0x3e495c,
        roughness: 0.56,
        metalness: 0.22,
        envMapIntensity: 1.45,
      }),
      acousticWall: new THREE.MeshStandardMaterial({
        map: wallTex.mapTex,
        bumpMap: wallTex.bumpTex,
        bumpScale: 0.036,
        color: 0xe6eef9,
        roughness: 0.48,
        metalness: 0.28,
        envMapIntensity: 1.12,
      }),
      titaniumRail: new THREE.MeshStandardMaterial({
        color: 0x8b98ab,
        bumpMap: steelTex.bumpTex,
        bumpScale: 0.012,
        roughnessMap: steelTex.roughTex,
        roughness: 0.28,
        metalness: 0.88,
        envMapIntensity: 1.4,
      }),
      brushedAmber: new THREE.MeshStandardMaterial({
        color: 0xd9a441,
        emissive: 0x7c5312,
        emissiveIntensity: 0.32,
        roughness: 0.28,
        metalness: 0.82,
        envMapIntensity: 1.35,
      }),
      machinedSteel: new THREE.MeshStandardMaterial({
        color: 0xc8d0da,
        bumpMap: steelTex.bumpTex,
        bumpScale: 0.02,
        roughnessMap: steelTex.roughTex,
        roughness: 0.32,
        metalness: 0.90,
        envMapIntensity: 1.5,
      }),
      darkSteel: new THREE.MeshStandardMaterial({
        color: 0x2a303b,
        bumpMap: steelTex.bumpTex,
        bumpScale: 0.018,
        roughness: 0.38,
        metalness: 0.86,
        envMapIntensity: 1.3,
      }),
      coveLinearWhite: new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xeaf2ff,
        emissiveIntensity: 1.75,
        roughness: 0.18,
      }),
      coveLinearAmber: new THREE.MeshStandardMaterial({
        color: 0xf4c45a,
        emissive: 0xd99b32,
        emissiveIntensity: 1.30,
        roughness: 0.22,
      }),
    };
    this.coveMats.push(this.sharedMats.coveLinearWhite, this.sharedMats.coveLinearAmber);
  }

  _buildObsidianHallShell() {
    const W = 44.0; // X: -16 .. +28 (center X=+6)
    const D = 52.0; // Z: -18 .. +34 (center Z=+8)
    const H = HALL_BOUNDS.height; // 8.8m
    const cx = 6.0;
    const cz = 8.0;

    // 1. Honed Obsidian Floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), this.sharedMats.obsidianFloor);
    floor.name = 'ObsidianHall_Floor';
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;
    this.hallGroup.add(floor);

    // 2. Enclosed Acoustic/Ribbed Steel Perimeter Walls (100% enclosed, zero windows)
    const addWall = (name, w, h, x, y, z, ry, repU, repV) => {
      const mat = this.sharedMats.acousticWall.clone();
      if (mat.map) {
        mat.map = mat.map.clone();
        mat.map.repeat.set(repU, repV);
        mat.map.needsUpdate = true;
      }
      if (mat.bumpMap) {
        mat.bumpMap = mat.bumpMap.clone();
        mat.bumpMap.repeat.set(repU, repV);
        mat.bumpMap.needsUpdate = true;
      }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.name = name;
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.receiveShadow = true;
      this.hallGroup.add(mesh);
    };

    addWall('ObsidianHall_Wall_North', W, H, cx, H * 0.5, HALL_BOUNDS.minZ, 0, 8, 1.8);
    addWall('ObsidianHall_Wall_South', W, H, cx, H * 0.5, HALL_BOUNDS.maxZ, Math.PI, 8, 1.8);
    addWall('ObsidianHall_Wall_West', D, H, HALL_BOUNDS.minX, H * 0.5, cz, Math.PI * 0.5, 10, 1.8);
    addWall('ObsidianHall_Wall_East', D, H, HALL_BOUNDS.maxX, H * 0.5, cz, -Math.PI * 0.5, 10, 1.8);

    // Ceiling Roof Deck (always enclosed interior studio ceiling)
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), this.sharedMats.ceilingDeck);
    ceiling.name = 'ObsidianHall_Ceiling';
    ceiling.rotation.x = Math.PI * 0.5;
    ceiling.position.set(cx, H, cz);
    this.hallGroup.add(ceiling);

    // 3. 7 Dark-Anodized Structural Portal Frames (5.2m pitch, Y=8.8m height)
    const frameZs = [-13.0, -7.8, -2.6, 2.6, 7.8, 13.0, 18.2];
    const colGeo = new THREE.BoxGeometry(0.46, H, 0.54);
    const beamGeo = new THREE.BoxGeometry(W - 0.6, 0.52, 0.48);
    const haunchGeo = new THREE.BoxGeometry(1.5, 0.36, 0.42);
    const wallCoveGeo = new THREE.BoxGeometry(0.08, 5.4, 0.14);

    frameZs.forEach((fz, idx) => {
      const pf = new THREE.Group();
      pf.name = `ObsidianHall_PortalFrame_${idx + 1}`;

      const colW = new THREE.Mesh(colGeo, this.sharedMats.anodizedFrame);
      colW.position.set(HALL_BOUNDS.minX + 0.30, H * 0.5, fz);
      colW.castShadow = true;
      colW.receiveShadow = true;
      pf.add(colW);

      const colE = new THREE.Mesh(colGeo, this.sharedMats.anodizedFrame);
      colE.position.set(HALL_BOUNDS.maxX - 0.30, H * 0.5, fz);
      colE.castShadow = true;
      colE.receiveShadow = true;
      pf.add(colE);

      const girder = new THREE.Mesh(beamGeo, this.sharedMats.anodizedFrame);
      girder.position.set(cx, H - 0.28, fz);
      pf.add(girder);

      // Angled knee haunches
      const hW = new THREE.Mesh(haunchGeo, this.sharedMats.anodizedFrame);
      hW.position.set(HALL_BOUNDS.minX + 1.0, H - 0.92, fz);
      hW.rotation.z = Math.PI * 0.25;
      pf.add(hW);

      const hE = new THREE.Mesh(haunchGeo, this.sharedMats.anodizedFrame);
      hE.position.set(HALL_BOUNDS.maxX - 1.0, H - 0.92, fz);
      hE.rotation.z = -Math.PI * 0.25;
      pf.add(hE);

      // Recessed vertical studio wall light coves between portal frames
      if (idx < frameZs.length - 1) {
        const midZ = fz + 2.6;
        const coveW = new THREE.Mesh(wallCoveGeo, this.sharedMats.coveLinearAmber);
        coveW.position.set(HALL_BOUNDS.minX + 0.08, 3.8, midZ);
        pf.add(coveW);

        const coveE = new THREE.Mesh(wallCoveGeo, this.sharedMats.coveLinearWhite);
        coveE.position.set(HALL_BOUNDS.maxX - 0.08, 3.8, midZ);
        pf.add(coveE);
      }

      this.hallGroup.add(pf);
    });

    // 4. Overhead Linear Studio Softbox Light Coves (above West Spine, Center Aisle, East Spine & flanking bays)
    const coveXs = [-4.8, 0.0, 3.8, 7.5, 12.2];
    const coveHousingGeo = new THREE.BoxGeometry(0.58, 0.14, 29.0);
    const coveStripGeo = new THREE.PlaneGeometry(0.48, 28.6);
    for (const lx of coveXs) {
      const grp = new THREE.Group();
      grp.name = `ObsidianHall_OverheadCove_X${lx.toFixed(1)}`;
      grp.position.set(lx, H - 0.60, 2.5);
      const housing = new THREE.Mesh(coveHousingGeo, this.sharedMats.anodizedFrame);
      grp.add(housing);
      const strip = new THREE.Mesh(coveStripGeo, this.sharedMats.coveLinearWhite);
      strip.rotation.x = Math.PI * 0.5;
      strip.position.y = -0.075;
      grp.add(strip);
      this.hallGroup.add(grp);
    }

    // 5. Inlaid Titanium & Brushed-Amber Datum Rails on Floor (7.5m Center Aisle + Both Spines)
    const railGroup = new THREE.Group();
    railGroup.name = 'ObsidianHall_DatumRails';

    const addFloorRail = (x, z0, z1, width, mat, y = 0.005) => {
      const len = Math.abs(z1 - z0);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.01, len), mat);
      mesh.position.set(x, y, (z0 + z1) * 0.5);
      mesh.receiveShadow = true;
      railGroup.add(mesh);
    };

    // 7.5m clear center aisle boundaries (X=+1.8 and X=+5.8)
    addFloorRail(1.80, -14.0, 20.0, 0.09, this.sharedMats.titaniumRail);
    addFloorRail(1.92, -14.0, 20.0, 0.03, this.sharedMats.brushedAmber, 0.006);
    addFloorRail(5.80, -14.0, 20.0, 0.09, this.sharedMats.titaniumRail);
    addFloorRail(5.68, -14.0, 20.0, 0.03, this.sharedMats.brushedAmber, 0.006);

    // West Proving Spine axis rail (X=0.0) & East Manufacturing Spine datum borders (X=+7.5)
    addFloorRail(0.0, -12.0, 18.0, 0.07, this.sharedMats.titaniumRail);
    addFloorRail(7.5, -13.0, 15.0, 0.07, this.sharedMats.titaniumRail);

    // Transverse pitch ticks every 5.2m across center aisle
    const tickGeo = new THREE.BoxGeometry(3.75, 0.008, 0.035);
    for (const tz of [-13.0, -7.8, -2.6, 2.6, 7.8, 13.0]) {
      const tick = new THREE.Mesh(tickGeo, this.sharedMats.titaniumRail);
      tick.position.set(3.8, 0.004, tz);
      railGroup.add(tick);
    }

    this.hallGroup.add(railGroup);
  }

  _buildWestProvingPedestal() {
    // Dual-column honed obsidian West Spine proving pedestal (X=0.0m, Z=6.2m)
    // Columns sit forward (Z=4.25) and rear (Z=8.15) so center FCG & magwell (Z~5.4..7.0) stay 100% unobstructed!
    const ped = new THREE.Group();
    ped.name = 'WestProvingPedestal';
    ped.position.set(0.0, 0.0, 6.2);

    // Stepped obsidian plinth base (5.0m along Z, 2.4m wide in X)
    const basePlinth = new THREE.Mesh(
      new THREE.BoxGeometry(2.40, 0.14, 5.10),
      this.sharedMats.obsidianPlinth
    );
    basePlinth.position.set(0, 0.07, 0);
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    ped.add(basePlinth);

    const trimPlinth = new THREE.Mesh(
      new THREE.BoxGeometry(2.46, 0.03, 5.16),
      this.sharedMats.brushedAmber
    );
    trimPlinth.position.set(0, 0.145, 0);
    ped.add(trimPlinth);

    // Recessed under-saddle datum plate
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(1.90, 0.05, 4.70),
      this.sharedMats.anodizedFrame
    );
    deck.position.set(0, 0.18, 0);
    deck.receiveShadow = true;
    ped.add(deck);

    // Dual-Column Structural Stanchions (Front z=-1.95 -> Z_world=4.25, Rear z=+1.95 -> Z_world=8.15)
    const colGeo = new THREE.BoxGeometry(0.38, 2.02, 0.42);
    const flangeGeo = new THREE.BoxGeometry(0.46, 0.08, 0.50);
    const saddleGeo = new THREE.BoxGeometry(0.56, 0.14, 0.48);

    for (const zOff of [-1.95, 1.95]) {
      const col = new THREE.Mesh(colGeo, this.sharedMats.obsidianPlinth);
      col.position.set(0, 1.20, zOff);
      col.castShadow = true;
      col.receiveShadow = true;
      ped.add(col);

      const foot = new THREE.Mesh(flangeGeo, this.sharedMats.titaniumRail);
      foot.position.set(0, 0.24, zOff);
      ped.add(foot);

      const cap = new THREE.Mesh(saddleGeo, this.sharedMats.titaniumRail);
      cap.position.set(0, 2.24, zOff);
      cap.castShadow = true;
      ped.add(cap);

      const amberBand = new THREE.Mesh(
        new THREE.BoxGeometry(0.40, 0.03, 0.44),
        this.sharedMats.brushedAmber
      );
      amberBand.position.set(0, 2.16, zOff);
      ped.add(amberBand);
    }

    // Spec Plaque facing Center Aisle (+X) & South-East overview
    const plaqueTex = makePedestalPlaqueTexture();
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.65, 0.41),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        emissiveMap: plaqueTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.25,
        roughness: 0.35,
        metalness: 0.15,
      })
    );
    plaque.rotation.set(0, Math.PI * 0.5, 0);
    plaque.position.set(1.21, 0.22, 0);
    ped.add(plaque);

    this.hallGroup.add(ped);
  }

  _setupColliders() {
    this.colliders = [
      // West Proving Pedestal footprint
      { minX: -1.45, maxX: 1.45, minZ: 3.55, maxZ: 8.85, tag: 'west_pedestal' },
      // East Manufacturing Spine 21m pallet bed footprint
      { minX: 6.05, maxX: 9.15, minZ: -10.8, maxZ: 10.8, tag: 'east_spine_bed' },
    ];
  }

  resolveCollisionXZ(x, z, radius = 0.28) {
    let cx = THREE.MathUtils.clamp(x, HALL_BOUNDS.camMinX, HALL_BOUNDS.camMaxX);
    let cz = THREE.MathUtils.clamp(z, HALL_BOUNDS.camMinZ, HALL_BOUNDS.camMaxZ);

    for (const box of this.colliders) {
      const minX = box.minX - radius;
      const maxX = box.maxX + radius;
      const minZ = box.minZ - radius;
      const maxZ = box.maxZ + radius;
      if (cx > minX && cx < maxX && cz > minZ && cz < maxZ) {
        const dLeft = Math.abs(cx - minX);
        const dRight = Math.abs(maxX - cx);
        const dFront = Math.abs(cz - minZ);
        const dBack = Math.abs(maxZ - cz);
        const m = Math.min(dLeft, dRight, dFront, dBack);
        if (m === dLeft) cx = minX;
        else if (m === dRight) cx = maxX;
        else if (m === dFront) cz = minZ;
        else cz = maxZ;
      }
    }
    return { x: cx, z: cz };
  }

  _loadFilteredBcgCad(onProgress = null) {
    return new Promise((resolve) => {
      const loader = new GLTFLoader();
      loader.load(
        './assets/models/bay02_arch.glb',
        (gltf) => {
          const glbRoot = gltf.scene;
          glbRoot.updateMatrixWorld(true);

          let count = 0;
          const pos = new THREE.Vector3();
          const quat = new THREE.Quaternion();
          const scl = new THREE.Vector3();

          glbRoot.traverse((obj) => {
            if (!obj.isMesh) return;
            if (!isBcgCadMeshName(obj.name)) return;

            const cloned = obj.clone();
            obj.matrixWorld.decompose(pos, quat, scl);
            cloned.position.copy(pos);
            cloned.quaternion.copy(quat);
            cloned.scale.copy(scl);
            cloned.castShadow = true;
            cloned.receiveShadow = true;
            if (cloned.material && typeof cloned.material.clone === 'function') {
              cloned.material = cloned.material.clone();
            }
            this.bcgCadTemplate.add(cloned);
            count++;
          });

          this.bcgMeshCount = count;
          // Note: glbRoot is NEVER added to this.scene — all legacy architecture/clutter is discarded.
          resolve(count);
        },
        (xhr) => {
          if (onProgress && xhr.total) {
            onProgress(Math.min(0.95, xhr.loaded / xhr.total));
          }
        },
        (err) => {
          console.warn('[CleanSheetWorld] bay02_arch.glb load warning:', err);
          resolve(0);
        }
      );
    });
  }

  cycleLightingPreset() {
    this.lightingPresetIdx = (this.lightingPresetIdx + 1) % this.lightingPresets.length;
    const name = this.lightingPresets[this.lightingPresetIdx];
    const presets = [
      {
        hemiSky: 0xf4f8ff, hemiGnd: 0x8ea0ba, hemiInt: 2.85,
        keyCol: 0xfff5e6, keyInt: 1.55, westShadowInt: 0.95,
        eastCol: 0xe6f1ff, eastInt: 1.38,
        westFillInt: 1.60, westBounceInt: 2.65,
        spotInt: 3.15, eastPtInt: 1.55, aisleNInt: 3.05, aisleSInt: 2.85,
        envInt: 1.60, exposure: 1.30, coveEmit: 1.65,
      },
      {
        hemiSky: 0xf8fbff, hemiGnd: 0x7e8fa8, hemiInt: 2.75,
        keyCol: 0xffffff, keyInt: 1.80, westShadowInt: 1.35,
        eastCol: 0xf0f6ff, eastInt: 2.20,
        westFillInt: 1.95, westBounceInt: 2.6,
        spotInt: 5.8, eastPtInt: 2.10, aisleNInt: 3.0, aisleSInt: 2.8,
        envInt: 1.68, exposure: 1.32, coveEmit: 1.85,
      },
      {
        hemiSky: 0xdfd2be, hemiGnd: 0x454f60, hemiInt: 1.95,
        keyCol: 0xffd29c, keyInt: 1.50, westShadowInt: 1.15,
        eastCol: 0xc8ddf8, eastInt: 1.80,
        westFillInt: 1.60, westBounceInt: 2.0,
        spotInt: 6.0, eastPtInt: 1.80, aisleNInt: 2.2, aisleSInt: 2.4,
        envInt: 1.50, exposure: 1.20, coveEmit: 1.40,
      },
    ];
    const p = presets[this.lightingPresetIdx];
    if (this.hemiLight) {
      this.hemiLight.color.setHex(p.hemiSky);
      this.hemiLight.groundColor.setHex(p.hemiGnd);
      this.hemiLight.intensity = p.hemiInt;
    }
    if (this.keyLight) {
      this.keyLight.color.setHex(p.keyCol);
      this.keyLight.intensity = p.keyInt;
    }
    if (this.westShadowKey) this.westShadowKey.intensity = p.westShadowInt;
    if (this.eastFillLight) {
      this.eastFillLight.color.setHex(p.eastCol);
      this.eastFillLight.intensity = p.eastInt;
    }
    if (this.westFillLight) this.westFillLight.intensity = p.westFillInt;
    if (this.westCutawayBounce) this.westCutawayBounce.intensity = p.westBounceInt;
    if (this.westSpot) this.westSpot.intensity = p.spotInt;
    for (const el of this.eastLights) el.intensity = p.eastPtInt;
    if (this.aisleNorth) this.aisleNorth.intensity = p.aisleNInt;
    if (this.aisleSouth) this.aisleSouth.intensity = p.aisleSInt;
    for (const cm of this.coveMats) cm.emissiveIntensity = p.coveEmit;
    if ('environmentIntensity' in this.scene) this.scene.environmentIntensity = p.envInt;
    if (this.renderer) this.renderer.toneMappingExposure = p.exposure;
    return name;
  }

  getSceneAudit() {
    let totalNodes = 0;
    let totalMeshes = 0;
    const forbiddenHits = [];
    this.scene.traverse((o) => {
      totalNodes++;
      if (o.isMesh) totalMeshes++;
      const nm = o.name || '';
      if (nm && FORBIDDEN_NODE_PATTERN.test(nm)) {
        forbiddenHits.push(nm);
      }
    });
    return {
      totalNodes,
      totalMeshes,
      bcgMeshCount: this.bcgMeshCount,
      forbiddenHits,
      hygieneClean: forbiddenHits.length === 0,
      hasArCycle3D: Boolean(this.arCycle3D),
      hasEastSpine: Boolean(this.eastSpine),
    };
  }

  update(dt, elapsed, _cameraY = 2.0, _vuLevels = null, _cameraPos = null, showcaseTime = null) {
    if (this.arCycle3D && typeof this.arCycle3D.update === 'function') {
      this.arCycle3D.update(dt, elapsed);
    }
    if (this.eastSpine && typeof this.eastSpine.update === 'function') {
      this.eastSpine.update(dt, elapsed, showcaseTime);
    }
  }
}

export const CleanSheetObsidianWorld = Bay02World;
