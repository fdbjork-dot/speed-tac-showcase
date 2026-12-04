// Speed-Tac Clean-Sheet 44m x 52m Two-Spine Obsidian Engineering & Automated Manufacturing Hall
// R1-compliant: 100% enclosed studio interior, zero human figures, zero rubbish/gag props, zero exterior.
// U.S. Pat. 11,204,208 B1 • "Fit depends on your magazine."

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { ARLiveCycle3D } from './ar_live_cycle_3d.js?v=20261203m';
import { EastManufacturingSpine } from './east_manufacturing_spine.js?v=20261203m';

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

  // Target floor roughness ~0.36 (byte ~92) for silky satin honed-obsidian sheen without harsh glare hotspots
  gR.fillStyle = '#5c5c5c';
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

function parseRadianceHDR(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const len = bytes.length;
  let pos = 0;
  const readLine = () => {
    let s = '';
    while (pos < len) {
      const c = bytes[pos++];
      if (c === 10) break;
      if (c !== 13) s += String.fromCharCode(c);
    }
    return s;
  };
  // Header lines until blank line
  while (pos < len) {
    const line = readLine();
    if (line.length === 0) break;
  }
  const resLine = readLine();
  const m = resLine.match(/-Y\s+(\d+)\s+\+X\s+(\d+)/i) || resLine.match(/\+Y\s+(\d+)\s+\+X\s+(\d+)/i);
  if (!m) return null;
  const height = parseInt(m[1], 10);
  const width = parseInt(m[2], 10);
  if (!(width > 0 && height > 0)) return null;

  const rgbe = new Uint8Array(width * height * 4);
  const scanline = new Uint8Array(width * 4);
  let dstOff = 0;

  for (let y = 0; y < height; y++) {
    if (pos + 4 > len) break;
    const b0 = bytes[pos], b1 = bytes[pos + 1], b2 = bytes[pos + 2], b3 = bytes[pos + 3];
    if (b0 === 2 && b1 === 2 && (b2 & 0x80) === 0 && width >= 8 && width <= 32767) {
      const scanW = (b2 << 8) | b3;
      pos += 4;
      if (scanW !== width) return null;
      for (let ch = 0; ch < 4; ch++) {
        let x = 0;
        while (x < width && pos < len) {
          const code = bytes[pos++];
          if (code > 128) {
            const run = code & 0x7f;
            const val = bytes[pos++];
            for (let k = 0; k < run && x < width; k++) {
              scanline[ch * width + x++] = val;
            }
          } else {
            for (let k = 0; k < code && x < width; k++) {
              scanline[ch * width + x++] = bytes[pos++];
            }
          }
        }
      }
      // Flip Y so Three.js DataTexture bottom-up matches EquirectangularReflectionMapping
      const rowStart = (height - 1 - y) * width * 4;
      for (let x = 0; x < width; x++) {
        const idx = rowStart + x * 4;
        rgbe[idx] = scanline[x];
        rgbe[idx + 1] = scanline[width + x];
        rgbe[idx + 2] = scanline[2 * width + x];
        rgbe[idx + 3] = scanline[3 * width + x];
      }
    } else {
      for (let x = 0; x < width && pos + 4 <= len; x++) {
        rgbe[dstOff++] = bytes[pos++];
        rgbe[dstOff++] = bytes[pos++];
        rgbe[dstOff++] = bytes[pos++];
        rgbe[dstOff++] = bytes[pos++];
      }
    }
  }

  const halfData = new Uint16Array(width * height * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;
  const oneHalf = toHalf(1.0);
  for (let i = 0, n = width * height * 4; i < n; i += 4) {
    const e = rgbe[i + 3];
    if (e > 0) {
      const f = Math.pow(2.0, e - 128.0 - 8.0);
      halfData[i] = toHalf(Math.min(65000, rgbe[i] * f));
      halfData[i + 1] = toHalf(Math.min(65000, rgbe[i + 1] * f));
      halfData[i + 2] = toHalf(Math.min(65000, rgbe[i + 2] * f));
      halfData[i + 3] = oneHalf;
    } else {
      halfData[i] = 0;
      halfData[i + 1] = 0;
      halfData[i + 2] = 0;
      halfData[i + 3] = oneHalf;
    }
  }
  const tex = new THREE.DataTexture(halfData, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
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
    this.lightingPresets = ['Pixar Spotlight Studio', 'Obsidian Studio', 'Inspection High-Key'];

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

    // Build Outdoor Desert Range beyond South Wall (hidden until openRangeDoor() lowers the south wall)
    this._buildDesertRangeEnvironment();

    if (onProgress) onProgress(1.0);
    return {
      bcgMeshCount: this.bcgMeshCount,
      hallBounds: HALL_BOUNDS,
    };
  }

  _setupStudioAtmosphere() {
    // Pixar 80/20 Low-Key Velvet Obsidian Atmosphere: 80% rich dark falloff, 20% sculpted hero rim & key!
    this.scene.background = new THREE.Color(0x070a10);
    this.scene.fog = new THREE.FogExp2(0x070a10, 0.0105);
    if (this.renderer) {
      this.renderer.toneMappingExposure = 1.24;
    }

    // Subtle dark-studio hemisphere so distant walls stay moody while 32-bit HDRI lights the metal
    this.hemiLight = new THREE.HemisphereLight(0xdbe8ff, 0x1e2636, 0.62);
    this.scene.add(this.hemiLight);

    // Sculpted Warm Tungsten Hero Key Light
    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    this.keyLight.position.set(-7.5, 11.5, 13.5);
    this.keyLight.target.position.set(1.5, 2.0, 5.8);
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

    // Tight West Proving Spine Shadow Key (2048px = 4.39 mm/texel razor micro-shadows!)
    this.westShadowKey = new THREE.DirectionalLight(0xfff0d8, 1.55);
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

    // Cool Anodized Titanium Rim Kicker (separates dark ST2 nitride steel cleanly from dark hall!)
    this.eastFillLight = new THREE.DirectionalLight(0x9ec5ff, 1.15);
    this.eastFillLight.position.set(14.5, 7.5, -5.5);
    this.eastFillLight.target.position.set(2.0, 2.0, 4.5);
    this.eastFillLight.castShadow = false;
    this.scene.add(this.eastFillLight, this.eastFillLight.target);

    // Hero Pixar Spotlight right onto Speed-Tac BCG, Magwell & Cutaway Bore!
    this.westSpot = new THREE.SpotLight(0xfff2de, 5.60, 18.0, Math.PI * 0.30, 0.88, 1.15);
    this.westSpot.position.set(-2.9, 5.4, 7.1);
    this.westSpot.target.position.set(0.0, 2.15, 6.55);
    this.westSpot.castShadow = false;
    this.scene.add(this.westSpot, this.westSpot.target);

    this.westFillLight = new THREE.DirectionalLight(0xdbeafe, 0.95);
    this.westFillLight.position.set(-10.5, 4.5, 7.5);
    this.westFillLight.target.position.set(0.0, 1.9, 6.2);
    this.westFillLight.castShadow = false;
    this.scene.add(this.westFillLight, this.westFillLight.target);

    // Warm upward bounce into Speed-Tac Dual-Relief underside pockets!
    this.westCutawayBounce = new THREE.PointLight(0xffdfb0, 2.35, 8.5, 1.25);
    this.westCutawayBounce.position.set(-1.5, 1.35, 6.5);
    this.scene.add(this.westCutawayBounce);

    const westPedestalFill = new THREE.PointLight(0xdbe8ff, 0.65, 10.0, 1.1);
    westPedestalFill.position.set(2.2, 4.2, 7.0);
    this.scene.add(westPedestalFill);

    // Restrained East Spine accent pools (mysterious silhouettes in background until visited!)
    for (const zPos of [7.8, 2.6, -2.6, -7.8]) {
      const pLight = new THREE.PointLight(0xdbe8ff, 0.72, 16.0, 1.25);
      pLight.position.set(6.4, 4.8, zPos);
      this.scene.add(pLight);
      this.eastLights.push(pLight);
    }

    this.aisleNorth = new THREE.PointLight(0xc8dcff, 0.75, 28.0, 1.2);
    this.aisleNorth.position.set(3.8, 3.2, -5.0);
    this.scene.add(this.aisleNorth);

    this.aisleSouth = new THREE.PointLight(0xf7cfa0, 0.85, 28.0, 1.2);
    this.aisleSouth.position.set(3.8, 3.4, 8.5);
    this.scene.add(this.aisleSouth);
  }

  _buildProceduralEnvironmentMap() {
    if (!this.renderer || this.envRenderTarget) return;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    // Deep horological darkbox fallback while 32-bit Blender Cycles .hdr streams in
    envScene.background = new THREE.Color(0x090c13);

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

    for (const [sx, col] of [[-5.0, 0xfff0d6], [0.0, 0xffffff], [5.5, 0x9ec5ff]]) {
      addPanel(1.6, 28, col, sx, 11.8, 0, Math.PI * 0.5, 0);
    }
    addPanel(24, 5.5, 0xf4c45a, -15, 2.8, 0, 0, Math.PI * 0.5);
    addPanel(24, 5.5, 0x6ea4e8, 16, 3.2, 0, 0, -Math.PI * 0.5);

    this.envRenderTarget = pmrem.fromScene(envScene, 0.03);
    this.scene.environment = this.envRenderTarget.texture;
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = 1.95;
    }

    for (const d of disposables) {
      d.geo.dispose();
      d.mat.dispose();
    }
    pmrem.dispose();

    // Load genuine 32-bit Radiance .HDR rendered in Blender 5.3 Cycles!
    fetch('./assets/hdr/studio_horology_obsidian.hdr')
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => {
        if (!buf || !this.renderer) return;
        const hdrTex = parseRadianceHDR(buf);
        if (!hdrTex) return;
        const hdrPmrem = new THREE.PMREMGenerator(this.renderer);
        hdrPmrem.compileEquirectangularShader();
        const hdrRT = hdrPmrem.fromEquirectangular(hdrTex);
        const prevRT = this.envRenderTarget;
        this.envRenderTarget = hdrRT;
        this.scene.environment = hdrRT.texture;
        if ('environmentIntensity' in this.scene) {
          this.scene.environmentIntensity = this.lightingPresetIdx === 0 ? 2.05 : 1.65;
        }
        hdrTex.dispose();
        hdrPmrem.dispose();
        if (prevRT) prevRT.dispose();
      })
      .catch(() => { /* keep procedural studio fallback */ });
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
        color: 0x6b778d,
        roughness: 0.24,
        metalness: 0.22,
        envMapIntensity: 1.05,
      }),
      obsidianPlinth: new THREE.MeshStandardMaterial({
        color: 0x161b24,
        roughness: 0.24,
        metalness: 0.42,
        envMapIntensity: 1.35,
      }),
      anodizedFrame: new THREE.MeshStandardMaterial({
        color: 0x181e28,
        roughness: 0.40,
        metalness: 0.76,
        envMapIntensity: 1.15,
      }),
      ceilingDeck: new THREE.MeshStandardMaterial({
        color: 0x151a24,
        roughness: 0.62,
        metalness: 0.25,
        envMapIntensity: 0.85,
      }),
      acousticWall: new THREE.MeshStandardMaterial({
        map: wallTex.mapTex,
        bumpMap: wallTex.bumpTex,
        bumpScale: 0.036,
        color: 0x6e7b91,
        roughness: 0.52,
        metalness: 0.34,
        envMapIntensity: 0.88,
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

      // Swept Monumental Parabolic Vault Arch Rib + Warm Gold Reveal Spine ("Vault of Negative Space")
      const archPts = [];
      for (let ai = 0; ai <= 24; ai++) {
        const u = ai / 24;
        const ax = THREE.MathUtils.lerp(HALL_BOUNDS.minX + 0.55, HALL_BOUNDS.maxX - 0.55, u);
        const norm = (u - 0.5) * 2.0; // -1..+1
        const ay = (H - 0.36) - (norm * norm) * 2.35;
        archPts.push(new THREE.Vector3(ax, ay, fz));
      }
      const archCurve = new THREE.CatmullRomCurve3(archPts);
      const archRib = new THREE.Mesh(
        new THREE.TubeGeometry(archCurve, 28, 0.13, 8, false),
        this.sharedMats.anodizedFrame
      );
      pf.add(archRib);
      const archGoldTrim = new THREE.Mesh(
        new THREE.TubeGeometry(archCurve, 28, 0.028, 6, false),
        this.sharedMats.brushedAmber
      );
      archGoldTrim.position.y = -0.11;
      pf.add(archGoldTrim);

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
    // Procedural fallback replaced by Blender 5.3 CNC-milled billet I-beam & V-block cradle GLB!
    const procStanchions = new THREE.Group();
    procStanchions.name = 'Pedestal_ProceduralFallback';
    ped.add(procStanchions);

    const colGeo = new THREE.BoxGeometry(0.38, 2.02, 0.42);
    const flangeGeo = new THREE.BoxGeometry(0.46, 0.08, 0.50);
    const saddleGeo = new THREE.BoxGeometry(0.56, 0.14, 0.48);

    for (const zOff of [-1.95, 1.95]) {
      const col = new THREE.Mesh(colGeo, this.sharedMats.obsidianPlinth);
      col.position.set(0, 1.20, zOff);
      col.castShadow = true;
      col.receiveShadow = true;
      procStanchions.add(col);

      const foot = new THREE.Mesh(flangeGeo, this.sharedMats.titaniumRail);
      foot.position.set(0, 0.24, zOff);
      procStanchions.add(foot);

      const cap = new THREE.Mesh(saddleGeo, this.sharedMats.titaniumRail);
      cap.position.set(0, 2.24, zOff);
      cap.castShadow = true;
      procStanchions.add(cap);

      const amberBand = new THREE.Mesh(
        new THREE.BoxGeometry(0.40, 0.03, 0.44),
        this.sharedMats.brushedAmber
      );
      amberBand.position.set(0, 2.16, zOff);
      procStanchions.add(amberBand);
    }

    new GLTFLoader().load(
      './assets/models/ar15_precision_cradle.glb?v=20261203d',
      (gltf) => {
        if (!gltf?.scene) return;
        const cradle = gltf.scene;
        cradle.name = 'Blender_PrecisionBilletCradle';
        cradle.traverse((node) => {
          if (!node.isMesh) return;
          node.castShadow = true;
          node.receiveShadow = true;
        });
        procStanchions.visible = false;
        ped.add(cradle);
      },
      undefined,
      () => { /* keep procedural fallback */ }
    );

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

    // Monumental Horological Compass Rose & 360-Tick Precision Floor Dais around West Proving Pedestal
    const daisCanvas = document.createElement('canvas');
    daisCanvas.width = 1024;
    daisCanvas.height = 1024;
    const dc = daisCanvas.getContext('2d');
    dc.clearRect(0, 0, 1024, 1024);
    const cx = 512, cy = 512;
    for (const [rad, lw, stroke] of [
      [488, 3.0, 'rgba(244, 196, 90, 0.52)'],
      [462, 1.5, 'rgba(56, 214, 245, 0.34)'],
      [388, 2.0, 'rgba(244, 196, 90, 0.30)'],
      [300, 1.2, 'rgba(148, 163, 184, 0.24)'],
    ]) {
      dc.beginPath();
      dc.arc(cx, cy, rad, 0, Math.PI * 2);
      dc.lineWidth = lw;
      dc.strokeStyle = stroke;
      dc.stroke();
    }
    for (let deg = 0; deg < 360; deg += 3) {
      const a = (deg * Math.PI) / 180;
      const major = deg % 30 === 0;
      const med = deg % 15 === 0;
      const r0 = major ? 442 : (med ? 452 : 464);
      const r1 = 484;
      dc.beginPath();
      dc.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      dc.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      dc.lineWidth = major ? 3.0 : 1.3;
      dc.strokeStyle = major ? 'rgba(244, 196, 90, 0.72)' : 'rgba(203, 213, 225, 0.28)';
      dc.stroke();
    }
    const daisTex = new THREE.CanvasTexture(daisCanvas);
    daisTex.colorSpace = THREE.SRGBColorSpace;
    const daisRing = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 7.6),
      new THREE.MeshBasicMaterial({
        map: daisTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    daisRing.name = 'ObsidianHall_HorologicalDais';
    daisRing.rotation.x = -Math.PI * 0.5;
    daisRing.position.set(0, 0.011, 0);
    ped.add(daisRing);

    // Distant North & South Sanctuary Monolith Pylons with Warm Amber Slits (Sightline Depth)
    for (const [pz, pName] of [[-16.4, 'ObsidianHall_NorthSanctuaryMonolith'], [26.8, 'ObsidianHall_SouthSanctuaryMonolith']]) {
      const mono = new THREE.Group();
      mono.name = pName;
      mono.position.set(3.8, 0, pz);
      for (const sx of [-2.4, 2.4]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.8, 0.95), this.sharedMats.obsidianPlinth);
        pylon.position.set(sx, 3.9, 0);
        mono.add(pylon);
        const slit = new THREE.Mesh(new THREE.BoxGeometry(0.07, 6.2, 1.00), this.sharedMats.coveLinearAmber);
        slit.position.set(sx, 3.9, 0);
        mono.add(slit);
      }
      this.hallGroup.add(mono);
    }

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
        hemiSky: 0xdbe8ff, hemiGnd: 0x1e2636, hemiInt: 0.62,
        keyCol: 0xfff1dc, keyInt: 1.85, westShadowInt: 1.55,
        eastCol: 0x9ec5ff, eastInt: 1.15,
        westFillInt: 0.95, westBounceInt: 2.35,
        spotInt: 5.60, eastPtInt: 0.72, aisleNInt: 0.75, aisleSInt: 0.85,
        envInt: 2.05, exposure: 1.24, coveEmit: 0.95, bgHex: 0x070a10, fogD: 0.0105,
      },
      {
        hemiSky: 0xf4f8ff, hemiGnd: 0x8ea0ba, hemiInt: 1.85,
        keyCol: 0xfff5e6, keyInt: 1.55, westShadowInt: 1.15,
        eastCol: 0xe6f1ff, eastInt: 1.45,
        westFillInt: 1.40, westBounceInt: 2.45,
        spotInt: 3.85, eastPtInt: 1.45, aisleNInt: 2.10, aisleSInt: 2.00,
        envInt: 1.75, exposure: 1.28, coveEmit: 1.45, bgHex: 0x111620, fogD: 0.0055,
      },
      {
        hemiSky: 0xf8fbff, hemiGnd: 0x7e8fa8, hemiInt: 2.65,
        keyCol: 0xffffff, keyInt: 1.80, westShadowInt: 1.35,
        eastCol: 0xf0f6ff, eastInt: 2.10,
        westFillInt: 1.85, westBounceInt: 2.60,
        spotInt: 5.40, eastPtInt: 2.00, aisleNInt: 2.80, aisleSInt: 2.60,
        envInt: 1.80, exposure: 1.32, coveEmit: 1.75, bgHex: 0x181e28, fogD: 0.0036,
      },
    ];
    const p = presets[this.lightingPresetIdx];
    if (this.scene.background && p.bgHex !== undefined) this.scene.background.setHex(p.bgHex);
    if (this.scene.fog && p.fogD !== undefined) {
      this.scene.fog.color.setHex(p.bgHex);
      this.scene.fog.density = p.fogD;
    }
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

  // ===========================================================================
  // SECTION C: OUTDOOR RANGE WALL-DROP REVEAL & GOLDEN-HOUR DESERT RANGE
  // ===========================================================================
  _buildDesertRangeEnvironment() {
    this._rangeDoorProgress = 0.0;
    this._rangeDoorTarget = 0.0;
    this._windFlags = [];
    this._ambientWindNodes = null;
    this._nextBirdChirpAt = 3.5;
    this._nextRopeTapAt = 2.2;

    const grp = new THREE.Group();
    grp.name = 'DesertRange_Environment';
    grp.visible = false;

    // 1. Golden-Hour Sonoran Desert Sky Vault (zero fog, warm low-sun glow)
    const skyC = document.createElement('canvas');
    skyC.width = 1024;
    skyC.height = 512;
    const sg = skyC.getContext('2d');
    const skyGrad = sg.createLinearGradient(0, 0, 0, 512);
    skyGrad.addColorStop(0.00, '#09244f');
    skyGrad.addColorStop(0.26, '#1c5699');
    skyGrad.addColorStop(0.43, '#4986c4');
    skyGrad.addColorStop(0.495, '#d99e62');
    skyGrad.addColorStop(0.54, '#c78c55');
    skyGrad.addColorStop(1.00, '#8d6c49');
    sg.fillStyle = skyGrad;
    sg.fillRect(0, 0, 1024, 512);
    // Soft golden sun corona above south-west mountain ridge
    const sunG = sg.createRadialGradient(340, 224, 6, 340, 224, 150);
    sunG.addColorStop(0, 'rgba(255, 250, 230, 0.92)');
    sunG.addColorStop(0.25, 'rgba(253, 224, 165, 0.45)');
    sunG.addColorStop(1, 'rgba(253, 224, 165, 0)');
    sg.fillStyle = sunG;
    sg.fillRect(160, 60, 360, 320);

    // Subtle high desert cirrus wisps
    sg.fillStyle = 'rgba(255, 248, 238, 0.16)';
    for (let i = 0; i < 18; i++) {
      const cx = (i * 173) % 980;
      const cy = 115 + (i % 5) * 22;
      sg.beginPath();
      sg.ellipse(cx, cy, 48 + (i % 4) * 24, 4.5, 0, 0, Math.PI * 2);
      sg.fill();
    }

    const skyTex = new THREE.CanvasTexture(skyC);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyVault = new THREE.Mesh(
      new THREE.SphereGeometry(238, 36, 20),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    skyVault.name = 'DesertRange_SkyVault';
    skyVault.position.set(0, 0, 58);
    skyVault.renderOrder = -2;
    grp.add(skyVault);

    // 2. Decomposed-Granite / Sandy Gravel Range Floor + Mowed Firing Lane Strips
    const gndC = document.createElement('canvas');
    gndC.width = 512;
    gndC.height = 512;
    const gg = gndC.getContext('2d');
    gg.fillStyle = '#bd9b74';
    gg.fillRect(0, 0, 512, 512);
    // Subtle mowed olive-tan range grass bands
    gg.fillStyle = 'rgba(116, 125, 78, 0.20)';
    gg.fillRect(96, 0, 128, 512);
    gg.fillRect(288, 0, 128, 512);
    for (let i = 0; i < 3600; i++) {
      const x = ((Math.sin(i * 17.23) * 43758.5) % 1 + 1) % 1 * 512;
      const y = ((Math.sin(i * 83.11) * 19341.2) % 1 + 1) % 1 * 512;
      gg.fillStyle = i % 3 === 0 ? 'rgba(92, 71, 48, 0.28)' : 'rgba(232, 211, 181, 0.24)';
      gg.fillRect(x, y, 2, 2);
    }
    const gndTex = new THREE.CanvasTexture(gndC);
    gndTex.colorSpace = THREE.SRGBColorSpace;
    gndTex.wrapS = THREE.RepeatWrapping;
    gndTex.wrapT = THREE.RepeatWrapping;
    gndTex.repeat.set(22, 22);

    const desertGround = new THREE.Mesh(
      new THREE.PlaneGeometry(310, 240),
      new THREE.MeshStandardMaterial({ map: gndTex, roughness: 0.92, metalness: 0.04, fog: false })
    );
    desertGround.name = 'DesertRange_Ground';
    desertGround.rotation.x = -Math.PI * 0.5;
    desertGround.position.set(0, -0.02, 134);
    grp.add(desertGround);

    // Firing-line gravel/grass transition pad & neighboring Lane Number Boards (LANE 03 · 04 · 05)
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x6f7d4c, roughness: 0.95, metalness: 0.02, fog: false });
    const firingGrass = new THREE.Mesh(new THREE.PlaneGeometry(38, 12), grassMat);
    firingGrass.name = 'DesertRange_FiringGrass';
    firingGrass.rotation.x = -Math.PI * 0.5;
    firingGrass.position.set(0, 0.005, 19.5);
    grp.add(firingGrass);

    const makeLaneBoard = (numTxt, xPos) => {
      const bc = document.createElement('canvas');
      bc.width = 256; bc.height = 128;
      const bg = bc.getContext('2d');
      bg.fillStyle = '#f8fafc';
      bg.fillRect(0, 0, 256, 128);
      bg.strokeStyle = '#1e293b';
      bg.lineWidth = 10;
      bg.strokeRect(5, 5, 246, 118);
      bg.fillStyle = '#0f172a';
      bg.font = '900 30px ui-monospace, Menlo, monospace';
      bg.textAlign = 'center';
      bg.fillText('FIRING LINE', 128, 44);
      bg.fillStyle = numTxt === 'LANE 04' ? '#b45309' : '#1e293b';
      bg.font = '900 50px ui-monospace, Menlo, monospace';
      bg.fillText(numTxt, 128, 98);
      const bTex = new THREE.CanvasTexture(bc);
      bTex.colorSpace = THREE.SRGBColorSpace;
      const bGrp = new THREE.Group();
      bGrp.name = `DesertRange_LaneBoard_${numTxt.replace(/\s+/g, '')}`;
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.48, 0.05),
        new THREE.MeshBasicMaterial({ map: bTex, fog: false })
      );
      signMesh.position.y = 0.86;
      const postMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.88, fog: false });
      for (const lx of [-0.34, 0.34]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.90, 0.06), postMat);
        p.position.set(lx, 0.45, 0.03);
        bGrp.add(p);
      }
      bGrp.add(signMesh);
      bGrp.position.set(xPos, 0, 18.2);
      return bGrp;
    };
    grp.add(makeLaneBoard('LANE 03', 5.2), makeLaneBoard('LANE 04', -2.3), makeLaneBoard('LANE 05', -8.0));

    // 3. Layered Sonoran Desert Mountain Ridges (Mesa & Canyon Silhouettes)
    const buildMountainRidge = (name, zPos, spanX, maxH, hexCol, seedOff) => {
      const segs = 72;
      const geo = new THREE.PlaneGeometry(spanX, maxH, segs, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i <= segs; i++) {
        const u = (i / segs) - 0.5;
        const edgeFade = Math.max(0.15, 1.0 - Math.pow(Math.abs(u * 1.85), 2.4));
        const mesa = Math.min(0.82, Math.abs(Math.sin(i * 0.21 + seedOff)) * 0.65 + Math.abs(Math.cos(i * 0.09 + seedOff * 1.7)) * 0.52);
        const crag = 0.14 * Math.sin(i * 0.77 + seedOff);
        const hFrac = Math.max(0.12, (mesa + crag) * edgeFade);
        // Top row of PlaneGeometry is vertex indices 0..segs
        pos.setY(i, maxH * hFrac - maxH * 0.5);
        pos.setZ(i, Math.sin(i * 0.35 + seedOff) * 4.5);
        // Bottom row stays anchored below ground
        pos.setY(i + segs + 1, -maxH * 0.5 - 1.5);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: hexCol, roughness: 0.94, metalness: 0.03, side: THREE.DoubleSide, fog: false })
      );
      mesh.name = name;
      mesh.position.set(0, maxH * 0.5, zPos);
      return mesh;
    };
    grp.add(buildMountainRidge('DesertRange_MountainsFar', 202, 340, 32, 0x4f3e52, 1.4));
    grp.add(buildMountainRidge('DesertRange_MountainsNear', 172, 290, 17, 0x734931, 3.8));

    // 4. Sculpted Flat-Crested Bulldozer Earthen Impact Berms (positioned behind 25m, 100m, and 300m without blocking any sightline!)
    const bermSoilMat = new THREE.MeshStandardMaterial({ map: gndTex, color: 0x826040, roughness: 0.96, metalness: 0.02, fog: false });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x423020, roughness: 0.92, fog: false });
    const addBerm = (name, x, z, width, height, depth) => {
      const bGrp = new THREE.Group();
      bGrp.name = name;
      // Extrude a trapezoidal cross-section along X so the berm has a flat bulldozer crest & natural 2:1 sloped faces
      const sh = new THREE.Shape();
      sh.moveTo(-depth * 0.5, 0);
      sh.lineTo(-depth * 0.18, height);
      sh.lineTo(depth * 0.18, height);
      sh.lineTo(depth * 0.5, 0);
      sh.closePath();
      const bodyGeo = new THREE.ExtrudeGeometry(sh, {
        depth: Math.max(1.2, width - depth * 0.5),
        bevelEnabled: true,
        bevelThickness: depth * 0.25,
        bevelSize: height * 0.18,
        bevelSegments: 2,
      });
      // ExtrudeGeometry extrudes along +Z; rotate -90 deg around Y so extrusion runs along X and shape X becomes Z!
      bodyGeo.center();
      bodyGeo.rotateY(Math.PI * 0.5);
      const mound = new THREE.Mesh(bodyGeo, bermSoilMat);
      mound.position.set(0, height * 0.5, 0);
      bGrp.add(mound);
      const tieWall = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.38, 0.24), timberMat);
      tieWall.position.set(0, 0.19, -depth * 0.46);
      bGrp.add(tieWall);
      bGrp.position.set(x, 0, z);
      grp.add(bGrp);
    };
    // 25m low impact berm behind x=+1.93 (kept >= +1.3 so 100m @ x=0 & 300m @ x=-12.3 are 100% unobstructed)
    addBerm('DesertRange_Berm25', 2.8, 28.4, 3.0, 3.55, 2.8);
    // 100m impact berm behind x=0 (kept >= -1.6 so 300m ray at x=-5.8 is 100% unobstructed)
    addBerm('DesertRange_Berm100', 0.8, 63.8, 4.6, 3.85, 3.6);
    // Main 300m full-width backstop berm (4.25m crest backs the 3.36m target while leaving mountains & sky visible above!)
    addBerm('DesertRange_Berm300', -4.0, 141.0, 84.0, 4.25, 8.0);

    // 5. Sonoran Saguaro Cacti & Creosote Scrub on Outer Flanks
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x4d6b45, roughness: 0.85, fog: false });
    const scrubMat = new THREE.MeshStandardMaterial({ color: 0x6b7448, roughness: 0.94, fog: false });
    const saguaroCoords = [
      [-15.5, 42], [15.8, 46], [-21.0, 68], [19.5, 74], [-25.5, 96], [23.0, 104],
      [-29.0, 122], [26.5, 128], [-34.0, 152], [31.0, 156],
    ];
    saguaroCoords.forEach(([sx, sz], idx) => {
      const cGrp = new THREE.Group();
      cGrp.name = `DesertRange_Saguaro_${idx + 1}`;
      const h = 3.2 + (idx % 3) * 0.75;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, h, 8), cactusMat);
      trunk.position.y = h * 0.5;
      cGrp.add(trunk);
      const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, h * 0.42, 7), cactusMat);
      armL.position.set(-0.42, h * 0.58, 0);
      const elbowL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.24), cactusMat);
      elbowL.position.set(-0.22, h * 0.38, 0);
      cGrp.add(armL, elbowL);
      if (idx % 2 === 0) {
        const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, h * 0.36, 7), cactusMat);
        armR.position.set(0.40, h * 0.66, 0);
        const elbowR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.22), cactusMat);
        elbowR.position.set(0.20, h * 0.49, 0);
        cGrp.add(armR, elbowR);
      }
      cGrp.position.set(sx, 0, sz);
      grp.add(cGrp);
    });
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + (i % 3) * 0.22, 0), scrubMat);
      bush.name = `DesertRange_Scrub_${i + 1}`;
      bush.scale.set(1.3, 0.65, 1.2);
      bush.position.set(side * (12.5 + (i % 5) * 4.2), 0.28, 30 + i * 7.2);
      grp.add(bush);
    }

    // 6. Animated Red/Orange Range Wind Flags on Galvanized Poles
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.75, fog: false });
    const flagCols = [0xef4444, 0xf97316, 0xef4444];
    const flagSpecs = [
      { x: 5.4, z: 25.2, h: 4.5 },
      { x: 4.5, z: 59.5, h: 5.0 },
      { x: -16.8, z: 130.0, h: 5.6 },
    ];
    flagSpecs.forEach((fs, idx) => {
      const fGrp = new THREE.Group();
      fGrp.name = `DesertRange_WindFlag_${idx + 1}`;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, fs.h, 8), poleMat);
      pole.position.y = fs.h * 0.5;
      fGrp.add(pole);
      const clothGeo = new THREE.PlaneGeometry(1.45, 0.52, 10, 2);
      // Shift vertices so left edge (x = 0) attaches directly to the flagpole
      clothGeo.translate(0.725, 0, 0);
      const clothMat = new THREE.MeshStandardMaterial({
        color: flagCols[idx],
        emissive: flagCols[idx],
        emissiveIntensity: 0.22,
        roughness: 0.72,
        side: THREE.DoubleSide,
        fog: false,
      });
      const cloth = new THREE.Mesh(clothGeo, clothMat);
      cloth.position.set(0.04, fs.h - 0.34, 0);
      fGrp.add(cloth);
      fGrp.position.set(fs.x, 0, fs.z);
      grp.add(fGrp);
      this._windFlags.push({ mesh: cloth, geo: clothGeo, baseX: Array.from(clothGeo.attributes.position.array), phase: idx * 1.7 });
    });

    // 7. Peaceful Golden-Hour Daylight Target Illumination (zero fog!)
    this.desertSun = new THREE.DirectionalLight(0xfff4de, 0.0);
    this.desertSun.name = 'DesertRange_SunLight';
    this.desertSun.position.set(-28, 36, 24);
    this.desertSun.target.position.set(0, 3.0, 85);
    grp.add(this.desertSun, this.desertSun.target);

    this.desertHemi = new THREE.HemisphereLight(0x9ad0ff, 0xc7a379, 0.0);
    this.desertHemi.name = 'DesertRange_SkyFill';
    grp.add(this.desertHemi);

    this.scene.add(grp);
    this.desertRangeGroup = grp;
  }

  _playRangeDoorServo(opening = true) {
    try {
      const ctx = this.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      sub.type = 'sine';
      osc.frequency.setValueAtTime(opening ? 64 : 52, now);
      osc.frequency.linearRampToValueAtTime(opening ? 48 : 66, now + 1.35);
      sub.frequency.setValueAtTime(36, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(190, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.16);
      gain.gain.setValueAtTime(0.09, now + 1.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.48);
      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      sub.start(now);
      osc.stop(now + 1.5);
      sub.stop(now + 1.5);
    } catch (_) { /* optional servo sound */ }
  }

  _startOutdoorAmbientSound() {
    if (this._ambientWindNodes) return;
    try {
      const ctx = this.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2) * 0.35;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.032, ctx.currentTime + 1.0);
      src.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      this._ambientWindNodes = { src, gain, ctx };
    } catch (_) { /* optional ambient breeze */ }
  }

  _stopOutdoorAmbientSound() {
    if (!this._ambientWindNodes) return;
    try {
      const { src, gain, ctx } = this._ambientWindNodes;
      gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
      setTimeout(() => { try { src.stop(); src.disconnect(); } catch (_) {} }, 350);
    } catch (_) {}
    this._ambientWindNodes = null;
  }

  _playOutdoorMicroFoley(kind) {
    try {
      const ctx = this.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (kind === 'bird') {
        // Distant soft desert mourning-dove / canyon bird two-note call
        for (const [dtOff, f0, f1] of [[0, 620, 540], [0.24, 520, 480]]) {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f0, now + dtOff);
          o.frequency.exponentialRampToValueAtTime(f1, now + dtOff + 0.18);
          g.gain.setValueAtTime(0.0001, now + dtOff);
          g.gain.linearRampToValueAtTime(0.018, now + dtOff + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dtOff + 0.20);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + dtOff); o.stop(now + dtOff + 0.22);
        }
      } else {
        // Gentle halyard rope metallic tap on flagpole
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(1920, now);
        o.frequency.exponentialRampToValueAtTime(980, now + 0.035);
        g.gain.setValueAtTime(0.016, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
        o.connect(g); g.connect(ctx.destination);
        o.start(now); o.stop(now + 0.045);
      }
    } catch (_) {}
  }

  openRangeDoor() {
    this._rangeDoorFrom = this._rangeDoorProgress || 0.0;
    this._rangeDoorTarget = 1.0;
    this._rangeDoorStartMs = performance.now();
    if (this.desertRangeGroup) this.desertRangeGroup.visible = true;
    this._playRangeDoorServo(true);
    this._startOutdoorAmbientSound();
  }

  closeRangeDoor() {
    this._rangeDoorFrom = this._rangeDoorProgress || 1.0;
    this._rangeDoorTarget = 0.0;
    this._rangeDoorStartMs = performance.now();
    this._playRangeDoorServo(false);
    this._stopOutdoorAmbientSound();
  }

  update(dt, elapsed, _cameraY = 2.0, _vuLevels = null, _cameraPos = null, showcaseTime = null) {
    if (this.arCycle3D && typeof this.arCycle3D.update === 'function') {
      this.arCycle3D.update(dt, elapsed);
    }
    if (this.eastSpine && typeof this.eastSpine.update === 'function') {
      this.eastSpine.update(dt, elapsed, showcaseTime);
    }

    // Animate South Blast-Wall Drop (~1.45s wall-clock cubic ease-in-out) & Desert Range Wind Flags
    if (this._rangeDoorTarget !== undefined) {
      if (this._rangeDoorStartMs !== undefined && Math.abs(this._rangeDoorProgress - this._rangeDoorTarget) > 0.0005) {
        const uWall = THREE.MathUtils.clamp((performance.now() - this._rangeDoorStartMs) / 1450, 0, 1);
        this._rangeDoorProgress = THREE.MathUtils.lerp(this._rangeDoorFrom ?? 0, this._rangeDoorTarget, uWall);
      } else {
        this._rangeDoorProgress = this._rangeDoorTarget;
      }

      const p = this._rangeDoorProgress;
      const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

      const southWall = this.scene.getObjectByName('ObsidianHall_Wall_South');
      if (southWall) {
        if (southWall.userData.closedY === undefined) southWall.userData.closedY = southWall.position.y;
        southWall.position.y = southWall.userData.closedY - ease * 9.2;
        southWall.visible = ease < 0.995;
      }
      for (const nm of ['WestSpine_BallisticBulletTrap', 'WestSpine_BallisticBulletTrap_UpperBoresightGong', 'ObsidianHall_SouthSanctuaryMonolith']) {
        const obj = this.scene.getObjectByName(nm);
        if (obj) {
          if (obj.userData.closedY === undefined) obj.userData.closedY = obj.position.y;
          obj.position.y = obj.userData.closedY - ease * 8.6;
          obj.visible = ease < 0.98;
        }
      }

      if (this.desertRangeGroup) {
        this.desertRangeGroup.visible = ease > 0.002;
        if (this.desertSun) this.desertSun.intensity = 1.65 * ease;
        if (this.desertHemi) this.desertHemi.intensity = 0.95 * ease;
      }

      if (ease > 0.05) {
        // Ripple range wind flags in gentle left-to-right cross-breeze
        const t = elapsed || 0;
        for (const wf of this._windFlags) {
          const pos = wf.geo.attributes.position;
          const base = wf.baseX;
          for (let i = 0; i < pos.count; i++) {
            const bx = base[i * 3];
            const by = base[i * 3 + 1];
            const spanFrac = THREE.MathUtils.clamp(bx / 1.45, 0, 1);
            const waveZ = Math.sin(t * 4.6 - bx * 4.2 + wf.phase) * 0.12 * spanFrac
              + Math.sin(t * 8.3 - bx * 7.1 + wf.phase) * 0.04 * spanFrac;
            const droopY = by - 0.06 * spanFrac * (0.6 + 0.4 * Math.cos(t * 2.3 + wf.phase));
            pos.setY(i, droopY);
            pos.setZ(i, waveZ);
          }
          pos.needsUpdate = true;
        }

        // Occasional distant desert bird call & flag rope tap while range is open
        if (!this._ambientWindNodes && this.audio?.ctx?.state === 'running') {
          this._startOutdoorAmbientSound();
        }
        if (t > this._nextBirdChirpAt) {
          this._nextBirdChirpAt = t + 7.5 + ((Math.sin(t * 13.7) + 1) * 3.5);
          this._playOutdoorMicroFoley('bird');
        }
        if (t > this._nextRopeTapAt) {
          this._nextRopeTapAt = t + 4.2 + ((Math.cos(t * 9.1) + 1) * 2.4);
          this._playOutdoorMicroFoley('rope');
        }
      }
    }
  }
}

export const CleanSheetObsidianWorld = Bay02World;
