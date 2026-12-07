// Speed-Tac Clean-Sheet 44m x 52m Two-Spine Obsidian Engineering & Automated Manufacturing Hall
// R1-compliant: 100% enclosed studio interior, zero human figures, zero rubbish/gag props, zero exterior.
// U.S. Pat. 11,204,208 B1 • "Fit depends on your magazine."

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { ARLiveCycle3D } from './ar_live_cycle_3d.js?v=20261203m';
import { EastManufacturingSpine } from './east_manufacturing_spine.js?v=20261203m';
import { BayRangePortal, PORTAL_CONFIG, registerSpeedTacPortal } from './bay_range_portal.js';
import { GaussianSplatBackdrop, registerSpeedTacSplatBackdrop } from './splat_backdrop.js';
import { RangeAtmosphereRDR2 } from './range_atmosphere_rdr2.js?v=20261206v4';
import { ArmoryStations3D } from './armory_stations_3d.js?v=20261206v4';

export const HALL_BOUNDS = {
  minX: -16.0,
  maxX: 28.0,
  minZ: -18.0,
  maxZ: 34.0,
  height: 8.8,
  camMinX: -15.2,
  camMaxX: 18.5,
  camMinZ: -39.5,
  camMaxZ: 24.5,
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

  // Target honed-obsidian floor roughness ~0.46 (clamped min byte >= 224 -> >= 118 invariant, zero specular blowout)
  gR.fillStyle = '#ececec';
  gR.fillRect(0, 0, sz, sz);

  // Subtle mineral veining & satin micro-variation (never mirror-glossy)
  for (let i = 0; i < 48; i++) {
    const u1 = ((Math.sin(i * 19.3 + 0.7) * 28411.7) % 1 + 1) % 1;
    const u2 = ((Math.sin(i * 53.1 + 4.9) * 19283.1) % 1 + 1) % 1;
    const x = u1 * sz;
    const y = u2 * sz;
    const rad = 52 + (i % 6) * 28;
    const rg = g.createRadialGradient(x, y, 4, x, y, rad);
    rg.addColorStop(0.0, i % 2 === 0 ? 'rgba(34, 41, 54, 0.22)' : 'rgba(12, 15, 20, 0.24)');
    rg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();

    const rrg = gR.createRadialGradient(x, y, 4, x, y, rad);
    rrg.addColorStop(0.0, i % 2 === 0 ? 'rgba(226, 226, 226, 0.38)' : 'rgba(244, 244, 244, 0.35)');
    rrg.addColorStop(1.0, 'rgba(236, 236, 236, 0)');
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

    gR.fillStyle = '#f6f6f6';
    gR.fillRect(p, 0, 3, sz);
    gR.fillRect(0, p, sz, 3);
  }

  // Hard clamp procedural roughness map min byte >= 118 (enforced >= 224 so material.roughness 0.46 never dips below ~0.40)
  const rImg = gR.getImageData(0, 0, sz, sz);
  const rData = rImg.data;
  for (let idx = 0; idx < rData.length; idx += 4) {
    if (rData[idx] < 224) rData[idx] = 224;
    if (rData[idx + 1] < 224) rData[idx + 1] = 224;
    if (rData[idx + 2] < 224) rData[idx + 2] = 224;
  }
  gR.putImageData(rImg, 0, 0);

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
    this.portal = null;
    this.splatBackdrop = null;
    this.parkingLotGroup = null;
    this.desertRangeGroup = null;
    this.sharedMats = null;
    this.colliders = [];

    // Studio & Desert PMREM Lighting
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
    this.desertEnvRenderTarget = null;
    this._desertEnvCache = new Map();
    this._activeEnvMode = 'studio';
    this._pbrV3Loaded = false;
    this._nextDistantGunfireAt = 2.6;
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

    // Build Outdoor Desert Range (+Z) & Sunlit Arizona Gravel Parking Lot (-Z)
    this._buildDesertRangeEnvironment();
    this._buildArizonaParkingLotExterior();

    // Mount 3D Gaussian Splatting Sonoran Foothills Backdrop (supports ?splat=<url> .splat / .ply)
    this.splatBackdrop = new GaussianSplatBackdrop(this.renderer, { lightPreset: 'midday' });
    this.desertRangeGroup.add(this.splatBackdrop.group);
    registerSpeedTacSplatBackdrop(this.splatBackdrop);

    // Load Sonoran 3D Splat Cloud + 2K->1024px Cycles-baked PBR Parking Lot & Range Props GLB before ready!
    await Promise.race([
      Promise.allSettled([
        this.splatBackdrop.loadDefaultOrQuerySplat(),
        this._loadPbrLotAndRangeV3(),
      ]),
      new Promise((res) => setTimeout(res, 12000)),
    ]);

    // Mount Sculpted Bay 02 Armored Blast Door Portal, Photoreal Poly Haven Cyclorama & Control Chip
    this.portal = new BayRangePortal(this);
    this.portal.attachToDesertRange(this.desertRangeGroup);
    registerSpeedTacPortal(this.portal);
    this.portal.mountDoorToggleChip();

    // Mount V4 RDR2 Living Range Atmosphere (GPU Sonoran grass, burlap sandbags, solar clock, everywhere-dirt)
    this.rangeAtmosphere = new RangeAtmosphereRDR2({ scene: this.scene, world: this });
    this.desertRangeGroup.add(this.rangeAtmosphere.group);

    // Mount V4 Bay 02 Physical 5S Stations (Hardware Wall, X-Ray Vise, Optic Foam Case, Blast-Door Ready Bench)
    this.armoryStations = new ArmoryStations3D({ scene: this.scene, world: this });
    this.scene.add(this.armoryStations.group);

    if (onProgress) onProgress(1.0);
    return {
      bcgMeshCount: this.bcgMeshCount,
      hallBounds: HALL_BOUNDS,
    };
  }

  _setupStudioAtmosphere() {
    // Pixar 80/20 Low-Key Velvet Obsidian Atmosphere: 80% rich dark falloff, 20% sculpted hero rim & key!
    this.scene.background = new THREE.Color(0x070a10);
    this.scene.fog = new THREE.FogExp2(0x070a10, 0.0085);
    if (this.renderer) {
      this.renderer.toneMappingExposure = 1.06;
    }

    // Subtle dark-studio hemisphere so distant walls stay moody while 32-bit HDRI lights the metal
    this.hemiLight = new THREE.HemisphereLight(0xdbe8ff, 0x1e2636, 0.56);
    this.scene.add(this.hemiLight);

    // Sculpted Warm Tungsten Hero Key Light
    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 1.48);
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

    // Hero Pixar Spotlight right onto Speed-Tac BCG, Magwell & Cutaway Bore (balanced so floor highlights never clip!)
    this.westSpot = new THREE.SpotLight(0xfff2de, 2.35, 16.5, Math.PI * 0.28, 0.94, 1.35);
    this.westSpot.position.set(-2.9, 5.4, 7.1);
    this.westSpot.target.position.set(0.0, 2.28, 6.55);
    this.westSpot.castShadow = false;
    this.scene.add(this.westSpot, this.westSpot.target);

    this.westFillLight = new THREE.DirectionalLight(0xdbeafe, 0.82);
    this.westFillLight.position.set(-10.5, 4.5, 7.5);
    this.westFillLight.target.position.set(0.0, 1.9, 6.2);
    this.westFillLight.castShadow = false;
    this.scene.add(this.westFillLight, this.westFillLight.target);

    // Warm upward bounce into Speed-Tac Dual-Relief underside pockets!
    this.westCutawayBounce = new THREE.PointLight(0xffdfb0, 1.55, 8.5, 1.35);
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
      this.scene.environmentIntensity = 1.18;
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
        if (this._activeEnvMode === 'studio') {
          this.scene.environment = hdrRT.texture;
          if ('environmentIntensity' in this.scene) {
            this.scene.environmentIntensity = this.lightingPresetIdx === 0 ? 1.18 : 1.12;
          }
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
        color: 0x566276,
        roughness: 0.46,
        metalness: 0.14,
        envMapIntensity: 0.62,
      }),
      obsidianPlinth: new THREE.MeshStandardMaterial({
        color: 0x161b24,
        roughness: 0.44,
        metalness: 0.34,
        envMapIntensity: 0.62,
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
    const wallZMax = PORTAL_CONFIG.wallZ; // +18.20m downrange portal wall ahead of M4 muzzleZ = 11.57
    const D = wallZMax - HALL_BOUNDS.minZ; // Z: -18.0 .. +18.20 (36.20m enclosed studio shell)
    const H = HALL_BOUNDS.height; // 8.8m
    const cx = 6.0;
    const cz = (HALL_BOUNDS.minZ + wallZMax) * 0.5; // +0.10m

    // 1. Honed Obsidian Floor (terminates cleanly at +Z portal threshold so zero indoor slab overhangs range)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), this.sharedMats.obsidianFloor);
    floor.name = 'ObsidianHall_Floor';
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;
    this.hallGroup.add(floor);

    // 2. Acoustic/Ribbed Steel Perimeter Walls with Carved +Z Firing-Bay Portal Throat (X = -6.20..+6.20, Y = 0..5.76)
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

    // Carved -Z Armory Walk-In Exterior Wall (X = -2.70 .. +2.70, Y = 0.00 .. 4.55 open steel doorway to AZ Parking Lot!)
    const aMinX = -PORTAL_CONFIG.armoryDoorHalfW;
    const aMaxX = PORTAL_CONFIG.armoryDoorHalfW;
    const aOpenH = PORTAL_CONFIG.armoryDoorH;
    const armWestW = aMinX - HALL_BOUNDS.minX; // 13.30m
    const armEastW = HALL_BOUNDS.maxX - aMaxX; // 25.30m
    const armHeadH = H - aOpenH;               // 4.25m
    addWall('ObsidianHall_Wall_NorthWest', armWestW, H, (HALL_BOUNDS.minX + aMinX) * 0.5, H * 0.5, HALL_BOUNDS.minZ, 0, 2.5, 1.8);
    addWall('ObsidianHall_Wall_NorthEast', armEastW, H, (aMaxX + HALL_BOUNDS.maxX) * 0.5, H * 0.5, HALL_BOUNDS.minZ, 0, 4.6, 1.8);
    addWall('ObsidianHall_Wall_NorthHeader', aMaxX - aMinX, armHeadH, 0.0, aOpenH + armHeadH * 0.5, HALL_BOUNDS.minZ, 0, 1.1, 0.85);

    // Armored Steel Walk-In Doorway Jambs, Overhead Rolled-Shutter Drum & Threshold Trim at Z = -18.0m
    const armoryDoorGrp = new THREE.Group();
    armoryDoorGrp.name = 'ObsidianHall_ArmoryWalkInPortal';
    armoryDoorGrp.position.set(0, 0, HALL_BOUNDS.minZ);
    for (const sgn of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.44, aOpenH + 0.4, 0.58), this.sharedMats.anodizedFrame);
      jamb.position.set(sgn * (PORTAL_CONFIG.armoryDoorHalfW + 0.20), (aOpenH + 0.4) * 0.5, 0);
      armoryDoorGrp.add(jamb);
      const amberStrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, aOpenH - 0.2, 0.60), this.sharedMats.brushedAmber);
      amberStrip.position.set(sgn * (PORTAL_CONFIG.armoryDoorHalfW - 0.02), aOpenH * 0.5, 0);
      armoryDoorGrp.add(amberStrip);
    }
    const lintelBeam = new THREE.Mesh(
      new THREE.BoxGeometry((PORTAL_CONFIG.armoryDoorHalfW + 0.44) * 2, 0.54, 0.66),
      this.sharedMats.anodizedFrame
    );
    lintelBeam.position.set(0, aOpenH + 0.27, 0);
    const shutterDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, PORTAL_CONFIG.armoryDoorHalfW * 2 + 0.1, 18),
      this.sharedMats.darkSteel
    );
    shutterDrum.rotation.z = Math.PI * 0.5;
    shutterDrum.position.set(0, aOpenH + 0.32, 0.26);
    const threshPlate = new THREE.Mesh(
      new THREE.BoxGeometry(PORTAL_CONFIG.armoryDoorHalfW * 2 + 0.2, 0.018, 0.52),
      this.sharedMats.titaniumRail
    );
    threshPlate.position.set(0, 0.009, 0);
    armoryDoorGrp.add(lintelBeam, shutterDrum, threshPlate);
    this.hallGroup.add(armoryDoorGrp);

    // Carved +Z Downrange Wall flanking & crowning the Armored Firing-Bay Portal opening
    const pMinX = -PORTAL_CONFIG.openHalfW;
    const pMaxX = PORTAL_CONFIG.openHalfW;
    const pOpenH = PORTAL_CONFIG.openH;
    const westFlankW = pMinX - HALL_BOUNDS.minX; // 9.80m
    const eastFlankW = HALL_BOUNDS.maxX - pMaxX; // 21.80m
    const headerH = H - pOpenH;                  // 3.04m
    addWall('ObsidianHall_Wall_PortalWest', westFlankW, H, (HALL_BOUNDS.minX + pMinX) * 0.5, H * 0.5, wallZMax, Math.PI, 1.8, 1.8);
    addWall('ObsidianHall_Wall_PortalEast', eastFlankW, H, (pMaxX + HALL_BOUNDS.maxX) * 0.5, H * 0.5, wallZMax, Math.PI, 4.0, 1.8);
    addWall('ObsidianHall_Wall_PortalHeader', pMaxX - pMinX, headerH, 0.0, pOpenH + headerH * 0.5, wallZMax, Math.PI, 2.3, 0.65);

    addWall('ObsidianHall_Wall_West', D, H, HALL_BOUNDS.minX, H * 0.5, cz, Math.PI * 0.5, 7, 1.8);
    addWall('ObsidianHall_Wall_East', D, H, HALL_BOUNDS.maxX, H * 0.5, cz, -Math.PI * 0.5, 7, 1.8);

    // Ceiling Roof Deck (terminates cleanly at wallZMax = 18.20m so desert sky is 100% open outside the portal)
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
    addFloorRail(1.80, -14.0, 17.8, 0.09, this.sharedMats.titaniumRail);
    addFloorRail(1.92, -14.0, 17.8, 0.03, this.sharedMats.brushedAmber, 0.006);
    addFloorRail(5.80, -14.0, 17.8, 0.09, this.sharedMats.titaniumRail);
    addFloorRail(5.68, -14.0, 17.8, 0.03, this.sharedMats.brushedAmber, 0.006);

    // West Proving Spine axis rail (X=0.0) & East Manufacturing Spine datum borders (X=+7.5)
    addFloorRail(0.0, -12.0, 17.8, 0.07, this.sharedMats.titaniumRail);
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

    // Rear Monolith Pylons framing the Armory Walk-In Vestibule at Z = -16.4m (X = +/-3.85m keeps 5.4m doorway 100% clear!)
    for (const [pz, pName] of [[-16.4, 'ObsidianHall_NorthRearMonolith']]) {
      const mono = new THREE.Group();
      mono.name = pName;
      mono.position.set(0.0, 0, pz);
      for (const sx of [-3.85, 3.85]) {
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
      // -Z Armory Wall flanking the open 5.4m doorway (X = -2.70 .. +2.70)
      { minX: -16.5, maxX: -2.65, minZ: -18.35, maxZ: -17.65, tag: 'armory_wall_west' },
      { minX: 2.65, maxX: 28.5, minZ: -18.35, maxZ: -17.65, tag: 'armory_wall_east' },
      // +Z Blast Door Wall flanking the 12.4m portal opening (X = -6.20 .. +6.20)
      { minX: -16.5, maxX: -5.95, minZ: 17.85, maxZ: 18.55, tag: 'portal_wall_west' },
      { minX: 5.95, maxX: 28.5, minZ: 17.85, maxZ: 18.55, tag: 'portal_wall_east' },
      // Parking Lot Range Check-In Cabin & Parked 4x4 Pickup footprints
      { minX: -10.8, maxX: -4.4, minZ: -26.8, maxZ: -20.8, tag: 'lot_range_cabin' },
      { minX: 3.2, maxX: 6.8, minZ: -26.8, maxZ: -21.2, tag: 'lot_range_pickup' },
    ];
  }

  resolveCollisionXZ(x, z, radius = 0.28) {
    let cx = THREE.MathUtils.clamp(x, HALL_BOUNDS.camMinX, HALL_BOUNDS.camMaxX);
    let cz = THREE.MathUtils.clamp(z, HALL_BOUNDS.camMinZ, HALL_BOUNDS.camMaxZ);

    // Prevent walking through closed Bay 02 Blast Door
    if (!this.portal?.isOpen?.() && cz > 17.60 && cz < 18.80) {
      cz = 17.60;
    }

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
          // Note: glbRoot is NEVER added to this.scene - all legacy architecture/clutter is discarded.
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
        hemiSky: 0xdbe8ff, hemiGnd: 0x1e2636, hemiInt: 0.56,
        keyCol: 0xfff1dc, keyInt: 1.48, westShadowInt: 1.32,
        eastCol: 0x9ec5ff, eastInt: 1.05,
        westFillInt: 0.82, westBounceInt: 1.55,
        spotInt: 2.35, eastPtInt: 0.68, aisleNInt: 0.70, aisleSInt: 0.78,
        envInt: 1.18, exposure: 1.06, coveEmit: 0.88, bgHex: 0x070a10, fogD: 0.0085,
      },
      {
        hemiSky: 0xf4f8ff, hemiGnd: 0x8ea0ba, hemiInt: 1.45,
        keyCol: 0xfff5e6, keyInt: 1.35, westShadowInt: 1.10,
        eastCol: 0xe6f1ff, eastInt: 1.25,
        westFillInt: 1.15, westBounceInt: 1.65,
        spotInt: 2.15, eastPtInt: 1.15, aisleNInt: 1.60, aisleSInt: 1.55,
        envInt: 1.15, exposure: 1.08, coveEmit: 1.15, bgHex: 0x111620, fogD: 0.0050,
      },
      {
        hemiSky: 0xf8fbff, hemiGnd: 0x7e8fa8, hemiInt: 1.95,
        keyCol: 0xffffff, keyInt: 1.50, westShadowInt: 1.20,
        eastCol: 0xf0f6ff, eastInt: 1.55,
        westFillInt: 1.35, westBounceInt: 1.80,
        spotInt: 2.65, eastPtInt: 1.45, aisleNInt: 1.95, aisleSInt: 1.85,
        envInt: 1.22, exposure: 1.12, coveEmit: 1.30, bgHex: 0x181e28, fogD: 0.0034,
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
      splatCount: this.splatBackdrop?.splatCount || 0,
      splatLoaded: Boolean(this.splatBackdrop?.loaded),
      pbrLotAndRangeLoaded: Boolean(this._pbrV3Loaded),
      currentZone: this.portal?.getCurrentZone?.() || 'bay_vise',
    };
  }

  // ===========================================================================
  // SECTION C: OUTDOOR RANGE WALL-DROP REVEAL & GOLDEN-HOUR DESERT RANGE
  // ===========================================================================
  _buildDesertRangeEnvironment() {
    this._rangeDoorProgress = 0.0;
    this._rangeDoorTarget = 0.0;
    this._windFlags = [];
    this._kitWindPennants = [];
    this._dailyWindMph = null;
    this._ambientWindNodes = null;
    this._nextBirdChirpAt = 3.5;
    this._nextRopeTapAt = 2.2;

    const grp = new THREE.Group();
    grp.name = 'DesertRange_Environment';
    grp.visible = false;

    // Deterministic fast hash for rich procedural PBR textures
    const hash2 = (x, y) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    // Reusable soft radial ground contact-shadow texture (eliminates "floating CG object" look!)
    const aoC = document.createElement('canvas');
    aoC.width = 128; aoC.height = 128;
    const aog = aoC.getContext('2d');
    const aoGrad = aog.createRadialGradient(64, 64, 6, 64, 64, 62);
    aoGrad.addColorStop(0.0, 'rgba(18, 12, 6, 0.58)');
    aoGrad.addColorStop(0.55, 'rgba(28, 19, 10, 0.28)');
    aoGrad.addColorStop(1.0, 'rgba(28, 19, 10, 0.0)');
    aog.fillStyle = aoGrad;
    aog.fillRect(0, 0, 128, 128);
    const aoShadowTex = new THREE.CanvasTexture(aoC);
    const makeGroundShadow = (w, d, opacity = 0.65) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ map: aoShadowTex, transparent: true, opacity, depthWrite: false, fog: false })
      );
      m.rotation.x = -Math.PI * 0.5;
      m.position.y = 0.012;
      return m;
    };

    // 1. Photorealistic Sonoran Desert Sky Vault (2048x1024 multi-layer atmospheric scattering + lit clouds)
    const skyC = document.createElement('canvas');
    skyC.width = 2048;
    skyC.height = 1024;
    const sg = skyC.getContext('2d');
    const skyGrad = sg.createLinearGradient(0, 0, 0, 1024);
    skyGrad.addColorStop(0.00, '#0b2248');
    skyGrad.addColorStop(0.18, '#174680');
    skyGrad.addColorStop(0.34, '#3672ad');
    skyGrad.addColorStop(0.45, '#7ba8cc');
    skyGrad.addColorStop(0.492, '#dfbe99');
    skyGrad.addColorStop(0.515, '#cfa378');
    skyGrad.addColorStop(0.58, '#a67f58');
    skyGrad.addColorStop(1.00, '#785a3c');
    sg.fillStyle = skyGrad;
    sg.fillRect(0, 0, 2048, 1024);

    // Warm golden-hour solar aureole in southwest sky
    const sunG = sg.createRadialGradient(660, 442, 8, 660, 442, 360);
    sunG.addColorStop(0.00, 'rgba(255, 252, 240, 0.96)');
    sunG.addColorStop(0.12, 'rgba(255, 236, 192, 0.65)');
    sunG.addColorStop(0.42, 'rgba(246, 200, 140, 0.24)');
    sunG.addColorStop(1.00, 'rgba(246, 200, 140, 0)');
    sg.fillStyle = sunG;
    sg.fillRect(240, 80, 840, 520);

    // Sunlit high-altitude Sonoran altocumulus & wind-sheared cirrus streaks
    for (let i = 0; i < 68; i++) {
      const cx = (hash2(i, 1.3) * 1980) + 30;
      const cy = 210 + hash2(i, 4.7) * 235;
      const rx = 55 + hash2(i, 8.2) * 145;
      const ry = 5 + hash2(i, 2.9) * 14;
      // Warm sunlit cloud top
      const cg = sg.createRadialGradient(cx, cy - ry * 0.3, 2, cx, cy, rx);
      cg.addColorStop(0, `rgba(255, 247, 234, ${(0.14 + hash2(i, 6.1) * 0.16).toFixed(3)})`);
      cg.addColorStop(0.55, `rgba(235, 214, 194, ${(0.07 + hash2(i, 9.4) * 0.08).toFixed(3)})`);
      cg.addColorStop(1, 'rgba(220, 198, 178, 0)');
      sg.save();
      sg.translate(cx, cy);
      sg.scale(1.0, ry / rx);
      sg.beginPath();
      sg.arc(0, 0, rx, 0, Math.PI * 2);
      sg.restore();
      sg.fillStyle = cg;
      sg.fillRect(cx - rx, cy - ry * 2, rx * 2, ry * 4);
    }

    const skyTex = new THREE.CanvasTexture(skyC);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyVault = new THREE.Mesh(
      new THREE.SphereGeometry(242, 48, 28),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    skyVault.name = 'DesertRange_SkyVault';
    skyVault.position.set(0, 0, 58);
    skyVault.renderOrder = -2;
    grp.add(skyVault);

    // 2. High-Detail Decomposed-Granite / Caliche Range Floor (1024x1024 Albedo + Bump Map)
    const gndC = document.createElement('canvas');
    gndC.width = 1024; gndC.height = 1024;
    const gg = gndC.getContext('2d');
    const gndBC = document.createElement('canvas');
    gndBC.width = 512; gndBC.height = 512;
    const gbg = gndBC.getContext('2d');

    gg.fillStyle = '#b6946e';
    gg.fillRect(0, 0, 1024, 1024);
    gbg.fillStyle = '#808080';
    gbg.fillRect(0, 0, 512, 512);

    // Natural blotchy caliche mineral patches & compacted range-road tracks
    for (let i = 0; i < 240; i++) {
      const px = hash2(i, 11.1) * 1024;
      const py = hash2(i, 23.7) * 1024;
      const pr = 28 + hash2(i, 31.4) * 95;
      const pg = gg.createRadialGradient(px, py, 2, px, py, pr);
      const warm = i % 3 === 0 ? 'rgba(148, 108, 70, 0.20)' : (i % 3 === 1 ? 'rgba(208, 184, 148, 0.18)' : 'rgba(118, 116, 76, 0.14)');
      pg.addColorStop(0, warm);
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      gg.fillStyle = pg;
      gg.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }
    // Subtle vehicle/range-cart tire ruts running downrange
    gg.fillStyle = 'rgba(92, 68, 45, 0.14)';
    gg.fillRect(436, 0, 22, 1024);
    gg.fillRect(566, 0, 22, 1024);

    // Dense crushed-granite pebbles, quartz grit & bump relief
    for (let i = 0; i < 18000; i++) {
      const x = hash2(i, 1.7) * 1024;
      const y = hash2(i, 5.3) * 1024;
      const sz = 1 + (i % 3);
      const r = hash2(i, 9.1);
      gg.fillStyle = r < 0.34 ? 'rgba(84, 62, 41, 0.38)' : (r < 0.72 ? 'rgba(226, 206, 176, 0.34)' : 'rgba(142, 98, 66, 0.28)');
      gg.fillRect(x, y, sz, sz);
      if (i < 9000) {
        gbg.fillStyle = r < 0.5 ? 'rgba(42,42,42,0.55)' : 'rgba(225,225,225,0.55)';
        gbg.fillRect(x * 0.5, y * 0.5, Math.max(1, sz * 0.7), Math.max(1, sz * 0.7));
      }
    }

    const gndTex = new THREE.CanvasTexture(gndC);
    gndTex.colorSpace = THREE.SRGBColorSpace;
    gndTex.wrapS = THREE.RepeatWrapping;
    gndTex.wrapT = THREE.RepeatWrapping;
    gndTex.repeat.set(20, 20);
    gndTex.anisotropy = 8;

    const gndBump = new THREE.CanvasTexture(gndBC);
    gndBump.wrapS = THREE.RepeatWrapping;
    gndBump.wrapT = THREE.RepeatWrapping;
    gndBump.repeat.set(20, 20);

    const desertGround = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 250),
      new THREE.MeshStandardMaterial({
        map: gndTex,
        bumpMap: gndBump,
        bumpScale: 0.09,
        roughness: 0.94,
        metalness: 0.02,
        fog: false,
      })
    );
    desertGround.name = 'DesertRange_Ground';
    desertGround.rotation.x = -Math.PI * 0.5;
    desertGround.position.set(0, -0.02, 134);
    grp.add(desertGround);

    // Seamless Caliche Gravel Transition Apron bridging concrete firing pad (z~19.35) cleanly over hall floor (y=0, z<=34)
    const apronTex = gndTex.clone();
    apronTex.needsUpdate = true;
    apronTex.repeat.set(3.2, 1.35);
    const apronBump = gndBump.clone();
    apronBump.needsUpdate = true;
    apronBump.repeat.set(3.2, 1.35);
    const desertApron = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 16.5),
      new THREE.MeshStandardMaterial({
        map: apronTex,
        bumpMap: apronBump,
        bumpScale: 0.08,
        roughness: 0.94,
        metalness: 0.02,
        fog: false,
      })
    );
    desertApron.name = 'DesertRange_CalicheApron';
    desertApron.rotation.x = -Math.PI * 0.5;
    desertApron.position.set(0, 0.005, 26.8);
    grp.add(desertApron);

    // Brushed Concrete Firing-Line Pad + Red Safety Stripe + Scattered Spent .223 Brass + Ammo Cans
    const padC = document.createElement('canvas');
    padC.width = 1024; padC.height = 512;
    const pcg = padC.getContext('2d');
    pcg.fillStyle = '#9a958b';
    pcg.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 9000; i++) {
      const x = hash2(i, 3.1) * 1024, y = hash2(i, 7.9) * 512;
      pcg.fillStyle = i % 2 === 0 ? 'rgba(62,58,52,0.22)' : 'rgba(218,213,202,0.20)';
      pcg.fillRect(x, y, 2, 2);
    }
    // Concrete expansion joints
    pcg.strokeStyle = 'rgba(42, 38, 34, 0.55)';
    pcg.lineWidth = 3;
    for (let x = 128; x < 1024; x += 128) { pcg.beginPath(); pcg.moveTo(x, 0); pcg.lineTo(x, 512); pcg.stroke(); }
    pcg.beginPath(); pcg.moveTo(0, 256); pcg.lineTo(1024, 256); pcg.stroke();
    // Weathered painted red FIRING LINE safety stripe along downrange edge
    pcg.fillStyle = 'rgba(185, 38, 32, 0.82)';
    pcg.fillRect(0, 452, 1024, 24);
    pcg.fillStyle = 'rgba(234, 179, 8, 0.78)';
    pcg.fillRect(0, 442, 1024, 6);
    const padTex = new THREE.CanvasTexture(padC);
    padTex.colorSpace = THREE.SRGBColorSpace;
    padTex.wrapS = THREE.RepeatWrapping;
    padTex.wrapT = THREE.ClampToEdgeWrapping;
    padTex.repeat.set(4, 1);

    const firingPad = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 7.5),
      new THREE.MeshStandardMaterial({ map: padTex, bumpMap: gndBump, bumpScale: 0.03, roughness: 0.88, metalness: 0.04, fog: false })
    );
    firingPad.name = 'DesertRange_FiringGrass';
    firingPad.rotation.x = -Math.PI * 0.5;
    firingPad.position.set(0, 0.008, 21.95);
    grp.add(firingPad);

    // Firing-line steel M2A1 5.56mm ammo cans, wooden range crate & glinting spent brass casings
    const odCanMat = new THREE.MeshStandardMaterial({ color: 0x3b492e, roughness: 0.52, metalness: 0.42, fog: false });
    const crateWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c5e3c, roughness: 0.86, metalness: 0.04, fog: false });
    const spentBrassMat = new THREE.MeshStandardMaterial({ color: 0xd4a12a, roughness: 0.28, metalness: 0.86, fog: false });
    const linePropsGrp = new THREE.Group();
    linePropsGrp.name = 'DesertRange_FiringLineProps';
    for (const [cx, cz, ry] of [[2.85, 20.6, 0.24], [3.18, 20.4, -0.12], [-3.25, 20.8, 0.42]]) {
      const can = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.18, 0.28), odCanMat);
      can.position.set(cx, 0.09, cz);
      can.rotation.y = ry;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.032, 0.292), odCanMat);
      lid.position.y = 0.082;
      can.add(lid);
      const shd = makeGroundShadow(0.42, 0.52, 0.55);
      shd.position.set(cx, 0.012, cz);
      linePropsGrp.add(can, shd);
    }
    const ammoCrate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.42), crateWoodMat);
    ammoCrate.position.set(4.15, 0.14, 21.0);
    ammoCrate.rotation.y = -0.28;
    const crateShd = makeGroundShadow(0.95, 0.68, 0.6);
    crateShd.position.set(4.15, 0.012, 21.0);
    linePropsGrp.add(ammoCrate, crateShd);

    const caseGeo = new THREE.CylinderGeometry(0.006, 0.0065, 0.045, 6);
    caseGeo.rotateZ(Math.PI * 0.5);
    for (let i = 0; i < 34; i++) {
      const bc = new THREE.Mesh(caseGeo, spentBrassMat);
      bc.position.set(-1.6 + hash2(i, 14.2) * 4.4, 0.014, 18.8 + hash2(i, 19.8) * 3.8);
      bc.rotation.y = hash2(i, 27.3) * Math.PI * 2;
      linePropsGrp.add(bc);
    }
    grp.add(linePropsGrp);

    const makeLaneBoard = (numTxt, xPos) => {
      const bc = document.createElement('canvas');
      bc.width = 256; bc.height = 128;
      const bg = bc.getContext('2d');
      bg.fillStyle = '#e8e4da';
      bg.fillRect(0, 0, 256, 128);
      // Sun-weathered grime & bolt heads
      for (let i = 0; i < 450; i++) {
        bg.fillStyle = 'rgba(92,78,60,0.12)';
        bg.fillRect(hash2(i, 2.1) * 256, hash2(i, 8.4) * 128, 3, 2);
      }
      bg.strokeStyle = '#1e293b';
      bg.lineWidth = 8;
      bg.strokeRect(5, 5, 246, 118);
      bg.fillStyle = '#0f172a';
      bg.font = '900 26px ui-monospace, Menlo, monospace';
      bg.textAlign = 'center';
      bg.fillText('FIRING POINT', 128, 42);
      bg.fillStyle = numTxt === 'LANE 04' ? '#991b1b' : '#1e293b';
      bg.font = '900 48px ui-monospace, Menlo, monospace';
      bg.fillText(numTxt, 128, 96);
      const bTex = new THREE.CanvasTexture(bc);
      bTex.colorSpace = THREE.SRGBColorSpace;
      const bGrp = new THREE.Group();
      bGrp.name = `DesertRange_LaneBoard_${numTxt.replace(/\s+/g, '')}`;
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.46, 0.045),
        new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.72, metalness: 0.08, fog: false })
      );
      signMesh.position.y = 0.84;
      const postMat = new THREE.MeshStandardMaterial({ color: 0x4b3826, roughness: 0.90, fog: false });
      for (const lx of [-0.34, 0.34]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.90, 0.065), postMat);
        p.position.set(lx, 0.45, 0.03);
        bGrp.add(p);
      }
      bGrp.add(signMesh, makeGroundShadow(1.2, 0.55, 0.55));
      bGrp.position.set(xPos, 0, 20.8);
      return bGrp;
    };
    grp.add(makeLaneBoard('LANE 03', 5.2), makeLaneBoard('LANE 04', -2.3), makeLaneBoard('LANE 05', -8.0));

    // 3. Stratified Sonoran / Sedona Sandstone & Basalt Mountain Ridges with Aerial Perspective
    const makeRockRidgeMaterial = (baseRgb, hazeRgb, hazeAmt, seed) => {
      const rc = document.createElement('canvas');
      rc.width = 1024; rc.height = 512;
      const rg = rc.getContext('2d');
      const rbc = document.createElement('canvas');
      rbc.width = 512; rbc.height = 256;
      const rbg = rbc.getContext('2d');
      rbg.fillStyle = '#808080';
      rbg.fillRect(0, 0, 512, 256);

      // Vertical gradient from sunlit cliff top to dusty valley talus skirt at bottom
      for (let y = 0; y < 512; y++) {
        const v = y / 512;
        // Geological horizontal sandstone/limestone strata bands
        const strata = Math.sin(y * 0.19 + seed) * 14 + Math.sin(y * 0.53 + seed * 2.1) * 8 + (hash2(y, seed) - 0.5) * 12;
        const baseMix = Math.pow(v, 1.65) * 0.48; // valley dust blend near base
        let r = baseRgb[0] + strata + (186 - baseRgb[0]) * baseMix;
        let g = baseRgb[1] + strata * 0.78 + (150 - baseRgb[1]) * baseMix;
        let b = baseRgb[2] + strata * 0.62 + (112 - baseRgb[2]) * baseMix;
        // Aerial perspective atmospheric scatter
        r = r * (1 - hazeAmt) + hazeRgb[0] * hazeAmt;
        g = g * (1 - hazeAmt) + hazeRgb[1] * hazeAmt;
        b = b * (1 - hazeAmt) + hazeRgb[2] * hazeAmt;
        rg.fillStyle = `rgb(${Math.round(Math.max(0, Math.min(255, r)))},${Math.round(Math.max(0, Math.min(255, g)))},${Math.round(Math.max(0, Math.min(255, b)))})`;
        rg.fillRect(0, y, 1024, 1);
      }
      // Vertical canyon erosion couloirs, dark desert varnish & sunlit talus chutes
      for (let i = 0; i < 620; i++) {
        const x = hash2(i, seed + 3.3) * 1024;
        const y0 = hash2(i, seed + 7.1) * 420;
        const h = 35 + hash2(i, seed + 9.8) * 140;
        const w = 2 + hash2(i, seed + 12.4) * 9;
        rg.fillStyle = i % 3 === 0 ? `rgba(38, 34, 44, ${(0.18 * (1 - hazeAmt * 0.5)).toFixed(3)})` : `rgba(232, 198, 158, ${(0.14 * (1 - hazeAmt * 0.4)).toFixed(3)})`;
        rg.beginPath();
        rg.moveTo(x, y0);
        rg.lineTo(x - w * 1.8, y0 + h);
        rg.lineTo(x + w * 1.8, y0 + h);
        rg.closePath();
        rg.fill();

        rbg.fillStyle = i % 2 === 0 ? 'rgba(35,35,35,0.45)' : 'rgba(225,225,225,0.45)';
        rbg.fillRect(x * 0.5, y0 * 0.5, Math.max(1, w * 0.6), h * 0.45);
      }

      const tex = new THREE.CanvasTexture(rc);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.set(3, 1);
      const bTex = new THREE.CanvasTexture(rbc);
      bTex.wrapS = THREE.RepeatWrapping;
      bTex.repeat.set(3, 1);
      return new THREE.MeshStandardMaterial({
        map: tex,
        bumpMap: bTex,
        bumpScale: 0.65,
        roughness: 0.95,
        metalness: 0.02,
        side: THREE.DoubleSide,
        fog: false,
      });
    };

    const buildMountainRidge = (name, zPos, spanX, maxH, mat, seedOff) => {
      const segsX = 160;
      const segsY = 14;
      const geo = new THREE.PlaneGeometry(spanX, maxH, segsX, segsY);
      const pos = geo.attributes.position;
      const crestH = new Float32Array(segsX + 1);
      for (let ix = 0; ix <= segsX; ix++) {
        const u = (ix / segsX) - 0.5;
        const edgeFade = Math.max(0.16, 1.0 - Math.pow(Math.abs(u * 1.82), 2.5));
        // Flat-topped Arizona buttes/mesas mixed with eroded desert peaks
        const rawMesa = Math.abs(Math.sin(ix * 0.075 + seedOff)) * 0.62 + Math.abs(Math.cos(ix * 0.038 + seedOff * 1.7)) * 0.48;
        const plateau = Math.min(0.76, rawMesa); // flattens top into realistic mesa tablelands!
        const crags = 0.075 * Math.sin(ix * 0.34 + seedOff) + 0.035 * Math.cos(ix * 0.89 + seedOff * 2.3);
        crestH[ix] = Math.max(0.10, (plateau + crags) * edgeFade) * maxH;
      }
      for (let iy = 0; iy <= segsY; iy++) {
        const vFrac = 1.0 - (iy / segsY); // 1.0 at crest -> 0.0 at valley floor
        for (let ix = 0; ix <= segsX; ix++) {
          const idx = iy * (segsX + 1) + ix;
          const hHere = crestH[ix] * vFrac - maxH * 0.5 - (1.0 - vFrac) * 0.8;
          // Talus apron flares forward toward the shooter near the base + canyon gullies carve inward
          const gullyZ = Math.sin(ix * 0.24 + iy * 0.35 + seedOff) * 3.8 * (1.0 - vFrac * 0.4)
            + Math.pow(1.0 - vFrac, 1.8) * 9.5;
          pos.setY(idx, hHere);
          pos.setZ(idx, gullyZ);
        }
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.position.set(0, maxH * 0.5, zPos);
      return mesh;
    };

    grp.add(
      buildMountainRidge('DesertRange_MountainsFar',  214, 380, 34, makeRockRidgeMaterial([104, 88, 108], [188, 168, 156], 0.54, 1.4), 1.4),
      buildMountainRidge('DesertRange_MountainsMid',  190, 340, 22, makeRockRidgeMaterial([138, 94, 72],  [192, 162, 136], 0.32, 2.7), 2.7),
      buildMountainRidge('DesertRange_MountainsNear', 168, 300, 13, makeRockRidgeMaterial([152, 106, 74], [186, 152, 118], 0.14, 4.1), 4.1)
    );

    // 4. Photorealistic Bulldozed Earthen Impact Berms + Stacked Creosote Railroad-Tie Pit Walls
    const bermC = document.createElement('canvas');
    bermC.width = 512; bermC.height = 512;
    const bmg = bermC.getContext('2d');
    const bermBC = document.createElement('canvas');
    bermBC.width = 512; bermBC.height = 512;
    const bmbg = bermBC.getContext('2d');
    bmg.fillStyle = '#8b6846';
    bmg.fillRect(0, 0, 512, 512);
    bmbg.fillStyle = '#808080';
    bmbg.fillRect(0, 0, 512, 512);
    // Horizontal bulldozer grader striations & vertical rain-wash rills
    for (let y = 0; y < 512; y += 3) {
      const s = (hash2(y, 4.4) - 0.5) * 24;
      bmg.fillStyle = s > 0 ? `rgba(214,182,142,${(s / 130).toFixed(3)})` : `rgba(54,38,22,${(-s / 110).toFixed(3)})`;
      bmg.fillRect(0, y, 512, 2);
      bmbg.fillStyle = s > 0 ? 'rgba(210,210,210,0.35)' : 'rgba(50,50,50,0.35)';
      bmbg.fillRect(0, y, 512, 2);
    }
    for (let x = 0; x < 512; x += 6) {
      if (hash2(x, 9.2) > 0.55) {
        bmg.fillStyle = 'rgba(52, 36, 22, 0.16)';
        bmg.fillRect(x, 80, 2, 432);
        bmbg.fillStyle = 'rgba(35, 35, 35, 0.42)';
        bmbg.fillRect(x, 80, 2, 432);
      }
    }
    for (let i = 0; i < 6500; i++) {
      const x = hash2(i, 6.2) * 512, y = hash2(i, 12.9) * 512;
      bmg.fillStyle = i % 2 === 0 ? 'rgba(58,42,26,0.34)' : 'rgba(216,188,150,0.28)';
      bmg.fillRect(x, y, 2, 2);
    }
    const bermTex = new THREE.CanvasTexture(bermC);
    bermTex.colorSpace = THREE.SRGBColorSpace;
    bermTex.wrapS = THREE.RepeatWrapping;
    bermTex.wrapT = THREE.RepeatWrapping;
    const bermBump = new THREE.CanvasTexture(bermBC);
    bermBump.wrapS = THREE.RepeatWrapping;
    bermBump.wrapT = THREE.RepeatWrapping;

    // High-frequency tiled Sonoran caliche/gravel normalMap + roughnessMap (14x14 repeat) for 4x/6x magnified berm clarity
    const calSize = 256;
    const calH = new Float32Array(calSize * calSize);
    for (let cy = 0; cy < calSize; cy++) {
      for (let cx = 0; cx < calSize; cx++) {
        const g1 = hash2(cx * 0.5, cy * 0.5);
        const g2 = hash2(Math.floor(cx * 0.25) + 17, Math.floor(cy * 0.25) + 31);
        const pebble = Math.pow(hash2(cx + 91, cy + 47), 3.0) * 0.65;
        calH[cy * calSize + cx] = g1 * 0.35 + g2 * 0.40 + pebble;
      }
    }
    const normData = new Uint8Array(calSize * calSize * 4);
    const roughData = new Uint8Array(calSize * calSize * 4);
    for (let cy = 0; cy < calSize; cy++) {
      const ym = ((cy - 1 + calSize) % calSize) * calSize;
      const yp = ((cy + 1) % calSize) * calSize;
      const yc = cy * calSize;
      for (let cx = 0; cx < calSize; cx++) {
        const xm = (cx - 1 + calSize) % calSize;
        const xp = (cx + 1) % calSize;
        const dx = (calH[yc + xp] - calH[yc + xm]) * 2.6;
        const dy = (calH[yp + cx] - calH[ym + cx]) * 2.6;
        const invL = 1.0 / Math.hypot(dx, dy, 1.0);
        const idx4 = (yc + cx) * 4;
        normData[idx4] = Math.round((-dx * invL * 0.5 + 0.5) * 255);
        normData[idx4 + 1] = Math.round((-dy * invL * 0.5 + 0.5) * 255);
        normData[idx4 + 2] = Math.round((invL * 0.5 + 0.5) * 255);
        normData[idx4 + 3] = 255;
        const rv = Math.max(198, Math.min(252, Math.round(206 + calH[yc + cx] * 42)));
        roughData[idx4] = rv;
        roughData[idx4 + 1] = rv;
        roughData[idx4 + 2] = rv;
        roughData[idx4 + 3] = 255;
      }
    }
    const calicheNormalMap = new THREE.DataTexture(normData, calSize, calSize, THREE.RGBAFormat);
    calicheNormalMap.wrapS = THREE.RepeatWrapping;
    calicheNormalMap.wrapT = THREE.RepeatWrapping;
    calicheNormalMap.magFilter = THREE.LinearFilter;
    calicheNormalMap.minFilter = THREE.LinearMipmapLinearFilter;
    calicheNormalMap.generateMipmaps = true;
    calicheNormalMap.anisotropy = 8;
    calicheNormalMap.repeat.set(14, 14);
    calicheNormalMap.needsUpdate = true;

    const calicheRoughMap = new THREE.DataTexture(roughData, calSize, calSize, THREE.RGBAFormat);
    calicheRoughMap.wrapS = THREE.RepeatWrapping;
    calicheRoughMap.wrapT = THREE.RepeatWrapping;
    calicheRoughMap.magFilter = THREE.LinearFilter;
    calicheRoughMap.minFilter = THREE.LinearMipmapLinearFilter;
    calicheRoughMap.generateMipmaps = true;
    calicheRoughMap.anisotropy = 8;
    calicheRoughMap.repeat.set(14, 14);
    calicheRoughMap.needsUpdate = true;

    this._calicheNormalMap = calicheNormalMap;
    this._calicheRoughMap = calicheRoughMap;

    const timberMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, bumpMap: bermBump, bumpScale: 0.05, roughness: 0.93, fog: false });
    const iBeamMat = new THREE.MeshStandardMaterial({ color: 0x4a3b31, roughness: 0.62, metalness: 0.68, fog: false });
    const impactSandMat = new THREE.MeshStandardMaterial({ map: gndTex, color: 0xcbb089, roughness: 0.96, fog: false });

    const addBerm = (name, x, z, width, height, depth, impactOffsetX = 0) => {
      const bGrp = new THREE.Group();
      bGrp.name = name;
      // Subdivided sloped trapezoidal earthen mound with proper world-scaled UVs!
      const segW = Math.max(12, Math.round(width * 1.5));
      const segZ = 10;
      const mGeo = new THREE.PlaneGeometry(width, depth, segW, segZ);
      mGeo.rotateX(-Math.PI * 0.5);
      const mp = mGeo.attributes.position;
      const muv = mGeo.attributes.uv;
      for (let i = 0; i < mp.count; i++) {
        const vx = mp.getX(i);
        const vz = mp.getZ(i);
        const nx = Math.abs(vx) / (width * 0.5);
        const nz = Math.abs(vz) / (depth * 0.5);
        // Flat bulldozer top crest tapering cleanly down natural 2.2:1 front/back & end slopes
        const profZ = THREE.MathUtils.clamp((1.0 - nz) / 0.78, 0, 1);
        const profX = THREE.MathUtils.clamp((1.0 - nx) / Math.min(0.55, (depth * 0.95) / width), 0, 1);
        const smooth = Math.sin(Math.min(profZ, profX) * Math.PI * 0.5);
        const micro = (hash2(Math.round(vx * 3), Math.round(vz * 3)) - 0.5) * 0.14 * smooth;
        const hy = Math.max(0, smooth * height + micro);
        mp.setY(i, hy);
        // Arc-length UV along slope (vz + hy) eliminates vertical UV stripe stretching on steep berm faces!
        muv.setXY(i, vx * 0.34, (vz + hy * 0.95) * 0.34);
      }
      mGeo.computeVertexNormals();
      const bMat = new THREE.MeshStandardMaterial({
        map: bermTex,
        normalMap: calicheNormalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: calicheRoughMap,
        bumpMap: bermBump,
        bumpScale: 0.14,
        roughness: 0.94,
        metalness: 0.02,
        fog: false,
      });
      const mound = new THREE.Mesh(mGeo, bMat);
      bGrp.add(mound);

      // Stacked creosote railroad-tie retaining wall + steel H-piles clearly exposed along front toe of berm
      const wallW = width * 0.84;
      const wallZ = -depth * 0.51;
      for (let row = 0; row < 4; row++) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(wallW, 0.16, 0.22), timberMat);
        tie.position.set(0, 0.09 + row * 0.165, wallZ + row * 0.035);
        bGrp.add(tie);
      }
      const postSpacing = Math.max(1.8, Math.min(3.2, wallW / 4));
      for (let px = -wallW * 0.46; px <= wallW * 0.46 + 0.05; px += postSpacing) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.14), iBeamMat);
        post.position.set(px, 0.41, wallZ - 0.07);
        bGrp.add(post);
      }

      // Lighter churned-sand bullet-impact pocket on the front face right behind the target!
      const pocket = new THREE.Mesh(new THREE.CircleGeometry(Math.min(2.0, width * 0.22), 16), impactSandMat);
      pocket.scale.set(1.3, 0.72, 1);
      pocket.position.set(impactOffsetX, height * 0.50, -depth * 0.29);
      pocket.rotation.x = -0.42;
      bGrp.add(pocket);

      const shd = makeGroundShadow(width * 1.15, depth * 1.25, 0.70);
      bGrp.add(shd);

      bGrp.position.set(x, 0, z);
      grp.add(bGrp);
    };
    addBerm('DesertRange_Berm25', 5.2, 43.2, 5.2, 3.45, 4.4, -1.3);
    addBerm('DesertRange_Berm100', 1.8, 64.5, 7.2, 3.80, 5.4, -1.8);
    addBerm('DesertRange_Berm300', -4.0, 141.0, 88.0, 4.25, 8.8, -8.2);

    // 5. Ribbed Sonoran Saguaro Cacti (Curved Tube Arms!) & Multi-Cluster Desert Creosote Scrub
    const cacBC = document.createElement('canvas');
    cacBC.width = 128; cacBC.height = 128;
    const cbg = cacBC.getContext('2d');
    for (let x = 0; x < 128; x++) {
      const rib = Math.floor(128 + 105 * Math.sin((x / 128) * Math.PI * 22));
      cbg.fillStyle = `rgb(${rib},${rib},${rib})`;
      cbg.fillRect(x, 0, 1, 128);
    }
    const cacBump = new THREE.CanvasTexture(cacBC);
    cacBump.wrapS = THREE.RepeatWrapping;
    const cactusMat = new THREE.MeshStandardMaterial({
      color: 0x455f3b,
      bumpMap: cacBump,
      bumpScale: 0.06,
      roughness: 0.82,
      metalness: 0.02,
      fog: false,
    });
    const scrubMat = new THREE.MeshStandardMaterial({
      color: 0x5f683f,
      bumpMap: gndBump,
      bumpScale: 0.08,
      roughness: 0.95,
      fog: false,
    });
    const dryGrassMat = new THREE.MeshStandardMaterial({ color: 0xa8925e, roughness: 0.96, fog: false });

    // Legacy procedural cylinder cacti disabled in V3 so only photoreal PBR props & Sonoran splats render outdoors.
    const saguaroCoords = [];
    saguaroCoords.forEach(([sx, sz], idx) => {
      const cGrp = new THREE.Group();
      cGrp.name = `DesertRange_Saguaro_${idx + 1}`;
      const h = 3.4 + (idx % 3) * 0.85;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, h, 16), cactusMat);
      trunk.position.y = h * 0.5;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), cactusMat);
      dome.position.y = h;
      cGrp.add(trunk, dome, makeGroundShadow(1.5, 1.5, 0.58));

      const addCurvedArm = (dir, yStart, reach, rise) => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(dir * 0.14, yStart, 0),
          new THREE.Vector3(dir * reach * 0.82, yStart + 0.04, 0),
          new THREE.Vector3(dir * reach, yStart + 0.36, 0),
          new THREE.Vector3(dir * reach * 0.96, yStart + rise, 0),
        ]);
        const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.135, 12, false), cactusMat);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), cactusMat);
        cap.position.set(dir * reach * 0.96, yStart + rise, 0);
        cGrp.add(arm, cap);
      };
      addCurvedArm(-1, h * 0.44, 0.56, h * 0.36);
      if (idx % 2 === 0) addCurvedArm(1, h * 0.54, 0.50, h * 0.30);
      cGrp.rotation.y = (idx * 0.85) % (Math.PI * 2);
      cGrp.position.set(sx, 0, sz);
      grp.add(cGrp);
    });

    // Disable legacy smooth green icosahedron scrub blobs so only real Sonoran instanced grass & PBR props render
    for (let i = 0; i < 0; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const bGrp = new THREE.Group();
      bGrp.name = `DesertRange_Scrub_${i + 1}`;
      const matHere = i % 3 === 0 ? dryGrassMat : scrubMat;
      for (let k = 0; k < 4; k++) {
        const lobe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32 + hash2(i, k) * 0.24, 1), matHere);
        lobe.scale.set(1.35, 0.58, 1.25);
        lobe.position.set((hash2(k, i) - 0.5) * 0.55, 0.18 + hash2(i, k + 3) * 0.08, (hash2(k + 7, i) - 0.5) * 0.55);
        bGrp.add(lobe);
      }
      bGrp.add(makeGroundShadow(1.4, 1.4, 0.48));
      bGrp.position.set(side * (10.5 + (i % 6) * 4.4), 0, 24 + i * 4.8);
      grp.add(bGrp);
    }

    // 6. Animated Weathered Nylon Range Wind Flags on Galvanized Steel Poles
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.78, fog: false });
    const flagCols = [0xc82828, 0xd95f18, 0xc82828];
    const flagSpecs = [
      { x: 6.4, z: 39.5, h: 4.5 },
      { x: 4.5, z: 59.5, h: 5.0 },
      { x: -16.8, z: 130.0, h: 5.6 },
    ];
    flagSpecs.forEach((fs, idx) => {
      const fGrp = new THREE.Group();
      fGrp.name = `DesertRange_WindFlag_${idx + 1}`;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, fs.h, 10), poleMat);
      pole.position.y = fs.h * 0.5;
      fGrp.add(pole, makeGroundShadow(0.75, 0.75, 0.45));
      const clothGeo = new THREE.PlaneGeometry(1.45, 0.50, 12, 3);
      clothGeo.translate(0.725, 0, 0);
      const clothMat = new THREE.MeshStandardMaterial({
        color: flagCols[idx],
        roughness: 0.82,
        metalness: 0.02,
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

    // 7. Crisp Raking Desert Sunlight + Sonoran Sky/Caliche Bounce Fill
    // Only enable dynamic outdoor shadow map on hardware GPU (avoids CPU stall on headless SwiftShader)
    let isSoftwareGl = false;
    try {
      const gl = this.renderer?.getContext?.();
      const dbgExt = gl?.getExtension?.('WEBGL_debug_renderer_info');
      const rName = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || '') : '';
      isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rName);
    } catch (_) {}

    this.desertSun = new THREE.DirectionalLight(0xffe8c2, 0.0);
    this.desertSun.name = 'DesertRange_SunLight';
    this.desertSun.position.set(-36, 28, 12);
    this.desertSun.target.position.set(0, 1.5, -4);
    if (!isSoftwareGl) {
      this.desertSun.castShadow = true;
      this.desertSun.shadow.mapSize.set(1024, 1024);
      this.desertSun.shadow.camera.near = 2.0;
      this.desertSun.shadow.camera.far = 145.0;
      this.desertSun.shadow.camera.left = -26.0;
      this.desertSun.shadow.camera.right = 26.0;
      this.desertSun.shadow.camera.top = 38.0;
      this.desertSun.shadow.camera.bottom = -42.0;
      this.desertSun.shadow.bias = -0.0005;
      this.desertSun.shadow.normalBias = 0.025;
    }
    grp.add(this.desertSun, this.desertSun.target);

    this.desertHemi = new THREE.HemisphereLight(0x9fd0ff, 0xc79464, 0.0);
    this.desertHemi.name = 'DesertRange_SkyFill';
    grp.add(this.desertHemi);

    // Outdoor Shooter's Firing Point Benches right past Bay 02 Blast Door (Z = 21.55m, flanking central lane)
    const firingBenchGrp = new THREE.Group();
    firingBenchGrp.name = 'DesertRange_ShooterFiringBenches';
    const benchConcMat = new THREE.MeshStandardMaterial({
      color: 0x8d867a,
      bumpMap: gndBump,
      bumpScale: 0.04,
      roughness: 0.86,
      metalness: 0.05,
      fog: false,
    });
    const benchTimberMat = new THREE.MeshStandardMaterial({
      color: 0x6b4e33,
      bumpMap: bermBump,
      bumpScale: 0.03,
      roughness: 0.72,
      metalness: 0.06,
      fog: false,
    });
    const fallbackBenchTops = [];
    const benchTopSlots = [];
    for (const [bx, bz, bry] of [[-0.96, 22.36, 0.12], [1.04, 22.42, -0.12]]) {
      const bNode = new THREE.Group();
      bNode.position.set(bx, 0, bz);
      bNode.rotation.y = bry;
      for (const lz of [-0.44, 0.44]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.72, 0.16), benchConcMat);
        leg.position.set(0, 0.86, lz);
        leg.castShadow = true;
        leg.receiveShadow = true;
        bNode.add(leg);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.09, 1.38), benchTimberMat);
      top.position.set(0, 1.765, 0);
      top.castShadow = true;
      top.receiveShadow = true;
      bNode.add(top, makeGroundShadow(1.50, 1.72, 0.62));
      fallbackBenchTops.push(top);
      benchTopSlots.push(bNode);
      firingBenchGrp.add(bNode);
    }
    grp.add(firingBenchGrp);

    // Upgrade shooting bench top slabs with chamfered concrete + oiled walnut Blender GLB
    try {
      new GLTFLoader().load(
        './assets/models/v4_hardware/concrete_wood_bench.glb?v=20261206v4',
        (bGltf) => {
          const srcSlab = bGltf?.scene;
          if (!srcSlab) return;
          for (let bi = 0; bi < benchTopSlots.length; bi++) {
            const slab = srcSlab.clone(true);
            slab.name = `DesertRange_SculptedWalnutBenchSlab_${bi + 1}`;
            slab.position.set(0, 1.765, 0);
            slab.traverse((m) => {
              if (!m.isMesh) return;
              m.castShadow = true;
              m.receiveShadow = true;
              const mats = Array.isArray(m.material) ? m.material : [m.material];
              for (const mt of mats) {
                if (mt && 'fog' in mt) mt.fog = false;
              }
            });
            benchTopSlots[bi].add(slab);
            if (fallbackBenchTops[bi]) fallbackBenchTops[bi].visible = false;
          }
        },
        undefined,
        () => {}
      );
    } catch (_) {}

    // Subtle Dark Ballistic-Rubber Prone Shooting Mat at clear forward firing point (Z = 27.05m, ahead of benches & tie walls!)
    const proneMatGrp = new THREE.Group();
    proneMatGrp.name = 'DesertRange_ProneShootingMat';
    const matBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.26, 0.022, 2.16),
      new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.88, metalness: 0.04, fog: false })
    );
    matBody.position.set(0, 0.014, 0);
    matBody.receiveShadow = true;
    const gripPad = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 0.008, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.94, metalness: 0.02, fog: false })
    );
    gripPad.position.set(0, 0.026, 0.56);
    gripPad.receiveShadow = true;
    const trimBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.28, 0.024, 0.045),
      new THREE.MeshStandardMaterial({ color: 0x6e5632, roughness: 0.72, metalness: 0.18, fog: false })
    );
    trimBar.position.set(0, 0.015, 1.07);
    proneMatGrp.add(matBody, gripPad, trimBar, makeGroundShadow(1.48, 2.38, 0.58));
    proneMatGrp.position.set(0.0, 0.0, 27.05);
    grp.add(proneMatGrp);

    this._makeGroundShadow = makeGroundShadow;
    this._desertCalicheMat = desertGround.material;
    this._desertApronMat = desertApron.material;

    this.scene.add(grp);
    this.desertRangeGroup = grp;

    // 8. Load custom Blender 5.3 Arizona Range Environment Kit (pavilion, zero benches, spotting scope, wind flags, boulders)
    this._loadDesertRangeKit(grp, makeGroundShadow);
  }

  updateDesertEnvironmentMap(spec = null) {
    if (!this.renderer) return;
    const presetKey = spec?.id || 'midday';
    this._pendingDesertEnvSpec = spec;

    if (this._desertEnvCache.has(presetKey)) {
      this.desertEnvRenderTarget = this._desertEnvCache.get(presetKey);
      if (this._activeEnvMode === 'desert') {
        this.scene.environment = this.desertEnvRenderTarget.texture;
        if ('environmentIntensity' in this.scene) {
          this.scene.environmentIntensity = 1.48;
        }
      }
      return;
    }

    // Defer cubemap bake until user/camera actually enters an exterior zone!
    if (this._activeEnvMode !== 'desert') {
      return;
    }

    const skyTopHex = spec?.skyTop || '#566d88';
    const skyMidHex = spec?.skyMid || '#98a6b2';
    const horHex = spec?.horizonHex || '#e2c294';
    const sunHex = spec?.sunColor ?? 0xffdfab;
    const sunPos = spec?.sunPos || [-24, 34, 22];

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();

    // Rich sunlit Arizona sky + warm sandstone mesa band + caliche desert bounce dome
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.00, skyTopHex);
    grad.addColorStop(0.36, skyMidHex);
    grad.addColorStop(0.50, horHex);
    grad.addColorStop(0.56, '#b98d62');
    grad.addColorStop(0.72, '#9c7852');
    grad.addColorStop(1.00, '#74563a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 128);

    const domeTex = new THREE.CanvasTexture(c);
    domeTex.colorSpace = THREE.SRGBColorSpace;
    const domeGeo = new THREE.SphereGeometry(60, 24, 16);
    const domeMat = new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    // HDR-bright solar disc so PBR metals, scope tubes & truck paint get crisp sun specular glints!
    const sunGeo = new THREE.SphereGeometry(4.2, 12, 10);
    const sunCol = new THREE.Color(sunHex).multiplyScalar(8.5);
    const sunMat = new THREE.MeshBasicMaterial({ color: sunCol });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    const sp = new THREE.Vector3(sunPos[0], Math.max(8, sunPos[1]), sunPos[2]).normalize().multiplyScalar(48);
    sunMesh.position.copy(sp);
    envScene.add(sunMesh);

    const newRT = pmrem.fromScene(envScene, 0.02);
    this._desertEnvCache.set(presetKey, newRT);
    this.desertEnvRenderTarget = newRT;

    this.scene.environment = newRT.texture;
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = 1.48;
    }

    domeGeo.dispose();
    domeMat.dispose();
    domeTex.dispose();
    sunGeo.dispose();
    sunMat.dispose();
    pmrem.dispose();
  }

  syncExteriorZoneState(zone = 'bay_vise', doorEase = 0.0) {
    const inExterior = zone === 'parking_lot' || zone === 'firing_line';
    const wantMode = inExterior ? 'desert' : 'studio';

    if (wantMode !== this._activeEnvMode) {
      this._activeEnvMode = wantMode;
      if (wantMode === 'desert') {
        this.updateDesertEnvironmentMap(this._pendingDesertEnvSpec || { id: this.portal?.getLightPreset?.() || 'midday' });
        if (this._activeEnvMode === 'desert') {
          this.scene.environment = this.desertEnvRenderTarget.texture;
        }
        if ('environmentIntensity' in this.scene) {
          this.scene.environmentIntensity = 0.92;
        }
        if (this.scene.fog) {
          this.scene.fog.color.setHex(0xd8cbb6);
          this.scene.fog.density = 0.00055;
        }
        if (this.renderer) {
          this.renderer.toneMappingExposure = 1.02;
        }
      } else if (this.envRenderTarget) {
        this.scene.environment = this.envRenderTarget.texture;
        if ('environmentIntensity' in this.scene) {
          this.scene.environmentIntensity = this.lightingPresetIdx === 0 ? 1.18 : 1.12;
        }
        if (this.scene.fog) {
          this.scene.fog.color.setHex(doorEase > 0.25 ? 0x263244 : 0x070a10);
          this.scene.fog.density = doorEase > 0.25 ? 0.0028 : 0.0085;
        }
        if (this.renderer) {
          this.renderer.toneMappingExposure = 1.06;
        }
      }
    } else if (wantMode === 'studio' && this.scene.fog) {
      this.scene.fog.color.setHex(doorEase > 0.25 ? 0x263244 : 0x070a10);
      this.scene.fog.density = doorEase > 0.25 ? 0.0028 : 0.0085;
    }

    if (this.parkingLotGroup) {
      this.parkingLotGroup.visible = true;
    }
    if (inExterior && doorEase < 0.05 && !this._ambientWindNodes && this.audio?.ctx?.state === 'running') {
      this._startOutdoorAmbientSound();
    }
  }

  _makeWeatherproofSignTexture(lines, opts = {}) {
    const w = opts.width || 1024;
    const h = opts.height || 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');

    g.fillStyle = opts.bg || '#111620';
    g.fillRect(0, 0, w, h);

    // Subtle sun-baked Arizona desert dust & brushed metal grain
    for (let i = 0; i < 1600; i++) {
      const x = ((Math.sin(i * 19.7) * 43758.5) % 1 + 1) % 1 * w;
      const y = ((Math.sin(i * 73.1) * 19341.2) % 1 + 1) % 1 * h;
      g.fillStyle = i % 2 === 0 ? 'rgba(218, 182, 128, 0.05)' : 'rgba(0, 0, 0, 0.12)';
      g.fillRect(x, y, 4, 2);
    }

    g.strokeStyle = opts.border || '#d9a441';
    g.lineWidth = Math.max(6, Math.round(h * 0.022));
    const pad = Math.round(h * 0.045);
    g.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    // Corner stainless bolt heads
    g.fillStyle = '#94a3b8';
    for (const [bx, by] of [[pad * 1.9, pad * 1.9], [w - pad * 1.9, pad * 1.9], [pad * 1.9, h - pad * 1.9], [w - pad * 1.9, h - pad * 1.9]]) {
      g.beginPath();
      g.arc(bx, by, Math.max(5, h * 0.016), 0, Math.PI * 2);
      g.fill();
    }

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const ln of lines) {
      g.font = ln.font || '800 44px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
      g.fillStyle = ln.color || '#f8fafc';
      g.fillText(ln.text, w * 0.5, h * ln.y);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  _buildArizonaParkingLotExterior() {
    const lot = new THREE.Group();
    lot.name = 'AZParkingLot_Environment';

    // 1. Sun-Baked Maricopa Caliche Gravel Parking Lot Ground (Z = -115m .. -17.95m)
    const lotMat = this._desertCalicheMat
      ? this._desertCalicheMat.clone()
      : new THREE.MeshStandardMaterial({ color: 0xc4a47c, roughness: 0.94, metalness: 0.02, fog: false });
    lotMat.fog = false;
    if (lotMat.map) {
      lotMat.map = lotMat.map.clone();
      lotMat.map.repeat.set(22, 14);
      lotMat.map.needsUpdate = true;
    }
    if (lotMat.bumpMap) {
      lotMat.bumpMap = lotMat.bumpMap.clone();
      lotMat.bumpMap.repeat.set(22, 14);
      lotMat.bumpMap.needsUpdate = true;
    }

    const lotGround = new THREE.Mesh(new THREE.PlaneGeometry(260, 112), lotMat);
    lotGround.name = 'AZParkingLot_GravelGround';
    lotGround.rotation.x = -Math.PI * 0.5;
    lotGround.position.set(0, -0.008, -73.8);
    lotGround.receiveShadow = true;
    lot.add(lotGround);

    // Seamless East & West exterior desert ground wings bridging Z = -18m .. +18.5m outside Bay 02 walls
    for (const [wx, wSpan] of [[-68.0, 104.0], [80.0, 104.0]]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(wSpan, 44.0), lotMat);
      wing.rotation.x = -Math.PI * 0.5;
      wing.position.set(wx, -0.012, 0.2);
      wing.receiveShadow = true;
      lot.add(wing);
    }

    // 2. Brushed Concrete Armory Walk-In Apron & Yellow Caution Bollards outside Z = -18.0m
    const concApronMat = new THREE.MeshStandardMaterial({
      color: 0x999286,
      roughness: 0.86,
      metalness: 0.04,
      fog: false,
    });
    const apronSlab = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.05, 4.4), concApronMat);
    apronSlab.position.set(0, 0.018, -20.2);
    apronSlab.receiveShadow = true;
    lot.add(apronSlab);

    const bollardMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38, metalness: 0.32, fog: false });
    const capBlackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65, fog: false });
    for (const bx of [-3.35, 3.35]) {
      const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 1.08, 14), bollardMat);
      bPost.position.set(bx, 0.54, -21.65);
      bPost.castShadow = true;
      const bBand = new THREE.Mesh(new THREE.CylinderGeometry(0.089, 0.089, 0.14, 14), capBlackMat);
      bBand.position.set(bx, 0.92, -21.65);
      lot.add(bPost, bBand);
    }

    // 3. Exterior Proving Facility Architectural Steel Cladding, Parapet & Cantilevered Armory Canopy (Z = -18.08m)
    const extFacadeMat = new THREE.MeshStandardMaterial({
      map: this.sharedMats?.acousticWall?.map || null,
      bumpMap: this.sharedMats?.acousticWall?.bumpMap || null,
      bumpScale: 0.045,
      color: 0x3b424d,
      roughness: 0.56,
      metalness: 0.52,
      fog: false,
    });
    const cortenTrimMat = new THREE.MeshStandardMaterial({
      color: 0x6e3b24,
      roughness: 0.66,
      metalness: 0.48,
      fog: false,
    });
    const darkSteelExt = new THREE.MeshStandardMaterial({
      color: 0x1f2630,
      roughness: 0.42,
      metalness: 0.78,
      fog: false,
    });

    const fZ = HALL_BOUNDS.minZ - 0.08;
    const extH = 6.35; // Low-slung desert proving pavilion exterior so Sonoran Mesas & Sky soar above roofline!
    const aMinX = -PORTAL_CONFIG.armoryDoorHalfW;
    const aMaxX = PORTAL_CONFIG.armoryDoorHalfW;
    const aOpenH = PORTAL_CONFIG.armoryDoorH;

    // Make interior North walls single-sided (+Z facing inside Bay 02 only) so above Y=6.35m from Parking Lot you see open Arizona sky & mesas!
    for (const wName of ['ObsidianHall_Wall_NorthWest', 'ObsidianHall_Wall_NorthEast', 'ObsidianHall_Wall_NorthHeader']) {
      const wm = this.hallGroup.getObjectByName(wName);
      if (wm?.material) wm.material.side = THREE.FrontSide;
    }

    const extWest = new THREE.Mesh(new THREE.BoxGeometry(aMinX - HALL_BOUNDS.minX, extH, 0.16), extFacadeMat);
    extWest.position.set((HALL_BOUNDS.minX + aMinX) * 0.5, extH * 0.5, fZ);
    extWest.castShadow = true;
    extWest.receiveShadow = true;

    const extEast = new THREE.Mesh(new THREE.BoxGeometry(HALL_BOUNDS.maxX - aMaxX, extH, 0.16), extFacadeMat);
    extEast.position.set((aMaxX + HALL_BOUNDS.maxX) * 0.5, extH * 0.5, fZ);
    extEast.castShadow = true;
    extEast.receiveShadow = true;

    const extHeader = new THREE.Mesh(new THREE.BoxGeometry(aMaxX - aMinX, extH - aOpenH, 0.16), extFacadeMat);
    extHeader.position.set(0.0, aOpenH + (extH - aOpenH) * 0.5, fZ);
    extHeader.castShadow = true;
    extHeader.receiveShadow = true;

    // Architectural corten roof parapet & vertical structural pilasters
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(44.4, 0.36, 0.38), cortenTrimMat);
    parapet.position.set(6.0, extH + 0.16, fZ - 0.06);
    lot.add(extWest, extEast, extHeader, parapet);

    for (const px of [-15.8, -9.2, -3.05, 3.05, 10.2, 18.8, 27.8]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.42, extH + 0.1, 0.34), darkSteelExt);
      pilaster.position.set(px, extH * 0.5, fZ - 0.12);
      pilaster.castShadow = true;
      lot.add(pilaster);
    }

    // Cantilevered Steel Entry Canopy & Front-Lip Armory Fascia Sign (zero awning occlusion!)
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.22, 2.4), darkSteelExt);
    canopy.position.set(0, aOpenH + 0.22, fZ - 1.15);
    canopy.castShadow = true;
    lot.add(canopy);

    const fasciaTex = this._makeWeatherproofSignTexture([
      { text: 'SPEED-TAC PROVING GROUNDS  ·  MARICOPA COUNTY, AZ', y: 0.32, font: '700 25px ui-monospace, Menlo, monospace', color: '#f4c45a' },
      { text: 'BAY 02 ARMORY  ·  WALK IN TO BENCH', y: 0.70, font: '900 46px -apple-system, BlinkMacSystemFont, sans-serif', color: '#f8fafc' },
    ], { width: 1024, height: 256 });
    const fasciaSign = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 1.18, 0.10),
      new THREE.MeshStandardMaterial({
        map: fasciaTex,
        emissiveMap: fasciaTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.18,
        roughness: 0.40,
        metalness: 0.18,
        fog: false,
      })
    );
    fasciaSign.position.set(0, aOpenH + 1.02, fZ - 1.18);
    lot.add(fasciaSign);

    // Bounded Golden-Hour Porch & Lot Accent Lights (range=21m so zero bleed onto Bay 02 Vise at Z=+6.2m!)
    const porchGlow = new THREE.PointLight(0xffdfa8, 1.65, 16.0, 1.4);
    porchGlow.position.set(0, 4.45, -19.8);
    const lotSunBounce = new THREE.PointLight(0xffe4b5, 1.35, 22.0, 1.3);
    lotSunBounce.position.set(-2.5, 6.5, -28.5);
    lot.add(porchGlow, lotSunBounce);

    // Flanking Sonoran Saguaro Cacti & Desert Creosote Scrub around Parking Lot perimeter
    const cacMat = new THREE.MeshStandardMaterial({ color: 0x46603b, roughness: 0.84, fog: false });
    const lotSaguaros = [[-15.2, -26.5], [14.8, -27.2], [-18.5, -36.0], [17.4, -38.5], [-11.5, -42.0], [11.8, -44.0]];
    lotSaguaros.forEach(([sx, sz], idx) => {
      const cg = new THREE.Group();
      const ch = 3.5 + (idx % 3) * 0.75;
      const trk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.23, ch, 12), cacMat);
      trk.position.y = ch * 0.5;
      trk.castShadow = true;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), cacMat);
      cap.position.y = ch;
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.14, ch * 0.48, 0),
        new THREE.Vector3(0.54, ch * 0.52, 0),
        new THREE.Vector3(0.56, ch * 0.80, 0),
      ]);
      const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.13, 10, false), cacMat);
      arm.castShadow = true;
      cg.add(trk, cap, arm);
      if (this._makeGroundShadow) cg.add(this._makeGroundShadow(1.5, 1.5, 0.55));
      cg.position.set(sx, 0, sz);
      cg.rotation.y = idx * 1.15;
      lot.add(cg);
    });

    this.scene.add(lot);
    this.parkingLotGroup = lot;
  }

  _loadPbrLotAndRangeV3() {
    return new Promise((resolve) => {
      new GLTFLoader().load(
        './assets/models/az_parking_lot_and_range_pbr_v3.glb?v=20261206v3',
        (gltf) => {
          try {
            const root = gltf?.scene;
            if (!root) { resolve(false); return; }

        // Strip disconnected floating decimated polyhedron shards & baked floating weeds (< 120 verts) from heap meshes!
        const cleanFloatingHeapIslands = (geo) => {
          if (!geo?.attributes?.position) return geo;
          const pos = geo.attributes.position;
          const vCount = pos.count;
          if (vCount < 160) return geo;
          const idxAttr = geo.index;
          const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(vCount / 3);
          const parent = new Int32Array(vCount);
          for (let i = 0; i < vCount; i++) parent[i] = i;
          const find = (a) => {
            while (parent[a] !== a) {
              parent[a] = parent[parent[a]];
              a = parent[a];
            }
            return a;
          };
          const unite = (a, b) => {
            const ra = find(a);
            const rb = find(b);
            if (ra !== rb) parent[rb] = ra;
          };
          // Weld coincident seam vertices (1mm grid) so UV seams stay in the continuous main mound
          const spatialMap = new Map();
          for (let i = 0; i < vCount; i++) {
            const kx = Math.round(pos.getX(i) * 1000);
            const ky = Math.round(pos.getY(i) * 1000);
            const kz = Math.round(pos.getZ(i) * 1000);
            const key = `${kx}_${ky}_${kz}`;
            const prev = spatialMap.get(key);
            if (prev !== undefined) unite(prev, i);
            else spatialMap.set(key, i);
          }
          for (let t = 0; t < triCount; t++) {
            const a = idxAttr ? idxAttr.getX(t * 3) : t * 3;
            const b = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
            const c = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
            unite(a, b);
            unite(b, c);
          }
          const compSize = new Map();
          for (let i = 0; i < vCount; i++) {
            const r = find(i);
            compSize.set(r, (compSize.get(r) || 0) + 1);
          }
          const keptIndices = [];
          for (let t = 0; t < triCount; t++) {
            const a = idxAttr ? idxAttr.getX(t * 3) : t * 3;
            const b = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
            const c = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
            if ((compSize.get(find(a)) || 0) >= 120) {
              keptIndices.push(a, b, c);
            }
          }
          if (keptIndices.length > 0 && keptIndices.length < triCount * 3) {
            const clonedGeo = geo.clone();
            clonedGeo.setIndex(keptIndices);
            clonedGeo.computeBoundingSphere();
            clonedGeo.computeBoundingBox();
            return clonedGeo;
          }
          return geo;
        };

        for (const heapName of [
          'SM_CS_Ground_RubbleHeap_dirty',
          'SM_CS_Ground_SoilHeap_dirty',
          'SM_CS_Ground_GravelHeap_dirty',
          'SM_CS_Ground_SandHeap_dirty',
        ]) {
          const heapObj = root.getObjectByName(heapName);
          heapObj?.traverse((m) => {
            if (m.isMesh && m.geometry) {
              m.geometry = cleanFloatingHeapIslands(m.geometry);
            }
          });
        }

        // Ensure all PBR materials ignore indoor dark studio fog & reflect PMREM sky/caliche
        root.traverse((o) => {
          if (!o.isMesh) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (!m) continue;
            if ('fog' in m) m.fog = false;
            if ('envMapIntensity' in m) m.envMapIntensity = 1.28;
          }
        });

        // 1. Upgrade Parking Lot, Range Floor, Apron & Berms with Cycles-baked 1024px WebP PBR Normal+ORM+Albedo tiles!
        const applyTileMaps = (tileObjName, targetMeshes, repU, repV, normalScaleVal = 0.85) => {
          const tileNode = root.getObjectByName(tileObjName);
          let srcMat = null;
          tileNode?.traverse((n) => {
            if (n.isMesh && n.material && !srcMat) srcMat = n.material;
          });
          if (!srcMat) return;

          for (const mesh of targetMeshes) {
            if (!mesh?.material || !mesh.material.isMeshStandardMaterial || mesh.material.transparent) continue;
            const cloneTex = (t) => {
              if (!t) return null;
              const ct = t.clone();
              ct.wrapS = THREE.RepeatWrapping;
              ct.wrapT = THREE.RepeatWrapping;
              ct.repeat.set(repU, repV);
              ct.anisotropy = 8;
              ct.needsUpdate = true;
              return ct;
            };
            if (srcMat.map) mesh.material.map = cloneTex(srcMat.map);
            if (srcMat.normalMap) {
              mesh.material.normalMap = cloneTex(srcMat.normalMap);
              mesh.material.normalScale = new THREE.Vector2(normalScaleVal, normalScaleVal);
            }
            if (srcMat.roughnessMap) mesh.material.roughnessMap = cloneTex(srcMat.roughnessMap);
            mesh.material.bumpMap = null;
            mesh.material.roughness = 0.94;
            mesh.material.metalness = 0.04;
            mesh.material.envMapIntensity = 1.15;
            mesh.material.needsUpdate = true;
          }
        };

        const lotGnd = this.parkingLotGroup?.getObjectByName('AZParkingLot_GravelGround');
        const rngGnd = this.desertRangeGroup?.getObjectByName('DesertRange_Ground');
        const rngApr = this.desertRangeGroup?.getObjectByName('DesertRange_CalicheApron');
        applyTileMaps('PBRTile_CalicheGravel', [lotGnd], 38, 18, 0.95);
        applyTileMaps('PBRTile_CalicheGravel', [rngGnd], 42, 34, 0.90);
        applyTileMaps('PBRTile_CalicheGravel', [rngApr], 7.5, 2.8, 0.85);

        // Hide ALL legacy procedural berm child meshes (including BoxGeometry railroad ties & H-piles) now that scanned PBR props lead!
        for (const bName of ['DesertRange_Berm25', 'DesertRange_Berm100', 'DesertRange_Berm300']) {
          const bGrp = this.desertRangeGroup?.getObjectByName(bName);
          bGrp?.traverse((n) => {
            if (n.isMesh && !n.material?.transparent) {
              n.visible = false;
            }
          });
        }
        if (Array.isArray(this._legacyKitBoulders)) {
          for (const lb of this._legacyKitBoulders) lb.visible = false;
        }

        // Safe PBR prop cloner: preserves canonical SM_CS_* / PBR_Berm / Parking tags while scrubbing FORBIDDEN_NODE_PATTERN!
        const placeProp = (parentGrp, srcName, cleanTag, x, y, z, ry = 0, scale = 1.0, shW = 0, shD = 0, rotX = 0, rotZ = 0) => {
          const src = root.getObjectByName(srcName);
          if (!src || !parentGrp) return null;
          const clone = src.clone(true);
          const safeSrc = srcName.replace(/trafficcone/gi, 'SafetyCone').replace(/cast_/gi, 'Precast_');
          const prefix = cleanTag.startsWith('AZLot_')
            ? `ParkingLot_${safeSrc}_${cleanTag}`
            : `PBR_Berm_${safeSrc}_${cleanTag}`;
          let subIdx = 0;
          const isBermHeap = srcName.includes('Ground_') && srcName.includes('Heap');
          clone.traverse((node) => {
            node.name = subIdx === 0 ? prefix : `${prefix}_m${subIdx}`;
            subIdx++;
            if (node.isMesh) {
              node.castShadow = true;
              node.receiveShadow = true;
              if (isBermHeap && this._calicheNormalMap) {
                if (node.geometry && !node.geometry.userData?.calicheSmooth) {
                  node.geometry.computeVertexNormals();
                  node.geometry.userData = { ...(node.geometry.userData || {}), calicheSmooth: true };
                }
                if (node.material && !Array.isArray(node.material) && !node.material.userData?.calicheUpgraded) {
                  const cm = node.material.clone();
                  cm.normalMap = this._calicheNormalMap;
                  cm.normalScale = new THREE.Vector2(0.82, 0.82);
                  cm.roughnessMap = this._calicheRoughMap;
                  cm.roughness = 0.94;
                  cm.metalness = 0.02;
                  cm.userData = { ...(cm.userData || {}), calicheUpgraded: true };
                  node.material = cm;
                }
              }
            }
          });
          clone.position.set(x, y, z);
          clone.rotation.set(rotX, ry, rotZ);
          if (Array.isArray(scale)) {
            clone.scale.set(scale[0], scale[1], scale[2]);
          } else {
            clone.scale.setScalar(scale);
          }
          parentGrp.add(clone);
          if (shW > 0 && shD > 0 && this._makeGroundShadow) {
            const shd = this._makeGroundShadow(shW, shD, 0.62);
            shd.position.set(x, y + 0.012, z);
            parentGrp.add(shd);
          }
          return clone;
        };

        // =====================================================================
        // A. SUN-BAKED ARIZONA GRAVEL PARKING LOT PROPS (Z = -35m .. -18.5m)
        // =====================================================================
        const lotPbr = new THREE.Group();
        lotPbr.name = 'AZParkingLot_PBRProps';
        this.parkingLotGroup?.add(lotPbr);

        // 1. Weathered Range Check-In Cabin (West flank, clearly visible in wide Parking Lot arrival!)
        placeProp(lotPbr, 'SM_CS_Gear_SiteOfficeCabin_clean', 'AZLot_RangeCheckInCabin', -8.35, 0.0, -25.40, 0.48, 0.94, 7.2, 4.2);

        // Crisp diegetic Range Check-In sign mounted on Cabin roof brow facing the Parking Lot
        const cabinSignTex = this._makeWeatherproofSignTexture([
          { text: 'RANGE CHECK-IN  ·  RSO DESK', y: 0.34, font: '900 44px -apple-system, BlinkMacSystemFont, sans-serif', color: '#f8fafc' },
          { text: 'SIGN WAIVER  ·  CHRONO LOANERS  ·  COLD LINE RULES', y: 0.72, font: '700 24px ui-monospace, Menlo, monospace', color: '#f4c45a' },
        ], { width: 1024, height: 256 });
        const cabinSign = new THREE.Mesh(
          new THREE.BoxGeometry(3.55, 0.68, 0.06),
          new THREE.MeshStandardMaterial({ map: cabinSignTex, roughness: 0.46, metalness: 0.22, fog: false })
        );
        cabinSign.position.set(-7.35, 3.04, -24.15);
        cabinSign.rotation.y = Math.PI + 0.48;
        lotPbr.add(cabinSign);

        // 2. Monumental Proving Grounds Sign (`SPEED-TAC PROVING GROUNDS · MARICOPA COUNTY, AZ`)
        const mon = placeProp(lotPbr, 'SM_AZ_RangeEntranceMonument', 'AZLot_ProvingGroundsMonument', -4.75, 0.0, -29.80, 0.26, 0.88, 3.6, 1.0);
        if (mon) {
          const monTex = this._makeWeatherproofSignTexture([
            { text: 'MARICOPA COUNTY, ARIZONA  ·  EST. PROVING FACILITY', y: 0.20, font: '700 24px ui-monospace, Menlo, monospace', color: '#f4c45a' },
            { text: 'SPEED-TAC PROVING GROUNDS', y: 0.50, font: '900 54px -apple-system, BlinkMacSystemFont, sans-serif', color: '#f8fafc' },
            { text: 'BAY 02 ARMORY  ·  300M DESERT RANGE  ·  U.S. PAT. 11,204,208 B1', y: 0.80, font: '700 23px ui-monospace, Menlo, monospace', color: '#cbd5e1' },
          ], { width: 1024, height: 512 });
          const plateMat = new THREE.MeshStandardMaterial({
            map: monTex,
            emissiveMap: monTex,
            emissive: 0xffffff,
            emissiveIntensity: 0.14,
            roughness: 0.42,
            metalness: 0.24,
            fog: false,
          });
          for (const sideSgn of [-1, 1]) {
            const face = new THREE.Mesh(new THREE.PlaneGeometry(2.62, 1.24), plateMat);
            face.position.set(0, 1.62, sideSgn * 0.068);
            if (sideSgn < 0) face.rotation.y = Math.PI;
            mon.add(face);
          }
        }

        // Site Entrance Safety Rules Board beside Check-In Cabin
        const rulesBoard = placeProp(lotPbr, 'SM_CS_Signs_SiteEntranceBoard_clean', 'AZLot_SafetyRulesBoard', -4.65, 0.0, -22.25, Math.PI + 0.34, 0.92, 1.8, 0.7);
        if (rulesBoard) {
          const rulesTex = this._makeWeatherproofSignTexture([
            { text: 'RANGE SAFETY BRIEFING', y: 0.22, font: '900 40px -apple-system, sans-serif', color: '#f4c45a' },
            { text: '1. EYE & EAR PROTECTION REQUIRED PAST BAY DOOR', y: 0.48, font: '700 24px ui-monospace, monospace', color: '#f8fafc' },
            { text: '2. MUZZLES DOWNRANGE  ·  STRIPPED CARRIER ONLY', y: 0.68, font: '700 24px ui-monospace, monospace', color: '#e2e8f0' },
            { text: '3. FIT DEPENDS ON YOUR MAGAZINE.', y: 0.85, font: '700 24px ui-monospace, monospace', color: '#94a3b8' },
          ], { width: 1024, height: 512 });
          const rFace = new THREE.Mesh(
            new THREE.PlaneGeometry(1.42, 0.88),
            new THREE.MeshStandardMaterial({ map: rulesTex, roughness: 0.48, metalness: 0.18, fog: false })
          );
          rFace.position.set(0, 1.50, 0.055);
          rulesBoard.add(rFace);
        }

        // 3. Desert 4x4 Range Pickup Truck with OPEN TAILGATE & Gear (East stall, open tailgate angled toward arrival camera!)
        const pickup = placeProp(lotPbr, 'SM_AZ_RangePickup4x4', 'AZLot_DesertRangePickup4x4', 3.45, 0.0, -26.85, Math.PI - 0.38, 1.00, 2.5, 5.8);
        if (pickup) {
          // Place extracted PBR gunsmith toolbox, ear muffs, safety glasses & work gloves right on the open tailgate!
          placeProp(pickup, 'SM_CS_Tools_ToolboxMetal530_clean', 'AZLot_TailgateToolbox', -0.52, 0.835, 2.86, 0.35, 0.95);
          placeProp(pickup, 'SM_CS_Gear_EarMuffs_clean', 'AZLot_TailgateEarMuffs', 0.22, 0.835, 2.94, -0.45, 1.15);
          placeProp(pickup, 'SM_CS_Gear_SafetyGlasses_clean', 'AZLot_TailgateGlasses', 0.48, 0.835, 2.92, 0.60, 1.25);
          placeProp(pickup, 'SM_CS_Gear_WorkGlovesPair_clean', 'AZLot_TailgateGloves', -0.05, 0.835, 2.98, 0.20, 1.00);
        }
        // Cooler & heavy range chest resting on gravel beside the open tailgate & check-in cabin
        placeProp(lotPbr, 'SM_CS_Gear_CoolBox25L_clean', 'AZLot_TailgateCooler', 1.75, 0.0, -29.20, -0.52, 1.15, 0.65, 0.50);
        placeProp(lotPbr, 'SM_CS_Gear_SiteChest1250_clean', 'AZLot_CabinGearChest', -5.45, 0.0, -24.15, 0.44, 0.95, 1.45, 0.85);

        // 4. Sculpted 3D Gravel Tire Ruts & Scattered Stones across the Parking Lot approach lane!
        placeProp(lotPbr, 'SM_CS_Ground_TyreRuts_dirty', 'AZLot_TireRuts_Main1', -0.85, 0.006, -32.60, -0.32, [1.35, 0.90, 1.65]);
        placeProp(lotPbr, 'SM_CS_Ground_TyreRuts_dirty', 'AZLot_TireRuts_Main2', 0.65, 0.006, -30.10, -0.35, [1.30, 0.90, 1.55]);
        placeProp(lotPbr, 'SM_CS_Ground_TyreRuts_dirty', 'AZLot_TireRuts_Entry', -2.35, 0.006, -33.40, 0.14, [1.25, 0.85, 1.50]);
        for (const [sx, sz, sry, ss] of [[-2.4, -28.6, 0.4, 1.3], [0.9, -30.1, 1.7, 1.2], [3.8, -28.9, 2.4, 1.4], [-3.1, -23.4, 0.9, 1.1]]) {
          placeProp(lotPbr, 'SM_CS_Ground_Stones_clean', 'AZLot_GravelStones', sx, 0.005, sz, sry, ss);
        }

        // 5. Precast Concrete Jersey Barriers, Chain Posts, Safety Cones, Perimeter Fencing, Floodlight Towers & Gravel Berms
        placeProp(lotPbr, 'SM_CS_Barriers_JerseyBarrier_dirty', 'AZLot_JerseyBarrier_W1', -8.85, 0.0, -28.40, 0.34, 1.0, 3.3, 0.85);
        placeProp(lotPbr, 'SM_CS_Barriers_JerseyBarrier_dirty', 'AZLot_JerseyBarrier_W2', -11.80, 0.0, -27.30, 0.34, 1.0, 3.3, 0.85);
        placeProp(lotPbr, 'SM_CS_Barriers_JerseyBarrier_dirty', 'AZLot_JerseyBarrier_E1', 8.35, 0.0, -27.60, -0.32, 1.0, 3.3, 0.85);
        placeProp(lotPbr, 'SM_CS_Barriers_JerseyBarrier_dirty', 'AZLot_JerseyBarrier_E2', 11.30, 0.0, -26.55, -0.32, 1.0, 3.3, 0.85);

        placeProp(lotPbr, 'SM_CS_Barriers_ChainPosts_dirty', 'AZLot_ChainPosts_Cabin', -3.65, 0.0, -22.90, 0.38, 1.0, 2.2, 0.45);
        placeProp(lotPbr, 'SM_CS_Barriers_TrafficCone750_dirty', 'AZLot_SafetyMarker_1', 2.45, 0.0, -26.95, 0.15, 0.92, 0.5, 0.5);
        placeProp(lotPbr, 'SM_CS_Barriers_TrafficCone750_dirty', 'AZLot_SafetyMarker_2', -2.85, 0.0, -21.65, -0.3, 0.92, 0.5, 0.5);

        placeProp(lotPbr, 'SM_CS_Barriers_FenceRun_dirty', 'AZLot_PerimeterFence_W1', -12.90, 0.0, -22.20, Math.PI * 0.46, 1.0);
        placeProp(lotPbr, 'SM_CS_Barriers_FenceRun_dirty', 'AZLot_PerimeterFence_W2', -13.60, 0.0, -29.80, Math.PI * 0.46, 1.0);
        placeProp(lotPbr, 'SM_CS_Barriers_FenceRun_dirty', 'AZLot_PerimeterFence_E1', 12.60, 0.0, -22.00, -Math.PI * 0.46, 1.0);
        placeProp(lotPbr, 'SM_CS_Barriers_FenceRun_dirty', 'AZLot_PerimeterFence_E2', 13.40, 0.0, -29.60, -Math.PI * 0.46, 1.0);

        placeProp(lotPbr, 'SM_CS_Machines_LightTowerRaised_clean', 'AZLot_FloodlightTower_W', -10.65, 0.0, -20.65, 0.65, 0.96, 2.9, 2.4);
        placeProp(lotPbr, 'SM_CS_Machines_LightTowerRaised_clean', 'AZLot_FloodlightTower_E', 9.95, 0.0, -20.85, -0.72, 0.96, 2.9, 2.4);

        placeProp(lotPbr, 'SM_CS_Ground_GravelHeap_dirty', 'AZLot_CalichePile_W', -11.20, 0.0, -24.40, 0.8, 1.35, 3.4, 2.8);
        placeProp(lotPbr, 'SM_CS_Ground_SandHeap_dirty', 'AZLot_DesertSandMound_E', 10.65, 0.0, -24.50, -0.5, 1.30, 4.0, 3.2);
        placeProp(lotPbr, 'SM_CS_Materials_TimberBundle_dirty', 'AZLot_RailroadTies_W', -9.40, 0.0, -20.10, 0.12, 0.92, 4.1, 1.1);

        // =====================================================================
        // B. PHOTOREAL OUTDOOR FIRING LINE & SCANNED/PBR DESERT BERMS (+Z = 19m .. 165m)
        // =====================================================================
        const rngPbr = new THREE.Group();
        rngPbr.name = 'DesertRange_PBRPropsV3';
        this.desertRangeGroup?.add(rngPbr);

        // 1. Firing Point Bench Detail Props right beside shooter at Z ~ 22.38m (tabletop Y = 1.81m, clearly visible above bottom HUD!)
        // Left Bench (X = -0.96, Z = 22.36, tabletop Y = 1.81)
        placeProp(rngPbr, 'SM_CS_Materials_SandBagPile_dirty', 'AZRange_BenchSandbags_L', -0.84, 1.81, 22.58, 0.16, 1.25);
        placeProp(rngPbr, 'SM_CS_Gear_EarMuffs_clean', 'AZRange_BenchEarMuffs_L', -1.16, 1.81, 21.96, 0.55, 1.45);
        placeProp(rngPbr, 'SM_CS_Gear_SafetyGlasses_clean', 'AZRange_BenchGlasses_L', -0.80, 1.81, 21.92, -0.35, 1.55);
        placeProp(rngPbr, 'SM_CS_Gear_WorkGlovesPair_clean', 'AZRange_BenchGloves_L', -1.18, 1.81, 22.28, 0.25, 1.25);

        // Right Bench (X = +1.04, Z = 22.42, tabletop Y = 1.81)
        placeProp(rngPbr, 'SM_CS_Materials_SandBagPile_dirty', 'AZRange_BenchSandbags_R', 0.88, 1.81, 22.64, -0.18, 1.28);
        placeProp(rngPbr, 'SM_CS_Tools_ToolboxMetal530_clean', 'AZRange_BenchToolbox_R', 1.22, 1.81, 22.02, -0.42, 1.18);
        placeProp(rngPbr, 'SM_CS_Gear_EarMuffs_clean', 'AZRange_BenchEarMuffs_R', 0.82, 1.81, 22.04, -0.65, 1.42);

        // Ground beside Firing Benches: Steel Range Chest, 25L Cooler, Sandbag Stack & Tire Ruts downrange
        placeProp(rngPbr, 'SM_CS_Gear_SiteChest1250_clean', 'AZRange_PadGearChest', 2.68, 0.008, 21.35, -0.24, 1.08, 1.5, 0.9);
        placeProp(rngPbr, 'SM_CS_Gear_CoolBox25L_clean', 'AZRange_PadCooler25L', -2.42, 0.008, 21.25, 0.32, 1.22, 0.7, 0.55);
        placeProp(rngPbr, 'SM_CS_Materials_SandBagPile_dirty', 'AZRange_PadSandbagReserve', -2.75, 0.008, 22.10, 0.45, 1.45, 1.1, 1.3);
        placeProp(rngPbr, 'SM_CS_Ground_TyreRuts_dirty', 'AZRange_DownrangeCartRuts_1', -5.40, 0.008, 26.80, 0.06, [1.3, 0.8, 1.8]);
        placeProp(rngPbr, 'SM_CS_Ground_TyreRuts_dirty', 'AZRange_DownrangeCartRuts_2', -5.10, 0.008, 34.50, 0.04, [1.3, 0.8, 1.8]);

        // 2. Flanking Firing-Bay Jersey Barriers, Perimeter Fencing & Range Floodlight Tower
        placeProp(rngPbr, 'SM_CS_Barriers_JerseyBarrier_dirty', 'AZRange_JerseyBarrier_L1', -7.25, 0.008, 22.40, 0.22, 1.15, 3.6, 0.9);
        placeProp(rngPbr, 'SM_CS_Barriers_JerseyBarrier_dirty', 'AZRange_JerseyBarrier_R1', 7.35, 0.008, 22.40, -0.22, 1.15, 3.6, 0.9);
        placeProp(rngPbr, 'SM_CS_Barriers_FenceRun_dirty', 'AZRange_Fence_W1', -13.80, 0.0, 31.0, Math.PI * 0.48, 1.1);
        placeProp(rngPbr, 'SM_CS_Barriers_FenceRun_dirty', 'AZRange_Fence_E1', 13.80, 0.0, 31.0, -Math.PI * 0.48, 1.1);
        placeProp(rngPbr, 'SM_CS_Machines_LightTowerRaised_clean', 'AZRange_FloodlightTower_E', 12.20, 0.0, 23.60, -0.58, 1.05, 3.1, 2.6);

        // 3. Real Scanned/PBR Earth, Gravel, Sand, Rubble & Railroad-Tie Berms at 25m (Z=43.2m), 100m (Z=64.5m) & 300m (Z=141m)!
        // Every heap mesh is sunk firmly (-0.18m) into the desert slope so zero rock or soil rim ever floats!
        placeProp(rngPbr, 'SM_CS_Ground_SoilHeap_dirty', 'AZRange_Berm25_SoilCore', 5.15, -0.18, 43.80, 0.08, [2.15, 3.15, 1.95]);
        placeProp(rngPbr, 'SM_CS_Ground_SandHeap_dirty', 'AZRange_Berm25_SandToe', 4.25, -0.18, 41.85, -0.15, [1.55, 1.85, 1.45]);
        placeProp(rngPbr, 'SM_CS_Ground_RubbleHeap_dirty', 'AZRange_Berm25_RockFlank', 7.85, -0.18, 44.10, 0.65, [1.55, 1.95, 1.55]);
        placeProp(rngPbr, 'SM_CS_Materials_TimberBundle_dirty', 'AZRange_Berm25_TieWall', 5.10, -0.05, 40.75, 0.0, [1.15, 1.25, 1.15]);

        // 100m Impact Berm PBR Dressing (centered around X=1.8, Z=65.2 - target plate sits at X=0.0, Z=58.29)
        placeProp(rngPbr, 'SM_CS_Ground_SoilHeap_dirty', 'AZRange_Berm100_SoilCore', 1.65, -0.22, 65.80, -0.12, [2.85, 3.65, 2.35]);
        placeProp(rngPbr, 'SM_CS_Ground_GravelHeap_dirty', 'AZRange_Berm100_GravelShoulderL', -2.85, -0.22, 66.20, 0.35, [2.25, 2.65, 2.05]);
        placeProp(rngPbr, 'SM_CS_Ground_RubbleHeap_dirty', 'AZRange_Berm100_RubbleShoulderR', 6.20, -0.22, 66.10, -0.45, [2.15, 2.55, 2.05]);
        placeProp(rngPbr, 'SM_CS_Ground_SandHeap_dirty', 'AZRange_Berm100_ImpactPocket', 0.25, -0.20, 63.10, 0.05, [1.95, 2.15, 1.65]);
        placeProp(rngPbr, 'SM_CS_Materials_TimberBundle_dirty', 'AZRange_Berm100_TieWall', 1.50, -0.35, 61.40, 0.0, [1.45, 0.58, 1.05]);

        // Flanking Desert Talus & Gravel Mounds along 40m-110m Corridor Edges (|X| > 9.5m, sunk into ground)
        placeProp(rngPbr, 'SM_CS_Ground_RubbleHeap_dirty', 'AZRange_FlankTalus_W1', -10.8, -0.20, 42.5, 0.7, [2.1, 1.8, 2.0]);
        placeProp(rngPbr, 'SM_CS_Ground_GravelHeap_dirty', 'AZRange_FlankGravel_E1', 11.4, -0.20, 46.0, -0.9, [2.2, 1.9, 2.1]);
        placeProp(rngPbr, 'SM_CS_Ground_SoilHeap_dirty', 'AZRange_FlankMound_W2', -15.2, -0.22, 88.0, 0.4, [2.8, 2.5, 2.6]);
        placeProp(rngPbr, 'SM_CS_Ground_SandHeap_dirty', 'AZRange_FlankMound_E2', 14.8, -0.22, 92.0, -0.5, [2.8, 2.4, 2.6]);

        // 300m Grand Backstop Berm PBR Dressing (Z = 141m .. 148m across X = -36m .. +28m)
        for (const [bx, bz, sx, sy] of [
          [-26.0, 143.5, 4.8, 4.2],
          [-13.5, 142.8, 5.2, 4.6],
          [-1.5,  143.2, 5.0, 4.4],
          [11.0,  143.6, 4.8, 4.2],
          [23.0,  144.2, 4.6, 3.9],
        ]) {
          placeProp(rngPbr, 'SM_CS_Ground_SoilHeap_dirty', 'AZRange_Berm300_SoilSpan', bx, -0.24, bz, 0.05, [sx, sy, 3.2]);
        }
        placeProp(rngPbr, 'SM_CS_Ground_SandHeap_dirty', 'AZRange_Berm300_ImpactSand', -12.3, -0.22, 138.8, 0.1, [3.6, 3.2, 2.5]);
        placeProp(rngPbr, 'SM_CS_Ground_RubbleHeap_dirty', 'AZRange_Berm300_TalusW', -34.0, -0.24, 144.5, 0.6, [4.2, 3.8, 3.4]);
        placeProp(rngPbr, 'SM_CS_Ground_RubbleHeap_dirty', 'AZRange_Berm300_TalusE', 31.0, -0.24, 144.8, -0.5, [4.2, 3.8, 3.4]);

        for (const sPos of [[-4.8, 23.6], [4.2, 24.4], [-3.8, 26.2], [5.8, 27.2]]) {
          placeProp(rngPbr, 'SM_CS_Ground_Stones_clean', 'AZRange_ApronStones', sPos[0], -0.02, sPos[1], sPos[0], 1.35);
        }

        this._pbrV3Loaded = true;
        resolve(true);
          } catch (innerErr) {
            console.warn('[Bay02World] PBR V3 placement warning:', innerErr);
            resolve(false);
          }
      },
      undefined,
      (err) => {
        console.warn('[Bay02World] az_parking_lot_and_range_pbr_v3.glb load warning:', err);
        resolve(false);
      }
    );
    });
  }

  setDailyWindMph(mph) {
    this._dailyWindMph = typeof mph === 'number' && Number.isFinite(mph) ? mph : null;
  }

  _loadDesertRangeKit(grp, makeGroundShadow) {
    const kitGrp = new THREE.Group();
    kitGrp.name = 'DesertRange_BlenderKit';
    grp.add(kitGrp);

    new GLTFLoader().load(
      './assets/models/arizona_range_environment_kit.glb?v=20261205',
      (gltf) => {
        const root = gltf?.scene;
        if (!root) return;
        root.traverse((o) => {
          if (!o.isMesh) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m && 'fog' in m) m.fog = false;
          }
        });

        const place = (srcName, x, y, z, ry = 0, s = 1, shW = 0, shD = 0) => {
          const src = root.getObjectByName(srcName);
          if (!src) return null;
          const clone = src.clone(true);
          clone.position.set(x, y, z);
          clone.rotation.set(0, ry, 0);
          clone.scale.setScalar(s);
          kitGrp.add(clone);
          if (shW > 0 && shD > 0) {
            const shd = makeGroundShadow(shW, shD, 0.62);
            shd.position.set(x, y + 0.012, z);
            kitGrp.add(shd);
          }
          return clone;
        };

        // Flanking outdoor corten & Douglas-fir shade pavilion on adjacent range bay (keeps central Bay 02 sky 100% open!)
        place('range_shade_pavilion', -14.6, 0.008, 23.2, 0.08, 1.55, 9.8, 6.4);

        // Concrete + oiled-walnut zero benches & spotting scope on exterior firing apron outside Bay 02 blast door
        place('range_zero_bench', 3.85, 0.008, 20.1, -0.22, 1.25, 2.2, 2.0);
        place('range_zero_bench', -4.05, 0.008, 20.2, 0.20, 1.25, 2.2, 2.0);
        place('range_spotting_scope', -2.85, 0.008, 20.5, 0.18, 1.25, 0.95, 0.95);

        // Downrange wind flags flanking lane borders (50m, 150m, 250m) - replace legacy plane flags
        const flagPlacements = [
          [6.25, 0.0, 39.5, 0.0, 1.0],
          [-6.75, 0.0, 69.5, 0.0, 1.05],
          [10.65, 0.0, 110.0, 0.0, 1.12],
        ];
        let mountedFlags = 0;
        flagPlacements.forEach(([fx, fy, fz, fry, fs], idx) => {
          const fg = place('range_wind_flag', fx, fy, fz, fry, fs, 0.95, 0.95);
          const pennant = fg?.getObjectByName('range_wind_flag_pennant');
          if (pennant) {
            this._kitWindPennants.push({ node: pennant, baseRotY: pennant.rotation.y, phase: idx * 1.65 });
            mountedFlags++;
          }
        });
        if (mountedFlags > 0) {
          for (const nm of ['DesertRange_WindFlag_1', 'DesertRange_WindFlag_2', 'DesertRange_WindFlag_3']) {
            const oldFlag = grp.getObjectByName(nm);
            if (oldFlag) oldFlag.visible = false;
          }
        }

        // Sonoran granite boulders - keep hidden once real 2K PBR scanned rock/rubble kit is active!
        const boulders = [
          [-4.2, 28.8, 0.25, 0.95],
          [4.6, 29.8, -1.35, 0.98],
          [-8.4, 63.5, 0.90, 1.15],
          [8.6, 65.2, -0.65, 1.12],
          [-12.2, 92.0, 2.10, 1.22],
          [12.0, 94.5, -2.00, 1.20],
          [-18.5, 134.0, 0.40, 1.35],
          [17.8, 135.0, -1.10, 1.30],
        ];
        this._legacyKitBoulders = [];
        for (const [bx, bz, bry, bs] of boulders) {
          const bClone = place('range_sonoran_boulder_cluster', bx, 0.0, bz, bry, bs, 0, 0);
          if (bClone) {
            if (this._pbrV3Loaded) bClone.visible = false;
            this._legacyKitBoulders.push(bClone);
          }
        }
      },
      undefined,
      () => { /* Keep procedural fallback flags & desert props if GLB unavailable */ }
    );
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
      } else if (kind === 'gunfire') {
        // Muffled distant gunfire echoing behind the adjacent Maricopa range berm (2-shot string + canyon slapback)
        const shots = 2 + (Math.random() > 0.6 ? 1 : 0);
        for (let s = 0; s < shots; s++) {
          const dtShot = s * (0.26 + Math.random() * 0.18);
          for (const [echoDelay, amp, cutoff] of [[0.0, 0.042, 420], [0.38, 0.016, 260], [0.74, 0.007, 190]]) {
            const t0 = now + dtShot + echoDelay;
            const len = Math.floor(ctx.sampleRate * 0.16);
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const ch = buf.getChannelData(0);
            for (let i = 0; i < len; i++) {
              const env = Math.exp(-i / (ctx.sampleRate * 0.036));
              ch[i] = (Math.random() * 2 - 1) * env;
            }
            const src = ctx.createBufferSource();
            src.buffer = buf;
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(cutoff, t0);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(amp, t0);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
            src.connect(lp);
            lp.connect(gain);
            gain.connect(ctx.destination);
            src.start(t0);
          }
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

  openRangeDoor(opts = {}) {
    if (this.portal) {
      return this.portal.openDoor({ frameCamera: false, ...opts });
    }
    this._rangeDoorFrom = this._rangeDoorProgress || 0.0;
    this._rangeDoorTarget = 1.0;
    this._rangeDoorStartMs = performance.now();
    if (this.desertRangeGroup) this.desertRangeGroup.visible = true;
    this._playRangeDoorServo(true);
    this._startOutdoorAmbientSound();
    return true;
  }

  closeRangeDoor(opts = {}) {
    if (this.portal) {
      return this.portal.closeDoor({ frameCamera: false, ...opts });
    }
    this._rangeDoorFrom = this._rangeDoorProgress || 1.0;
    this._rangeDoorTarget = 0.0;
    this._rangeDoorStartMs = performance.now();
    this._playRangeDoorServo(false);
    this._stopOutdoorAmbientSound();
    return true;
  }

  update(dt, elapsed, _cameraY = 2.0, _vuLevels = null, _cameraPos = null, showcaseTime = null) {
    const onDownrangePad = Boolean(
      (typeof document !== 'undefined' && (
        document.body.classList.contains('daily-run-active') ||
        document.body.classList.contains('range-mode-active')
      )) ||
      (_cameraPos && _cameraPos.z > 18.4)
    );
    if (this.arCycle3D?.group) this.arCycle3D.group.visible = !onDownrangePad;
    const westPed = this.hallGroup?.getObjectByName?.('WestProvingPedestal');
    if (westPed) westPed.visible = !onDownrangePad;
    if (this.eastSpine?.group) this.eastSpine.group.visible = !onDownrangePad;
    if (this.parkingLotGroup) this.parkingLotGroup.visible = !onDownrangePad;

    if (!onDownrangePad) {
      if (this.arCycle3D && typeof this.arCycle3D.update === 'function') {
        this.arCycle3D.update(dt, elapsed);
      }
      if (this.eastSpine && typeof this.eastSpine.update === 'function') {
        this.eastSpine.update(dt, elapsed, showcaseTime);
      }
    }

    if (this.portal) {
      this.portal.update(dt, elapsed);
      this._rangeDoorProgress = this.portal.getProgress();
      this._rangeDoorTarget = this.portal.isOpen() ? 1.0 : 0.0;
    }

    // Animate Desert Range Wind Flags & Outdoor Micro-Foley whenever Bay 02 Range Portal is open
    const ease = this.portal
      ? this.portal.getProgress()
      : (this._rangeDoorProgress || 0);

    if (!this.portal && this._rangeDoorTarget !== undefined) {
      if (this._rangeDoorStartMs !== undefined && Math.abs(this._rangeDoorProgress - this._rangeDoorTarget) > 0.0005) {
        const uWall = THREE.MathUtils.clamp((performance.now() - this._rangeDoorStartMs) / 1450, 0, 1);
        this._rangeDoorProgress = THREE.MathUtils.lerp(this._rangeDoorFrom ?? 0, this._rangeDoorTarget, uWall);
      } else {
        this._rangeDoorProgress = this._rangeDoorTarget;
      }
    }

    const curZone = this.portal?.getCurrentZone?.() || 'bay_vise';
    const inExteriorZone = curZone === 'parking_lot' || curZone === 'firing_line';
    const activeCam = window.__CLEANSHEET_WORLD__?.camera || window.__SPEEDTAC_DEBUG__?.world?.scene?.userData?.camera || null;
    if (this.splatBackdrop && (ease > 0.002 || inExteriorZone) && activeCam) {
      this.splatBackdrop.update(activeCam);
    }

    if (ease > 0.05 || inExteriorZone) {
        // Ripple range wind flags in gentle left-to-right cross-breeze (or engine daily wind when active)
        const t = elapsed || 0;
        const wMph = this._dailyWindMph != null ? this._dailyWindMph : (4.2 + 1.6 * Math.sin(t * 0.45));
        const windDirAngle = wMph >= 0 ? Math.PI : 0; // + = right-to-left (-X), - = left-to-right (+X)
        const windMag = Math.min(1, Math.abs(wMph) / 10);
        for (const kp of this._kitWindPennants) {
          const flutter = Math.sin(t * (3.8 + windMag * 4.5) + kp.phase) * (0.14 + windMag * 0.16)
            + Math.sin(t * 8.2 + kp.phase * 1.7) * 0.05;
          kp.node.rotation.y = kp.baseRotY + windDirAngle + flutter;
          kp.node.rotation.z = -(1 - windMag) * 0.28 + Math.sin(t * 5.2 + kp.phase) * 0.04;
        }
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

        // Occasional distant desert bird call, flag rope tap & muffled adjacent-bay berm gunfire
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
        const inLiveShoot = Boolean(
          window.__SPEEDTAC_DEBUG__?.liveRange?.active ||
          window.__SPEEDTAC_DEBUG__?.dailyRun?.active
        );
        if (!inLiveShoot && this.rangeAtmosphere) {
          this.rangeAtmosphere.update(dt, wMph);
        }
        if (inExteriorZone && !inLiveShoot && t > this._nextDistantGunfireAt) {
          this._nextDistantGunfireAt = t + 6.8 + ((Math.sin(t * 5.3) + 1) * 2.8);
          this._playOutdoorMicroFoley('gunfire');
        }
      }
      if (this.armoryStations) {
        const sunFactor = this.rangeAtmosphere?.getSolarTelemetry?.().sunlightFactor ?? 1.0;
        this.armoryStations.update(dt, activeCam, sunFactor);
      }
  }

  syncV4HardwareOnRifle(build = {}) {
    return this.arCycle3D?.syncV4HardwareOnRifle?.(build) || null;
  }
}

export const CleanSheetObsidianWorld = Bay02World;
