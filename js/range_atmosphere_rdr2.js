// =============================================================================
// SPEED-TAC V4 · RDR2 LIVING SONORAN RANGE ATMOSPHERE & EVERYWHERE-DIRT ENGINE
// =============================================================================
// Owns:
//   1. GPU-instanced wind-bent Sonoran desert grass & brittlebush sharing the
//      live range crosswind vector (+mph -> +X Left in range space).
//   2. Woven burlap sandbags on the firing bench + Layer-2 first-person rest
//      cradle with trickling caliche sand grains on recoil/muzzle blast.
//   3. Everywhere-dirt 3D raycast colliders (desert floor, apron, berms, posts)
//      punching instant vertical supersonic caliche dirt geysers + pebble bursts
//      + wind-drifting dust plumes.
//   4. Continuous Maricopa solar clock (Dawn -> Noon -> Golden Hour -> Floodlit
//      Dusk) with automatic overhead canopy floodlights at dusk.
//   5. Persistent spent 5.56 brass casing accumulation on the concrete pad.
// =============================================================================

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

const SANDBAGS_GLB_URL = './assets/models/v4_hardware/burlap_sandbags.glb';

function hash2(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export const SOLAR_PRESETS = {
  dawn:   { id: 'dawn',   label: 'Dawn',          hour: 6.45 },
  noon:   { id: 'noon',   label: 'High Noon',     hour: 12.25 },
  golden: { id: 'golden', label: 'Golden Hour',   hour: 17.35 },
  dusk:   { id: 'dusk',   label: 'Floodlit Dusk', hour: 19.35 },
};

export const SOLAR_PRESET_ORDER = ['dawn', 'noon', 'golden', 'dusk'];

export class RangeAtmosphereRDR2 {
  constructor({ scene, world = null } = {}) {
    this.scene = scene;
    this.world = world;

    this.group = new THREE.Group();
    this.group.name = 'RangeAtmosphere_RDR2';

    this.fxGroup = new THREE.Group();
    this.fxGroup.name = 'RangeAtmosphere_EverywhereDirtFX';
    this.group.add(this.fxGroup);

    // Unified 2D wind field state (synced from LiveRangeController)
    this.baseWindMph = 6.5;
    this.currentWindMph = 6.5;
    this.elapsed = 0;

    // Maricopa solar clock (hours 6.0 .. 20.5)
    this.solarHour = 12.25; // Start bright Maricopa midday
    this.solarAutoAdvance = false;
    this.solarRateHoursPerSec = 0.012; // ~1 full day cycle in 18 min when enabled
    this._solarUniforms = {
      uTime: { value: 0 },
      uWindX: { value: 6.5 * 0.44704 },
      uWindStrength: { value: 0.45 },
    };

    // Active FX pools
    this._geysers = [];
    this._pebbles = [];
    this._sandGrains = [];
    this._fpSandGrains = [];
    this._raycaster = new THREE.Raycaster();
    this._rayOrigin = new THREE.Vector3();
    this._rayDir = new THREE.Vector3();

    // Persistent brass instanced pool on concrete pad
    this._brassCount = 0;
    this._brassMax = 240;
    this._brassDummy = new THREE.Object3D();

    // Cached procedural textures
    this._burlapTex = null;
    this._burlapBump = null;
    this._dustSpriteTex = null;
    this._sandbagsGlbTemplate = null;
    this._sandbagsGlbLoading = false;
    this._sandbagsGlbCallbacks = [];
    this._sandbagsGlbLoaded = false;

    this._buildTextures();
    this._buildInstancedSonoranGrass();
    this._buildBenchBurlapSandbags();
    this._buildFloodlights();
    this._buildPersistentBrassPool();

    this.setSolarHour(this.solarHour);
  }

  _buildTextures() {
    // 1. Woven burlap jute texture (cross-hatch weave + stitched seam)
    const bc = document.createElement('canvas');
    bc.width = 256;
    bc.height = 256;
    const bg = bc.getContext('2d');
    bg.fillStyle = '#9c835c';
    bg.fillRect(0, 0, 256, 256);

    const bbc = document.createElement('canvas');
    bbc.width = 256;
    bbc.height = 256;
    const bbg = bbc.getContext('2d');
    bbg.fillStyle = '#808080';
    bbg.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y += 4) {
      const shade = 138 + Math.round(hash2(y, 1.3) * 28);
      bg.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.83)}, ${Math.round(shade * 0.58)})`;
      bg.fillRect(0, y, 256, 2);
      bbg.fillStyle = '#b4b4b4';
      bbg.fillRect(0, y, 256, 2);
    }
    for (let x = 0; x < 256; x += 4) {
      const shade = 122 + Math.round(hash2(x, 4.7) * 32);
      bg.fillStyle = `rgba(${shade}, ${Math.round(shade * 0.80)}, ${Math.round(shade * 0.55)}, 0.58)`;
      bg.fillRect(x, 0, 2, 256);
      bbg.fillStyle = 'rgba(220,220,220,0.45)';
      bbg.fillRect(x, 0, 2, 256);
    }
    // Stitched seam across middle
    bg.strokeStyle = 'rgba(58, 44, 28, 0.72)';
    bg.lineWidth = 2;
    bg.setLineDash([6, 4]);
    bg.beginPath();
    bg.moveTo(0, 128);
    bg.lineTo(256, 128);
    bg.stroke();
    bg.setLineDash([]);

    this._burlapTex = new THREE.CanvasTexture(bc);
    this._burlapTex.colorSpace = THREE.SRGBColorSpace;
    this._burlapTex.wrapS = THREE.RepeatWrapping;
    this._burlapTex.wrapT = THREE.RepeatWrapping;
    this._burlapTex.repeat.set(2.5, 2.0);

    this._burlapBump = new THREE.CanvasTexture(bbc);
    this._burlapBump.wrapS = THREE.RepeatWrapping;
    this._burlapBump.wrapT = THREE.RepeatWrapping;
    this._burlapBump.repeat.set(2.5, 2.0);

    // 2. Multi-lobe volumetric caliche dust sprite
    const dc = document.createElement('canvas');
    dc.width = 128;
    dc.height = 128;
    const dg = dc.getContext('2d');
    for (const [ox, oy, r, a] of [
      [64, 64, 56, 0.58],
      [44, 58, 36, 0.36],
      [84, 60, 34, 0.34],
      [64, 42, 34, 0.32],
      [62, 82, 32, 0.28],
    ]) {
      const gr = dg.createRadialGradient(ox, oy, 2, ox, oy, r);
      gr.addColorStop(0.0, `rgba(255,255,255,${a})`);
      gr.addColorStop(0.55, `rgba(244,234,218,${(a * 0.46).toFixed(3)})`);
      gr.addColorStop(1.0, 'rgba(255,255,255,0)');
      dg.fillStyle = gr;
      dg.fillRect(0, 0, 128, 128);
    }
    this._dustSpriteTex = new THREE.CanvasTexture(dc);
  }

  // 1. GPU-instanced Sonoran grass & brittlebush sharing the live wind vector
  _buildInstancedSonoranGrass() {
    // Multi-blade crossed grass tuft geometry (vertex y in [0..0.42])
    const blades = 5;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    let vOff = 0;

    for (let b = 0; b < blades; b++) {
      const ang = (b / blades) * Math.PI + (b % 2) * 0.22;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const w = 0.045;
      const h = 0.30 + (b % 3) * 0.075;
      const lean = 0.055 * (b % 2 === 0 ? 1 : -1);

      // 3-segment curved blade
      const rows = [
        { y: 0.0, halfW: w, xOff: 0 },
        { y: h * 0.52, halfW: w * 0.68, xOff: lean * 0.45 },
        { y: h, halfW: 0.004, xOff: lean },
      ];
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        positions.push(
          -ca * row.halfW + sa * row.xOff, row.y, -sa * row.halfW - ca * row.xOff,
          ca * row.halfW + sa * row.xOff, row.y, sa * row.halfW - ca * row.xOff
        );
        normals.push(0, 1, 0, 0, 1, 0);
        const v = r / 2;
        uvs.push(0, v, 1, v);
      }
      indices.push(
        vOff + 0, vOff + 1, vOff + 2,
        vOff + 1, vOff + 3, vOff + 2,
        vOff + 2, vOff + 3, vOff + 4,
        vOff + 3, vOff + 5, vOff + 4
      );
      vOff += 6;
    }

    const grassGeo = new THREE.BufferGeometry();
    grassGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    grassGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    grassGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    grassGeo.setIndex(indices);

    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xa4945a,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
      fog: false,
    });
    const uniforms = this._solarUniforms;
    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uWindX = uniforms.uWindX;
      shader.uniforms.uWindStrength = uniforms.uWindStrength;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;
           uniform float uWindX;
           uniform float uWindStrength;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           #ifdef USE_INSTANCING
             vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           #else
             vec3 instOrigin = vec3(0.0);
           #endif
           float hFrac = clamp(position.y / 0.42, 0.0, 1.0);
           float gustWave = sin(uTime * (2.6 + uWindStrength * 2.8) + instOrigin.x * 0.24 + instOrigin.z * 0.16)
                          + 0.45 * cos(uTime * 4.3 + instOrigin.x * 0.65 - instOrigin.z * 0.35);
           float windDir = sign(uWindX + 0.0001);
           float bend = (0.04 + uWindStrength * 0.14) * hFrac * hFrac;
           transformed.x += (windDir * bend * (1.0 + 0.42 * gustWave));
           transformed.z += (0.025 * gustWave * hFrac * hFrac);
          `
        );
    };

    const count = 640;
    const inst = new THREE.InstancedMesh(grassGeo, grassMat, count);
    inst.name = 'DesertRange_InstancedSonoranGrass';
    inst.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = [0x9e8f55, 0x877b47, 0xb19c62, 0x737c47, 0x93824d];

    let placed = 0;
    for (let i = 0; i < count * 8 && placed < count; i++) {
      const z = 28.5 + hash2(i, 1.7) * 142.0;
      const xSpread = 16.0 + (z - 25.0) * 0.48;
      const x = (hash2(i, 3.9) - 0.5) * 2.0 * xSpread;
      // Keep mowed central shooting lanes & forward Prone Shooting Mat (Z = 25..136m, |X| < 6.5m) 100% clear of tall grass blades
      if (z < 136.0 && Math.abs(x) < 6.5) continue;
      // Exclude 25m Berm & rubble footprint (X = 1.5..9.8m, Z = 39.2..47.5m)
      if (z > 39.2 && z < 47.5 && x > 1.5 && x < 9.8) continue;
      // Exclude 100m Berm, gravel/rubble shoulders & tie wall (X = -6.5..9.5m, Z = 59.8..70.2m)
      if (z > 59.8 && z < 70.2 && x > -6.5 && x < 9.5) continue;
      // Exclude Flanking Talus & Gravel Mounds along 40m-96m corridor
      if (Math.abs(z - 42.5) < 4.2 && Math.abs(x + 10.8) < 4.2) continue;
      if (Math.abs(z - 46.0) < 4.2 && Math.abs(x - 11.4) < 4.2) continue;
      if (Math.abs(z - 88.0) < 5.2 && Math.abs(x + 15.2) < 5.2) continue;
      if (Math.abs(z - 92.0) < 5.2 && Math.abs(x - 14.8) < 5.2) continue;
      // Exclude 300m Grand Backstop Berm & Talus slope (Z = 135.5..150.5m across X = -39..+36m)
      if (z > 135.5 && z < 150.5 && x > -39.0 && x < 36.0) continue;

      const s = 0.72 + hash2(i, 6.1) * 1.15;
      dummy.position.set(x, 0.0, z);
      dummy.rotation.set(0, hash2(i, 8.3) * Math.PI * 2, 0);
      dummy.scale.set(s, s * (0.85 + hash2(i, 9.7) * 0.55), s);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);

      color.setHex(palette[placed % palette.length]);
      inst.setColorAt(placed, color);
      placed += 1;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.grassInstanced = inst;
    this.group.add(inst);
  }

  // 2. Woven Burlap Sandbags on the Outdoor Shooting Bench + First-Person Sandbag Rest
  _makeSandbagMesh(rx = 0.24, ry = 0.095, rz = 0.16) {
    const geo = new THREE.SphereGeometry(1, 18, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      // Flatten underside & pinch the stitched ends slightly like a stuffed burlap sack
      const pinch = 1.0 - 0.22 * Math.pow(Math.abs(x), 3.0);
      y = y < 0 ? y * 0.58 : y * (0.95 + 0.08 * Math.cos(x * Math.PI));
      const lump = 1.0 + 0.04 * Math.sin(x * 7.0 + z * 5.0);
      pos.setXYZ(i, x * rx * lump, y * ry * pinch, z * rz * pinch * lump);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      map: this._burlapTex,
      bumpMap: this._burlapBump,
      bumpScale: 0.018,
      color: 0xd9c7a3,
      roughness: 0.94,
      metalness: 0.02,
      fog: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.name = 'BurlapSandbag';
    return m;
  }

  _buildBenchBurlapSandbags() {
    const benchGrp = new THREE.Group();
    benchGrp.name = 'DesertRange_ShootingBenchSandbags';

    // Timber + steel shooting bench just outside Bay 02 blast door on firing pad
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f5438, roughness: 0.88, metalness: 0.04, fog: false });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.55, metalness: 0.65, fog: false });

    const top = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.07, 0.86), woodMat);
    top.position.set(0, 0.86, 0);
    benchGrp.add(top);

    for (const [lx, lz] of [[-0.62, -0.34], [0.62, -0.34], [-0.62, 0.34], [0.62, 0.34]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.86, 0.06), steelMat);
      leg.position.set(lx, 0.43, lz);
      benchGrp.add(leg);
    }

    // 3 stacked woven burlap sandbags on the forward edge of the bench (procedural fallback)
    const fallbackBagsGrp = new THREE.Group();
    fallbackBagsGrp.name = 'BenchSandbags_ProceduralFallback';
    const bagBottomL = this._makeSandbagMesh(0.24, 0.088, 0.16);
    bagBottomL.position.set(-0.14, 0.955, 0.16);
    bagBottomL.rotation.y = 0.14;

    const bagBottomR = this._makeSandbagMesh(0.23, 0.085, 0.15);
    bagBottomR.position.set(0.16, 0.952, 0.15);
    bagBottomR.rotation.y = -0.18;

    const bagTop = this._makeSandbagMesh(0.22, 0.082, 0.145);
    bagTop.position.set(0.01, 1.048, 0.16);
    bagTop.rotation.y = 0.04;

    fallbackBagsGrp.add(bagBottomL, bagBottomR, bagTop);
    benchGrp.add(fallbackBagsGrp);
    benchGrp.position.set(0.0, 0.0, 21.85);
    this.benchSandbagsGroup = benchGrp;
    this.group.add(benchGrp);

    // Upgrade bench sandbags with real Blender 5.3 woven burlap GLB
    this._withSandbagsGlb((template) => {
      const benchGlb = template.clone(true);
      benchGlb.name = 'BlenderGLB_BenchBurlapSandbags';
      benchGlb.position.set(0.0, 0.895, 0.16);
      benchGlb.scale.setScalar(1.65);
      benchGlb.traverse((n) => {
        if (!n.isMesh) return;
        n.castShadow = true;
        n.receiveShadow = true;
        if (n.material) {
          n.material = Array.isArray(n.material)
            ? n.material.map((m) => { const c = m.clone(); c.fog = false; return c; })
            : (() => { const c = n.material.clone(); c.fog = false; return c; })();
        }
      });
      fallbackBagsGrp.visible = false;
      benchGrp.add(benchGlb);
    });
  }

  _withSandbagsGlb(onReady) {
    if (this._sandbagsGlbTemplate) {
      onReady(this._sandbagsGlbTemplate);
      return;
    }
    this._sandbagsGlbCallbacks.push(onReady);
    if (this._sandbagsGlbLoading) return;
    this._sandbagsGlbLoading = true;
    try {
      new GLTFLoader().load(
        SANDBAGS_GLB_URL,
        (gltf) => {
          if (!gltf?.scene) return;
          this._sandbagsGlbTemplate = gltf.scene;
          this._sandbagsGlbLoaded = true;
          const cbs = this._sandbagsGlbCallbacks.splice(0);
          for (const cb of cbs) cb(this._sandbagsGlbTemplate);
        },
        undefined,
        () => {
          this._sandbagsGlbCallbacks.length = 0;
        }
      );
    } catch {
      this._sandbagsGlbCallbacks.length = 0;
    }
  }

  /**
   * Builds a Layer-2 First-Person Burlap Sandbag cradle that visibly sits beneath
   * the shouldered rifle handguard when resting in the Sandbag Rest (1.22m) posture.
   */
  createFirstPersonSandbagRest() {
    const restGrp = new THREE.Group();
    restGrp.name = 'LiveRange_FPBurlapSandbags';

    const fallbackFpGrp = new THREE.Group();
    fallbackFpGrp.name = 'FPBurlapSandbags_ProceduralFallback';
    const b1 = this._makeSandbagMesh(0.16, 0.058, 0.105);
    b1.position.set(-0.04, -0.055, 0);
    b1.rotation.y = 0.12;
    const b2 = this._makeSandbagMesh(0.15, 0.054, 0.098);
    b2.position.set(0.06, -0.052, -0.02);
    b2.rotation.y = -0.16;
    const bTop = this._makeSandbagMesh(0.14, 0.048, 0.092);
    bTop.position.set(0.0, 0.0, -0.01);
    fallbackFpGrp.add(b1, b2, bTop);
    restGrp.add(fallbackFpGrp);

    restGrp.position.set(0.02, -0.22, -0.78);
    restGrp.visible = false;
    this._fpSandbagRest = restGrp;

    // Upgrade Layer-2 first-person rest with real Blender 5.3 woven burlap GLB (1:1 scale 0.379m wide)
    this._withSandbagsGlb((template) => {
      const fpGlb = template.clone(true);
      fpGlb.name = 'BlenderGLB_FPBurlapSandbags';
      fpGlb.position.set(0.0, -0.105, -0.01);
      fpGlb.scale.setScalar(1.0);
      fpGlb.traverse((n) => {
        n.layers.set(2);
        if (n.isMesh && n.material) {
          n.material = Array.isArray(n.material)
            ? n.material.map((m) => { const c = m.clone(); c.fog = false; return c; })
            : (() => { const c = n.material.clone(); c.fog = false; return c; })();
        }
      });
      fallbackFpGrp.visible = false;
      restGrp.add(fpGlb);
    });

    return restGrp;
  }

  /**
   * Spawns subtle trickling caliche sand grains from both the world bench bags
   * and (if active) the Layer-2 first-person sandbag rest on recoil impulse.
   */
  triggerSandbagTrickle(intensity = 1.0, fpParent = null) {
    const count = Math.max(6, Math.round(12 * intensity));
    const grainGeo = new THREE.BoxGeometry(0.008, 0.008, 0.008);
    const grainMat = new THREE.MeshBasicMaterial({ color: 0xdec79b, transparent: true, opacity: 0.92, fog: false });

    // World bench trickle
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(grainGeo, grainMat.clone());
      m.position.set(
        (Math.random() - 0.5) * 0.36,
        1.03 + Math.random() * 0.06,
        21.85 + 0.16 + (Math.random() - 0.5) * 0.18
      );
      this.fxGroup.add(m);
      this._sandGrains.push({
        mesh: m,
        vx: (this.currentWindMph || 0) * 0.08 + (Math.random() - 0.5) * 0.25,
        vy: 0.08 + Math.random() * 0.22,
        vz: (Math.random() - 0.5) * 0.18,
        age: 0,
        life: 0.55 + Math.random() * 0.45,
      });
    }

    // First-person Layer-2 sandbag trickle (when resting on sandbags!)
    if (fpParent && this._fpSandbagRest?.visible) {
      const fpGeo = new THREE.BoxGeometry(0.0045, 0.0045, 0.0045);
      for (let i = 0; i < 10; i++) {
        const m = new THREE.Mesh(fpGeo, grainMat.clone());
        m.layers.set(2);
        m.position.set(
          0.02 + (Math.random() - 0.5) * 0.16,
          -0.21 + (Math.random() - 0.5) * 0.03,
          -0.78 + (Math.random() - 0.5) * 0.08
        );
        fpParent.add(m);
        this._fpSandGrains.push({
          parent: fpParent,
          mesh: m,
          vx: (Math.random() - 0.5) * 0.12,
          vy: 0.04 + Math.random() * 0.12,
          vz: (Math.random() - 0.5) * 0.08,
          age: 0,
          life: 0.48 + Math.random() * 0.35,
        });
      }
    }
  }

  // 3. Everywhere-Dirt 3D Raycast & Supersonic Caliche Dirt Geyser + Pebbles
  raycastEverywhereDirt(origin, dir, extraColliders = []) {
    this._rayOrigin.copy(origin);
    this._rayDir.copy(dir).normalize();
    this._raycaster.set(this._rayOrigin, this._rayDir);
    this._raycaster.near = 1.5;
    this._raycaster.far = 360.0;

    const candidates = [];
    if (this.world?.desertRangeGroup) {
      this.world.desertRangeGroup.traverse((obj) => {
        if (!obj.isMesh || !obj.visible) return;
        const n = (obj.name || '').toLowerCase();
        if (n.includes('sky') || n.includes('cloud') || n.includes('shadow') || n.includes('grass') || n.includes('splat')) return;
        candidates.push(obj);
      });
    }
    if (extraColliders?.length) {
      for (const c of extraColliders) if (c) candidates.push(c);
    }

    let hitPoint = null;
    let hitName = 'desert_floor';
    let distance = 0;

    if (candidates.length > 0) {
      const hits = this._raycaster.intersectObjects(candidates, false);
      if (hits.length > 0) {
        hitPoint = hits[0].point.clone();
        hitName = hits[0].object?.name || 'desert_terrain';
        distance = hits[0].distance;
      }
    }

    // Analytic desert floor fallback (y = 0) whenever ray tilts downward
    if (!hitPoint && this._rayDir.y < -0.002) {
      const t = (0.02 - this._rayOrigin.y) / this._rayDir.y;
      if (t > 2.0 && t < 360.0) {
        hitPoint = this._rayOrigin.clone().addScaledVector(this._rayDir, t);
        hitName = 'desert_floor_analytic';
        distance = t;
      }
    }

    // Far berm fallback if aimed level/slightly high over the range
    if (!hitPoint && this._rayDir.z > 0.2) {
      const t = Math.min(260.0, Math.max(28.0, (145.0 - this._rayOrigin.z) / this._rayDir.z));
      hitPoint = this._rayOrigin.clone().addScaledVector(this._rayDir, t);
      hitPoint.y = Math.max(0.25, Math.min(14.0, hitPoint.y));
      hitName = 'backstop_berm';
      distance = t;
    }

    return hitPoint ? { point: hitPoint, surface: hitName, distance } : null;
  }

  spawnCalicheDirtGeyser(hitPos, windMph = this.currentWindMph, scale = 1.0) {
    if (!hitPos || !this.fxGroup) return;
    const windVelX = (windMph || 0) * 0.44704;
    const distBoost = THREE.MathUtils.clamp(Math.max(1.0, (hitPos.z - 15) / 55), 0.75, 2.8) * scale;

    // 1. Tall vertical supersonic caliche geyser core (rises fast then blooms into wind)
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this._dustSpriteTex,
        color: i < 4 ? 0xd9bc92 : (i % 2 === 0 ? 0xc2a178 : 0xa38058),
        transparent: true,
        opacity: 0.90,
        depthWrite: false,
        fog: false,
      });
      const sp = new THREE.Sprite(mat);
      const baseScale = (0.28 + i * 0.08) * distBoost;
      sp.scale.set(baseScale * 0.72, baseScale * (1.25 + (i < 4 ? 0.65 : 0.0)), 1);
      sp.position.set(
        hitPos.x + (Math.random() - 0.5) * 0.25 * distBoost,
        Math.max(0.12, hitPos.y + i * 0.09 * distBoost),
        hitPos.z + (Math.random() - 0.5) * 0.25 * distBoost
      );
      mat.rotation = Math.random() * Math.PI * 2;
      this.fxGroup.add(sp);
      this._geysers.push({
        mesh: sp,
        baseScale,
        vx: windVelX * (0.72 + Math.random() * 0.45) + (Math.random() - 0.5) * 0.45 * distBoost,
        vy: (2.2 + Math.random() * 2.4 - i * 0.14) * Math.min(1.6, distBoost),
        vz: (Math.random() - 0.5) * 0.35 * distBoost,
        baseOpacity: 0.90,
        age: 0,
        life: 1.5 + Math.random() * 0.95,
      });
    }

    // 2. Ballistic caliche pebbles & gravel clods flying up from the impact crater
    const pebGeo = new THREE.DodecahedronGeometry(0.032 * Math.min(1.8, distBoost), 0);
    const pebMat = new THREE.MeshStandardMaterial({ color: 0x7c6244, roughness: 0.95, metalness: 0.04, fog: false });
    for (let i = 0; i < 12; i++) {
      const pm = new THREE.Mesh(pebGeo, pebMat);
      pm.position.set(hitPos.x, Math.max(0.08, hitPos.y + 0.05), hitPos.z);
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.6 + Math.random() * 3.8) * Math.min(1.5, distBoost);
      this.fxGroup.add(pm);
      this._pebbles.push({
        mesh: pm,
        vx: Math.cos(ang) * spd + windVelX * 0.15,
        vy: (3.4 + Math.random() * 4.2) * Math.min(1.4, distBoost),
        vz: Math.sin(ang) * spd,
        spinX: (Math.random() - 0.5) * 18,
        spinY: (Math.random() - 0.5) * 18,
        floorY: Math.max(0.03, hitPos.y),
        age: 0,
        life: 1.15 + Math.random() * 0.55,
      });
    }
  }

  // 4. Overhead Firing-Line Floodlights (ignite automatically at Maricopa Dusk!)
  _buildFloodlights() {
    const flGrp = new THREE.Group();
    flGrp.name = 'DesertRange_CanopyFloodlights';
    this._floodLightGrp = flGrp;
    this._floodHousings = [];
    this._floodLights = [];
    this._floodBulbs = [];

    const fixtureMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.7, fog: false });
    for (const fx of [-4.2, 0.0, 4.2]) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.24), fixtureMat);
      housing.position.set(fx, 4.45, 20.6);
      housing.rotation.x = 0.28;
      housing.visible = false;
      this._floodHousings.push(housing);

      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3d6, fog: false });
      const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.14), bulbMat);
      bulb.position.set(0, -0.072, 0.02);
      bulb.rotation.x = Math.PI * 0.5;
      housing.add(bulb);
      this._floodBulbs.push(bulbMat);

      const pl = new THREE.PointLight(0xffdfb0, 0.0, 42.0, 1.35);
      pl.position.set(fx, 4.2, 22.8);
      flGrp.add(housing, pl);
      this._floodLights.push(pl);
    }
    this.group.add(flGrp);
  }

  // 5. Persistent Spent Brass Casing Pool on Concrete Pad
  _buildPersistentBrassPool() {
    const geo = new THREE.CylinderGeometry(0.006, 0.0065, 0.046, 6);
    geo.rotateZ(Math.PI * 0.5);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xd9a62e,
      roughness: 0.26,
      metalness: 0.88,
      fog: false,
    });
    const inst = new THREE.InstancedMesh(geo, mat, this._brassMax);
    inst.name = 'DesertRange_PersistentSpentBrass';
    inst.count = 0;
    inst.frustumCulled = false;
    this._brassInst = inst;
    this.group.add(inst);
  }

  recordSpentBrass(x = null, z = null) {
    if (!this._brassInst) return;
    const idx = this._brassCount % this._brassMax;
    const bx = x !== null ? x : (0.55 + Math.random() * 1.85);
    const bz = z !== null ? z : (20.4 + Math.random() * 2.2);
    this._brassDummy.position.set(bx, 0.014, bz);
    this._brassDummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    this._brassDummy.scale.setScalar(1.0);
    this._brassDummy.updateMatrix();
    this._brassInst.setMatrixAt(idx, this._brassDummy.matrix);
    this._brassCount += 1;
    this._brassInst.count = Math.min(this._brassMax, this._brassCount);
    this._brassInst.instanceMatrix.needsUpdate = true;
  }

  setSolarPreset(presetId) {
    const p = SOLAR_PRESETS[presetId] || SOLAR_PRESETS.noon;
    this.setSolarHour(p.hour);
    return this.getSolarTelemetry();
  }

  cycleSolarPreset() {
    const cur = this.getSolarTelemetry().phaseId;
    const nextIdx = (SOLAR_PRESET_ORDER.indexOf(cur) + 1) % SOLAR_PRESET_ORDER.length;
    return this.setSolarPreset(SOLAR_PRESET_ORDER[nextIdx]);
  }

  setSolarHour(hour) {
    const h = THREE.MathUtils.clamp(Number(hour) || 12.25, 5.8, 20.4);
    this.solarHour = h;

    // Sun elevation arc across Maricopa sky (sunrise ~6:00, zenith ~12:30, sunset ~19:00)
    const dayFrac = THREE.MathUtils.clamp((h - 6.0) / 13.0, 0, 1);
    const elevRad = Math.sin(dayFrac * Math.PI) * 1.18 + 0.04;
    const azimRad = THREE.MathUtils.lerp(-1.15, 1.15, dayFrac);

    const sunDir = new THREE.Vector3(
      Math.sin(azimRad) * Math.cos(elevRad),
      Math.sin(elevRad),
      Math.cos(azimRad) * Math.cos(elevRad)
    );

    const isDusk = h >= 18.25 || h <= 6.25;
    const isGolden = (h > 6.25 && h < 8.4) || (h > 16.4 && h < 18.25);

    const sunColor = isDusk
      ? new THREE.Color(0x6c84b8)
      : isGolden
        ? new THREE.Color(0xffb464)
        : new THREE.Color(0xfff5e4);
    const sunIntensity = isDusk ? 0.55 : isGolden ? 2.15 : 2.85;

    if (this.world?.desertSunLight) {
      this.world.desertSunLight.position.copy(sunDir).multiplyScalar(75);
      this.world.desertSunLight.color.copy(sunColor);
      this.world.desertSunLight.intensity = sunIntensity;
    }

    // Tint overhead floodlights on at dusk, and keep unattached canopy housings hidden unless dusk!
    const floodIntensity = isDusk ? 26.0 : (h > 17.5 ? THREE.MathUtils.lerp(0, 26.0, (h - 17.5) / 0.85) : 0.0);
    for (const pl of this._floodLights) pl.intensity = floodIntensity;
    if (this._floodHousings) {
      const showHousing = floodIntensity > 1.0 && (typeof document !== 'undefined' && document.body?.classList?.contains('range-mode-active'));
      for (const hs of this._floodHousings) hs.visible = showHousing;
    }
    for (const bm of this._floodBulbs) {
      bm.color.setHex(floodIntensity > 1.0 ? 0xfff3c4 : 0x475569);
    }

    // Subtle sky-dome tint modulation if world desert sky exists
    if (this.world?.desertRangeGroup) {
      const sky = this.world.desertRangeGroup.getObjectByName('DesertRange_SkyDome');
      if (sky?.material) {
        if (isDusk) sky.material.color.setHex(0x3a4668);
        else if (isGolden) sky.material.color.setHex(0xf7c594);
        else sky.material.color.setHex(0xffffff);
      }
    }
  }

  getSolarTelemetry() {
    const h = this.solarHour;
    const phaseId = (h >= 18.25) ? 'dusk' : (h >= 16.4 ? 'golden' : (h < 8.4 ? 'dawn' : 'noon'));
    const labelMap = { dawn: 'Dawn', noon: 'High Noon', golden: 'Golden Hour', dusk: 'Floodlit Dusk' };
    const dayFrac = THREE.MathUtils.clamp((h - 6.0) / 13.0, 0, 1);
    const sunElevationDeg = Math.round(Math.sin(dayFrac * Math.PI) * 68);
    const sunlightFactor = THREE.MathUtils.clamp(Math.sin(dayFrac * Math.PI), 0.18, 1.0);
    const hh = Math.floor(h);
    const mm = Math.floor((h - hh) * 60);
    return {
      hour: Number(h.toFixed(2)),
      clockStr: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
      phaseId,
      phaseName: labelMap[phaseId],
      sunElevationDeg,
      sunlightFactor,
      floodlightsOn: Boolean(this._floodLights[0]?.intensity > 1.0),
    };
  }

  setWindMph(mph) {
    this.currentWindMph = Number(mph) || 0;
    this._solarUniforms.uWindX.value = this.currentWindMph * 0.44704;
    this._solarUniforms.uWindStrength.value = THREE.MathUtils.clamp(Math.abs(this.currentWindMph) / 14.0, 0.08, 1.4);
  }

  update(dt, windMph = null) {
    const sdt = Math.min(0.05, dt || 0.016);
    this.elapsed += sdt;
    this._solarUniforms.uTime.value = this.elapsed;

    if (windMph !== null && Number.isFinite(windMph)) {
      this.setWindMph(windMph);
    }

    if (this.solarAutoAdvance) {
      let nextH = this.solarHour + sdt * this.solarRateHoursPerSec;
      if (nextH > 20.2) nextH = 6.2;
      this.setSolarHour(nextH);
    }

    // Step supersonic caliche dirt geysers
    for (let i = this._geysers.length - 1; i >= 0; i--) {
      const g = this._geysers[i];
      g.age += sdt;
      if (g.age >= g.life) {
        this.fxGroup.remove(g.mesh);
        g.mesh.material?.dispose?.();
        this._geysers.splice(i, 1);
        continue;
      }
      const u = g.age / g.life;
      g.mesh.position.x += g.vx * sdt;
      g.mesh.position.y += g.vy * (1.0 - u * 0.78) * sdt;
      g.mesh.position.z += g.vz * sdt;
      const sx = g.baseScale * (0.72 + u * 2.45);
      const sy = g.baseScale * (1.35 + u * 1.55);
      g.mesh.scale.set(sx, sy, 1);
      g.mesh.material.opacity = g.baseOpacity * Math.sin(Math.min(1, u * 6.0) * Math.PI * 0.5) * Math.pow(1.0 - u, 1.45);
    }

    // Step ballistic pebbles
    for (let i = this._pebbles.length - 1; i >= 0; i--) {
      const p = this._pebbles[i];
      p.age += sdt;
      if (p.age >= p.life) {
        this.fxGroup.remove(p.mesh);
        this._pebbles.splice(i, 1);
        continue;
      }
      p.vy -= 11.8 * sdt;
      p.mesh.position.x += p.vx * sdt;
      p.mesh.position.y += p.vy * sdt;
      p.mesh.position.z += p.vz * sdt;
      if (p.mesh.position.y < p.floorY) {
        p.mesh.position.y = p.floorY;
        p.vy = Math.abs(p.vy) * 0.32;
        p.vx *= 0.62;
        p.vz *= 0.62;
      }
      p.mesh.rotation.x += p.spinX * sdt;
      p.mesh.rotation.y += p.spinY * sdt;
    }

    // Step world sandbag trickle grains
    for (let i = this._sandGrains.length - 1; i >= 0; i--) {
      const s = this._sandGrains[i];
      s.age += sdt;
      if (s.age >= s.life) {
        this.fxGroup.remove(s.mesh);
        s.mesh.material?.dispose?.();
        this._sandGrains.splice(i, 1);
        continue;
      }
      s.vy -= 6.8 * sdt;
      s.mesh.position.x += s.vx * sdt;
      s.mesh.position.y += s.vy * sdt;
      s.mesh.position.z += s.vz * sdt;
      s.mesh.material.opacity = 0.92 * (1.0 - s.age / s.life);
    }

    // Step Layer-2 first-person sandbag trickle grains
    for (let i = this._fpSandGrains.length - 1; i >= 0; i--) {
      const s = this._fpSandGrains[i];
      s.age += sdt;
      if (s.age >= s.life) {
        s.parent?.remove(s.mesh);
        s.mesh.material?.dispose?.();
        this._fpSandGrains.splice(i, 1);
        continue;
      }
      s.vy -= 3.2 * sdt;
      s.mesh.position.x += s.vx * sdt;
      s.mesh.position.y += s.vy * sdt;
      s.mesh.position.z += s.vz * sdt;
      s.mesh.material.opacity = 0.92 * (1.0 - s.age / s.life);
    }
  }
}
