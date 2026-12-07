// Bay 02 Armored Firing-Bay Sectional Blast Door, Spatial Arrival Zones (Parking Lot -> Armory -> Firing Line),
// Photoreal Poly Haven Desert Cyclorama & Control Pill
// U.S. Pat. 11,204,208 B1 * "Stripped carrier only" * "Fit depends on your magazine."

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

export const PORTAL_CONFIG = {
  wallZ: 18.20,          // +Z downrange perimeter of Bay 02, 6.63m ahead of M4 muzzleZ = 11.57
  armoryWallZ: -18.00,   // -Z exterior perimeter of Bay 02 opening onto Arizona Gravel Parking Lot
  armoryDoorHalfW: 2.70, // 5.40m clear walk-in steel Armory doorway (X = -2.70 .. +2.70)
  armoryDoorH: 4.55,     // 4.55m clear vertical doorway throat (Y = 0.00 .. +4.55)
  openHalfW: 6.20,       // 12.40m clear horizontal firing corridor (X = -6.20 .. +6.20)
  openH: 5.76,           // 5.76m clear vertical portal throat (Y = 0.00 .. +5.76)
  animDurationMs: 1100,  // 1.1s smooth mechanical roll-up & hydraulic stroke
};

export const ZONE_KEYFRAMES = {
  parking_lot: {
    pos: [-4.45, 2.52, -36.60],
    look: [0.25, 2.55, -18.20],
    fov: 56,
  },
  bay_vise: {
    pos: [-14.45, 3.48, 9.05],
    look: [0.00, 2.22, 9.05],
    fov: 50,
  },
  firing_line: {
    pos: [-0.22, 2.45, 20.18],
    look: [0.18, 2.02, 32.50],
    fov: 54,
  },
};

// Matches CC0 Poly Haven captures in assets/img/holdtrace/plate_*.jpg (2560x960, horizon at 43.96% from top)
export const LIGHT_PRESETS = {
  midday: {
    id: 'midday',
    label: 'Midday',
    plateUrl: './assets/img/holdtrace/plate_midday.jpg',
    skyTop: '#4c79b4',
    skyMid: '#7eaad6',
    horizonHex: '#dfd8c8',
    sunColor: 0xfff3dc,
    sunIntensity: 1.65,
    sunPos: [-28, 38, 18],
    hemiSky: 0x9ec8f5,
    hemiGround: 0x9a7550,
    hemiIntensity: 0.56,
    plateTint: 0xd8dce2,
    groundTint: 0xa8845e,
  },
  dusk: {
    id: 'dusk',
    label: 'Dusk',
    plateUrl: './assets/img/holdtrace/plate_dusk.jpg',
    skyTop: '#566d88',
    skyMid: '#98a6b2',
    horizonHex: '#e2c294',
    sunColor: 0xffbf75,
    sunIntensity: 1.72,
    sunPos: [38, 16, -12],
    hemiSky: 0x8ea8cc,
    hemiGround: 0x8c643c,
    hemiIntensity: 0.50,
    plateTint: 0xdad2c6,
    groundTint: 0xa27950,
  },
  dawn: {
    id: 'dawn',
    label: 'Dawn',
    plateUrl: './assets/img/holdtrace/plate_dawn.jpg',
    skyTop: '#5b6482',
    skyMid: '#9aa2b8',
    horizonHex: '#dfb59c',
    sunColor: 0xffb894,
    sunIntensity: 1.48,
    sunPos: [-42, 14, 22],
    hemiSky: 0x90a0c6,
    hemiGround: 0x7c6048,
    hemiIntensity: 0.48,
    plateTint: 0xd2cbc8,
    groundTint: 0x96785e,
  },
  overcast: {
    id: 'overcast',
    label: 'Overcast',
    plateUrl: './assets/img/holdtrace/plate_overcast.jpg',
    skyTop: '#7c848f',
    skyMid: '#adb3ba',
    horizonHex: '#c8c6be',
    sunColor: 0xe6ebf2,
    sunIntensity: 0.98,
    sunPos: [-14, 38, 22],
    hemiSky: 0xc2cad6,
    hemiGround: 0x7d7262,
    hemiIntensity: 0.72,
    plateTint: 0xd0d3d6,
    groundTint: 0x948978,
  },
};

function mechanicalEase(t) {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  // Smooth heavy hydraulic S-curve with gentle mechanical detent at start & cushioned top latch
  return u < 0.5
    ? 4 * u * u * u
    : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function cinematicWalkEase(t) {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  // Quintic smoothstep for organic human walk-in & shoulder-step camera motion
  return u * u * u * (u * (u * 6 - 15) + 10);
}

export class BayRangePortal {
  constructor(world) {
    this.world = world;
    this.scene = world.scene;
    this.renderer = world.renderer;

    this.progress = 0.0;
    this.target = 0.0;
    this._animFrom = 0.0;
    this._animStartMs = null;
    this._animDurMs = PORTAL_CONFIG.animDurationMs;
    this._userPinnedOpen = false;
    this._savedStudioCamFar = null;

    // Spatial Zone Tracking ('parking_lot' | 'bay_vise' | 'firing_line')
    this.currentZone = 'bay_vise';
    this._zoneGlide = null;
    this._userSelectedLight = false;

    this.lightPreset = 'midday';
    this._plateTextures = new Map();
    this._zenithTextures = new Map();

    // 3D Node references
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'ObsidianHall_Bay02RangePortal';
    this.rootGroup.position.set(0, 0, PORTAL_CONFIG.wallZ);
    this.scene.add(this.rootGroup);

    this.fallbackGroup = null;
    this.doorPanels = [];
    this.hydraulicRods = [];
    this.safeLensMats = [];
    this.hotLensMats = [];
    this.beaconLightL = null;
    this.beaconLightR = null;

    this.cycloramaMesh = null;
    this.cycloramaMat = null;
    this.zenithMesh = null;
    this.zenithMat = null;
    this.benchTargetsGroup = null;

    // UI Chip references
    this.chipEl = null;
    this._bootUrlHandled = false;

    this._buildProceduralFallbackPortal();
    this._loadSculptedPortalGlb();
  }

  attachToDesertRange(desertRangeGroup) {
    if (!desertRangeGroup) return;
    this._buildPhotorealHorizonCyclorama(desertRangeGroup);
    this._buildBenchPreviewTargets(desertRangeGroup);
    this.setLightPreset(this.lightPreset, { silent: true, fromSystem: true });
  }

  _buildProceduralFallbackPortal() {
    const fg = new THREE.Group();
    fg.name = 'ObsidianHall_PortalFallback';

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.38, metalness: 0.84 });
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x242c3a, roughness: 0.42, metalness: 0.80 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.18 });
    const safeMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const hotMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.08,
      roughness: 0.2,
    });

    const hw = PORTAL_CONFIG.openHalfW;
    const oh = PORTAL_CONFIG.openH;
    for (const sgn of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.96, 8.4, 0.92), frameMat);
      jamb.position.set(sgn * (hw + 0.56), 4.2, 0);
      fg.add(jamb);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry((hw + 1.04) * 2, 2.55, 1.02), frameMat);
    lintel.position.set(0, oh + 1.32, -0.08);
    fg.add(lintel);

    const thresh = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 1.2, 0.028, 0.36), yellowMat);
    thresh.position.set(0, 0.014, -0.28);
    fg.add(thresh);

    const safeBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.10, 0.08), safeMat);
    safeBar.position.set(-0.65, oh + 0.32, -0.62);
    const hotBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.10, 0.08), hotMat);
    hotBar.position.set(0.65, oh + 0.32, -0.62);
    fg.add(safeBar, hotBar);
    this.safeLensMats.push(safeMat);
    this.hotLensMats.push(hotMat);

    const panelH = oh / 4;
    this.doorPanels = [];
    for (let i = 0; i < 4; i++) {
      const pNode = new THREE.Group();
      pNode.position.set(0, i * panelH, -0.24);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.16, panelH - 0.03, 0.14), panelMat);
      slab.position.set(0, panelH * 0.5, 0);
      pNode.add(slab);
      fg.add(pNode);
      this.doorPanels.push({ node: pNode, baseY: i * panelH, baseZ: -0.24, idx: i });
    }

    this.beaconLightL = new THREE.PointLight(0xff4d29, 0.0, 9.5, 1.4);
    this.beaconLightL.position.set(-4.85, 6.22, -1.15);
    this.beaconLightR = new THREE.PointLight(0xff4d29, 0.0, 9.5, 1.4);
    this.beaconLightR.position.set(4.85, 6.22, -1.15);
    this.rootGroup.add(this.beaconLightL, this.beaconLightR);

    this.fallbackGroup = fg;
    this.rootGroup.add(fg);
  }

  _loadSculptedPortalGlb() {
    new GLTFLoader().load(
      './assets/models/bay02_range_door_portal.glb?v=20261206b',
      (gltf) => {
        const sceneRoot = gltf?.scene;
        if (!sceneRoot) return;
        sceneRoot.name = 'ObsidianHall_SculptedBay02Portal';

        const panels = [];
        const rods = [];
        const safeMats = [];
        const hotMats = [];

        sceneRoot.traverse((node) => {
          if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
            if (node.material && typeof node.material.clone === 'function') {
              node.material = node.material.clone();
            }
            if (node.name === 'Beacon_SafeLens' && node.material) {
              node.material.emissive = new THREE.Color(0x10b981);
              safeMats.push(node.material);
            } else if (node.name === 'Beacon_HotLens' && node.material) {
              node.material.emissive = new THREE.Color(0xff3b1f);
              hotMats.push(node.material);
            }
          }
        });

        for (let i = 0; i < 4; i++) {
          const pNode = sceneRoot.getObjectByName(`DoorPanel_${i}`);
          if (pNode) {
            panels.push({
              node: pNode,
              baseY: pNode.position.y,
              baseZ: pNode.position.z,
              idx: i,
            });
          }
        }
        for (const side of ['L', 'R']) {
          const rNode = sceneRoot.getObjectByName(`HydraulicRod_${side}`);
          if (rNode) {
            rods.push({
              node: rNode,
              baseY: rNode.position.y,
            });
          }
        }

        if (this.fallbackGroup) {
          this.fallbackGroup.visible = false;
        }
        this.doorPanels = panels;
        this.hydraulicRods = rods;
        if (safeMats.length) this.safeLensMats = safeMats;
        if (hotMats.length) this.hotLensMats = hotMats;

        this.rootGroup.add(sceneRoot);
        this._applyMechanicalPose(mechanicalEase(this.progress), 0);
      },
      undefined,
      (err) => {
        console.warn('[SpeedTacPortal] Keeping procedural portal fallback:', err);
      }
    );
  }

  _buildZenithTexture(presetObj) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 512;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.00, presetObj.skyTop);
    grad.addColorStop(0.52, presetObj.skyMid);
    grad.addColorStop(0.84, presetObj.horizonHex);
    grad.addColorStop(1.00, presetObj.horizonHex);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _getOrLoadPlateTexture(presetId) {
    const spec = LIGHT_PRESETS[presetId] || LIGHT_PRESETS.midday;
    if (this._plateTextures.has(spec.id)) {
      return this._plateTextures.get(spec.id);
    }
    const loader = new THREE.TextureLoader();
    const tex = loader.load(spec.plateUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.MirroredRepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if (this.renderer?.capabilities) {
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    }
    this._plateTextures.set(spec.id, tex);
    return tex;
  }

  _getOrBuildZenithTexture(presetId) {
    const spec = LIGHT_PRESETS[presetId] || LIGHT_PRESETS.midday;
    if (!this._zenithTextures.has(spec.id)) {
      this._zenithTextures.set(spec.id, this._buildZenithTexture(spec));
    }
    return this._zenithTextures.get(spec.id);
  }

  _buildPhotorealHorizonCyclorama(desertRangeGroup) {
    for (const legacyName of [
      'DesertRange_MountainsFar',
      'DesertRange_MountainsMid',
      'DesertRange_MountainsNear',
      'DesertRange_SkyVault',
    ]) {
      const oldObj = desertRangeGroup.getObjectByName(legacyName);
      if (oldObj) oldObj.visible = false;
    }

    // 1. Upper Seamless 360-Deg Atmospheric Sky Dome (DesertRange_ZenithVault)
    const zenithGeo = new THREE.SphereGeometry(318, 56, 32);
    this.zenithMat = new THREE.MeshBasicMaterial({
      map: this._getOrBuildZenithTexture(this.lightPreset),
      color: new THREE.Color(0xd8dce2),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.zenithMesh = new THREE.Mesh(zenithGeo, this.zenithMat);
    this.zenithMesh.name = 'DesertRange_ZenithVault';
    this.zenithMesh.position.set(0, -6.0, 8.0);
    this.zenithMesh.renderOrder = -3;
    desertRangeGroup.add(this.zenithMesh);

    // 2. Full 360-Deg Curved Poly Haven Desert Horizon Cyclorama (R = 266m behind the 74m-252m 3D Gaussian Splats!)
    // Covers BOTH the +Z Outdoor Firing Range AND the -Z Arizona Gravel Parking Lot seamlessly!
    const radius = 266.0;
    const cylHeight = 132.0;
    const horizonV = 1.0 - 0.4396; // 0.5604
    const targetHorizonY = 5.45;
    const centerY = targetHorizonY - (horizonV - 0.5) * cylHeight;

    const segTheta = 160;
    const segY = 24;
    const cylGeo = new THREE.CylinderGeometry(
      radius,
      radius,
      cylHeight,
      segTheta,
      segY,
      true,
      -Math.PI,
      Math.PI * 2.0
    );

    const pos = cylGeo.attributes.position;
    const uv = cylGeo.attributes.uv;
    const colors = new Float32Array(pos.count * 4);

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const angle = Math.atan2(vx, vz); // -PI .. +PI
      // Mirrored 2x wrap around 360 deg so MirroredRepeatWrapping produces zero vertical seam anywhere!
      const uRaw = 0.5 - (angle / Math.PI) * 1.0;
      const vRaw = (vy / cylHeight) + 0.5;
      uv.setXY(i, uRaw, THREE.MathUtils.clamp(vRaw, 0.004, 0.996));

      const topFade = 1.0 - THREE.MathUtils.smoothstep(vRaw, 0.85, 0.992);
      const botFade = THREE.MathUtils.smoothstep(vRaw, 0.015, 0.165);
      const alpha = topFade * botFade;
      colors[i * 4 + 0] = 1.0;
      colors[i * 4 + 1] = 1.0;
      colors[i * 4 + 2] = 1.0;
      colors[i * 4 + 3] = alpha;
    }
    cylGeo.setAttribute('color', new THREE.BufferAttribute(colors, 4));

    this.cycloramaMat = new THREE.MeshBasicMaterial({
      map: this._getOrLoadPlateTexture(this.lightPreset),
      color: new THREE.Color(LIGHT_PRESETS[this.lightPreset].plateTint),
      vertexColors: true,
      transparent: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });

    this.cycloramaMesh = new THREE.Mesh(cylGeo, this.cycloramaMat);
    this.cycloramaMesh.name = 'DesertRange_HorizonCyclorama';
    this.cycloramaMesh.position.set(0, centerY, 8.0);
    this.cycloramaMesh.renderOrder = -2;
    desertRangeGroup.add(this.cycloramaMesh);

    setTimeout(() => {
      for (const key of Object.keys(LIGHT_PRESETS)) {
        this._getOrLoadPlateTexture(key);
      }
    }, 350);
  }

  _buildBenchPreviewTargets(desertRangeGroup) {
    const grp = new THREE.Group();
    grp.name = 'DesertRange_BenchPreviewTargets';

    const standMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.52, metalness: 0.78, fog: false });
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      emissive: 0x1e293b,
      emissiveIntensity: 0.14,
      roughness: 0.58,
      metalness: 0.22,
      side: THREE.DoubleSide,
      fog: false,
    });
    const bullMat = new THREE.MeshBasicMaterial({ color: 0xea580c, side: THREE.DoubleSide, fog: false });

    const eyeZ = 4.29;
    const sightY = 3.36;
    const specs = [
      { zDist: 34.2, yawDeg: 6.2, rad: 0.56, ipsc: false },
      { zDist: 54.0, yawDeg: 0.0, rad: 0.85, ipsc: false },
      { zDist: 126.0, yawDeg: -5.6, rad: 1.85, ipsc: true },
    ];

    for (const sp of specs) {
      const yaw = THREE.MathUtils.degToRad(sp.yawDeg);
      const tz = eyeZ + sp.zDist;
      const tx = Math.sin(yaw) * sp.zDist;
      const node = new THREE.Group();
      node.position.set(tx, 0, tz);

      const postH = Math.max(0.6, sightY - sp.rad * 0.85);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(sp.rad * 0.09, sp.rad * 0.12, postH, 10), standMat);
      post.position.y = postH * 0.5;
      node.add(post);

      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(sp.rad * 2.2, sp.rad * 0.12, sp.rad * 0.12), standMat);
      crossbar.position.y = sightY + sp.rad * 1.05;
      node.add(crossbar);

      if (sp.ipsc) {
        const torso = new THREE.Mesh(new THREE.BoxGeometry(sp.rad * 1.45, sp.rad * 1.75, 0.05), plateMat);
        torso.position.y = sightY;
        const head = new THREE.Mesh(new THREE.BoxGeometry(sp.rad * 0.62, sp.rad * 0.62, 0.05), plateMat);
        head.position.y = sightY + sp.rad * 1.15;
        node.add(torso, head);
      } else {
        const gong = new THREE.Mesh(new THREE.CylinderGeometry(sp.rad, sp.rad, 0.04, 28), plateMat);
        gong.rotation.x = Math.PI * 0.5;
        gong.position.y = sightY;
        node.add(gong);
      }
      const centerSpot = new THREE.Mesh(new THREE.CircleGeometry(sp.rad * 0.24, 20), bullMat);
      centerSpot.position.set(0, sightY, -0.032);
      centerSpot.rotation.y = Math.PI;
      node.add(centerSpot);

      grp.add(node);
    }

    this.benchTargetsGroup = grp;
    desertRangeGroup.add(grp);
  }

  _playHydraulicDoorSound(opening = true) {
    try {
      const ctx = this.world?.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;

      const latchOsc = ctx.createOscillator();
      const latchGain = ctx.createGain();
      latchOsc.type = 'triangle';
      latchOsc.frequency.setValueAtTime(opening ? 420 : 310, now);
      latchOsc.frequency.exponentialRampToValueAtTime(115, now + 0.09);
      latchGain.gain.setValueAtTime(0.055, now);
      latchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.10);
      latchOsc.connect(latchGain);
      latchGain.connect(ctx.destination);
      latchOsc.start(now);
      latchOsc.stop(now + 0.11);

      const pump = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const pGain = ctx.createGain();
      pump.type = 'sawtooth';
      sub.type = 'sine';
      pump.frequency.setValueAtTime(opening ? 58 : 74, now + 0.04);
      pump.frequency.linearRampToValueAtTime(opening ? 86 : 48, now + 1.02);
      sub.frequency.setValueAtTime(38, now + 0.04);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(220, now);
      pGain.gain.setValueAtTime(0.0005, now);
      pGain.gain.linearRampToValueAtTime(0.085, now + 0.14);
      pGain.gain.setValueAtTime(0.070, now + 0.88);
      pGain.gain.exponentialRampToValueAtTime(0.0005, now + 1.12);
      pump.connect(lp);
      sub.connect(lp);
      lp.connect(pGain);
      pGain.connect(ctx.destination);
      pump.start(now + 0.03);
      sub.start(now + 0.03);
      pump.stop(now + 1.14);
      sub.stop(now + 1.14);

      const endT = now + 1.05;
      const thud = ctx.createOscillator();
      const tGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(opening ? 92 : 68, endT);
      thud.frequency.exponentialRampToValueAtTime(32, endT + 0.13);
      tGain.gain.setValueAtTime(0.065, endT);
      tGain.gain.exponentialRampToValueAtTime(0.0001, endT + 0.14);
      thud.connect(tGain);
      tGain.connect(ctx.destination);
      thud.start(endT);
      thud.stop(endT + 0.15);
    } catch (_) {
      // Optional procedural audio
    }
  }

  _playGravelFootstepsSound(durationSec = 1.2, onConcrete = false) {
    try {
      const ctx = this.world?.audio?.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const steps = Math.max(2, Math.round(durationSec * 2.4));
      const now = ctx.currentTime;
      for (let i = 0; i < steps; i++) {
        const t0 = now + i * (durationSec / steps) * 0.92;
        const len = Math.floor(ctx.sampleRate * 0.075);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let k = 0; k < len; k++) {
          const env = Math.exp(-k / (ctx.sampleRate * (onConcrete ? 0.016 : 0.028)));
          d[k] = (Math.random() * 2 - 1) * env;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = onConcrete ? (920 + (i % 2) * 140) : (1480 + (i % 2) * 210);
        bp.Q.value = onConcrete ? 1.4 : 0.85;
        const g = ctx.createGain();
        g.gain.value = onConcrete ? 0.035 : 0.048;
        src.connect(bp);
        bp.connect(g);
        g.connect(ctx.destination);
        src.start(t0);
      }
    } catch (_) { /* optional footsteps foley */ }
  }

  _syncStudioCameraFar(needLongFar) {
    const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
    const cam = dbg?.camera;
    const inFirstPersonRange = Boolean(
      dbg?.liveRange?.active ||
      dbg?.dailyRun?.active ||
      document.body.classList.contains('range-mode-active') ||
      document.body.classList.contains('daily-run-active')
    );
    if (!cam || inFirstPersonRange) return;

    if (needLongFar) {
      if (this._savedStudioCamFar === null) {
        this._savedStudioCamFar = cam.far;
      }
      if (cam.far < 520) {
        cam.far = 520;
        cam.updateProjectionMatrix();
      }
      if (dbg?.cinemaPass?.uniforms?.uNearFar?.value) {
        dbg.cinemaPass.uniforms.uNearFar.value.y = 520.0;
      }
    } else if (this._savedStudioCamFar !== null) {
      cam.far = Math.max(this._savedStudioCamFar, 520);
      cam.updateProjectionMatrix();
      if (dbg?.cinemaPass?.uniforms?.uNearFar?.value) {
        dbg.cinemaPass.uniforms.uNearFar.value.y = cam.far;
      }
      this._savedStudioCamFar = null;
    }
  }

  _exitBlockingModesIfNeeded({ keepLiveRange = false } = {}) {
    const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
    if (!dbg) return;
    if (!keepLiveRange && dbg.liveRange?.active && typeof dbg.liveRange.exit === 'function') {
      dbg.liveRange.exit();
    }
    if (dbg.dailyRun?.active && typeof dbg.dailyRun.exit === 'function') {
      dbg.dailyRun.exit();
    }
    if (dbg.joyride?.active && typeof dbg.joyride.exit === 'function') {
      dbg.joyride.exit();
    }
    if (dbg.storyDirector?.active && typeof dbg.storyDirector.stop === 'function') {
      dbg.storyDirector.stop();
    }
    if (dbg.iglooAtmos) {
      dbg.iglooAtmos.scrollModeActive = false;
    }
  }

  _commitCameraToHost(posArr, lookArr, fov) {
    const dbg = window.__CLEANSHEET_WORLD__;
    if (dbg && typeof dbg.setCamera === 'function') {
      const wasUpdating = this._updating;
      this._updating = true;
      try {
        dbg.setCamera(posArr, lookArr, fov);
      } finally {
        this._updating = wasUpdating;
      }
    } else if (dbg?.camera) {
      dbg.camera.position.set(posArr[0], posArr[1], posArr[2]);
      dbg.camera.lookAt(lookArr[0], lookArr[1], lookArr[2]);
      dbg.camera.fov = fov;
      dbg.camera.updateProjectionMatrix();
    }
  }

  _beginSplineGlide({ posWaypoints, lookWaypoints, endFov, durationMs, targetZone, instant = false }) {
    const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
    const endPos = posWaypoints[posWaypoints.length - 1];
    const endLook = lookWaypoints[lookWaypoints.length - 1];

    this.currentZone = targetZone;
    this._syncStudioCameraFar(
      targetZone !== 'bay_vise' || this.target > 0.5 || this.progress > 0.01
    );

    if (instant || !dbg?.camera) {
      this._zoneGlide = null;
      this._commitCameraToHost(endPos, endLook, endFov);
      this.world?.syncExteriorZoneState?.(this.currentZone, mechanicalEase(this.progress));
      this._syncChipUi();
      return true;
    }

    const posCurve = new THREE.CatmullRomCurve3(
      posWaypoints.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false,
      'catmullrom',
      0.42
    );
    const lookCurve = new THREE.CatmullRomCurve3(
      lookWaypoints.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false,
      'catmullrom',
      0.42
    );

    this._zoneGlide = {
      posCurve,
      lookCurve,
      endPos: endPos.slice(),
      endLook: endLook.slice(),
      startFov: dbg.camera.fov || 48,
      endFov,
      startMs: performance.now(),
      durationMs: Math.max(80, durationMs),
      targetZone,
    };
    this._syncChipUi();
    return true;
  }

  getCurrentZone() {
    if (this._zoneGlide?.targetZone) {
      return this._zoneGlide.targetZone;
    }
    const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
    if (dbg?.liveRange?.active || dbg?.dailyRun?.active) {
      return 'firing_line';
    }
    const camZ = dbg?.camera?.position?.z;
    if (typeof camZ === 'number') {
      if (camZ < PORTAL_CONFIG.armoryWallZ - 0.15) return 'parking_lot';
      if (camZ > PORTAL_CONFIG.wallZ + 0.15) return 'firing_line';
      if (this.currentZone === 'parking_lot' && camZ > PORTAL_CONFIG.armoryWallZ + 1.5) {
        this.currentZone = 'bay_vise';
      } else if (this.currentZone === 'firing_line' && camZ < PORTAL_CONFIG.wallZ - 1.5) {
        this.currentZone = 'bay_vise';
      }
    }
    return this.currentZone;
  }

  flyToParkingLot(opts = {}) {
    const instant = Boolean(opts.instant);
    this._exitBlockingModesIfNeeded();

    // Default Parking Lot arrival to warm Maricopa golden-hour unless user explicitly picked a preset
    if (!this._userSelectedLight && !opts.preserveLight) {
      this.setLightPreset(opts.lightPreset || 'dusk', { silent: true, fromSystem: true });
    }

    if (this.world?.desertRangeGroup) {
      this.world.desertRangeGroup.visible = true;
    }
    if (this.world?.parkingLotGroup) {
      this.world.parkingLotGroup.visible = true;
    }
    this.world?._startOutdoorAmbientSound?.();

    const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
    const curPos = dbg?.camera ? dbg.camera.position.toArray() : ZONE_KEYFRAMES.bay_vise.pos;
    const curDir = new THREE.Vector3(0, 0, 1);
    if (dbg?.camera) dbg.camera.getWorldDirection(curDir);
    const curLook = [
      curPos[0] + curDir.x * 8.0,
      curPos[1] + curDir.y * 8.0,
      curPos[2] + curDir.z * 8.0,
    ];

    const dest = ZONE_KEYFRAMES.parking_lot;
    const posPts = curPos[2] > -16.5
      ? [
          curPos,
          [-0.25, 2.34, -15.60],
          [-0.55, 2.26, -21.50],
          dest.pos,
        ]
      : [curPos, dest.pos];
    const lookPts = [
      curLook,
      [0.05, 2.30, -18.00],
      dest.look,
    ];

    if (!instant && !opts.silent) {
      this._playGravelFootstepsSound(1.05, false);
    }

    return this._beginSplineGlide({
      posWaypoints: posPts,
      lookWaypoints: lookPts,
      endFov: opts.fov || dest.fov,
      durationMs: Number(opts.durationMs) > 0 ? Number(opts.durationMs) : 1150,
      targetZone: 'parking_lot',
      instant,
    });
  }

  walkIntoArmory(opts = {}) {
    const instant = Boolean(opts.instant);
    this._exitBlockingModesIfNeeded();

    const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
    const curPos = dbg?.camera ? dbg.camera.position.toArray() : ZONE_KEYFRAMES.parking_lot.pos;
    const curDir = new THREE.Vector3(0, 0, 1);
    if (dbg?.camera) dbg.camera.getWorldDirection(curDir);
    const curLook = [
      curPos[0] + curDir.x * 8.0,
      curPos[1] + curDir.y * 8.0,
      curPos[2] + curDir.z * 8.0,
    ];

    const dest = ZONE_KEYFRAMES.bay_vise;
    let posPts;
    let lookPts;
    if (curPos[2] < PORTAL_CONFIG.armoryWallZ + 0.5) {
      // Smooth 1.4s walk-in glide from gravel lot straight through open steel Armory doorway to Bay 02 Vise!
      posPts = [
        curPos,
        [-0.20, 2.24, -19.40],
        [-0.10, 2.30, -15.60],
        [-1.30, 2.50, -3.80],
        dest.pos,
      ];
      lookPts = [
        curLook,
        [0.00, 2.32, -10.50],
        [0.00, 2.36, 5.20],
        dest.look,
      ];
    } else if (curPos[2] > PORTAL_CONFIG.wallZ - 0.5) {
      // Stepping back inside from outdoor Firing Point Pad to Bay 02 Vise
      posPts = [
        curPos,
        [-0.85, 2.52, 16.40],
        [-1.95, 2.65, 9.80],
        dest.pos,
      ];
      lookPts = [
        curLook,
        [0.00, 2.38, 8.20],
        dest.look,
      ];
    } else {
      posPts = [curPos, dest.pos];
      lookPts = [curLook, dest.look];
    }

    if (!instant && !opts.silent) {
      this._playGravelFootstepsSound(1.35, true);
    }

    return this._beginSplineGlide({
      posWaypoints: posPts,
      lookWaypoints: lookPts,
      endFov: opts.fov || dest.fov,
      durationMs: Number(opts.durationMs) > 0 ? Number(opts.durationMs) : 1400,
      targetZone: 'bay_vise',
      instant,
    });
  }

  stepToFiringLine(opts = {}) {
    const instant = Boolean(opts.instant);
    this._exitBlockingModesIfNeeded({ keepLiveRange: true });

    // Ensure Bay 02 blast door rolls open ahead of the shooter
    this.openDoor({
      instant,
      fromUser: true,
      frameCamera: false,
      silent: opts.silent,
    });

    const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
    const curPos = dbg?.camera ? dbg.camera.position.toArray() : ZONE_KEYFRAMES.bay_vise.pos;
    const curDir = new THREE.Vector3(0, 0, 1);
    if (dbg?.camera) dbg.camera.getWorldDirection(curDir);
    const curLook = [
      curPos[0] + curDir.x * 10.0,
      curPos[1] + curDir.y * 10.0,
      curPos[2] + curDir.z * 10.0,
    ];

    const dest = ZONE_KEYFRAMES.firing_line;
    let posPts;
    let lookPts;
    if (curPos[2] < PORTAL_CONFIG.armoryWallZ) {
      posPts = [
        curPos,
        [0.00, 2.32, -16.50],
        [-1.35, 2.55, 6.20],
        [-0.55, 2.48, 17.60],
        dest.pos,
      ];
      lookPts = [
        curLook,
        [0.00, 2.40, 12.00],
        [0.25, 2.28, 30.00],
        dest.look,
      ];
    } else if (curPos[2] < PORTAL_CONFIG.wallZ) {
      // Smooth 1.2s glide past M4 muzzle (Z = 11.57m) and open blast door (Z = 18.2m) onto sunlit Firing Point Pad!
      posPts = [
        curPos,
        [-1.35, 2.62, 11.60],
        [-0.52, 2.48, 17.90],
        dest.pos,
      ];
      lookPts = [
        curLook,
        [0.15, 2.34, 24.00],
        dest.look,
      ];
    } else {
      posPts = [curPos, dest.pos];
      lookPts = [curLook, dest.look];
    }

    if (!instant && !opts.silent) {
      this._playGravelFootstepsSound(1.15, true);
    }

    return this._beginSplineGlide({
      posWaypoints: posPts,
      lookWaypoints: lookPts,
      endFov: opts.fov || dest.fov,
      durationMs: Number(opts.durationMs) > 0 ? Number(opts.durationMs) : 1200,
      targetZone: 'firing_line',
      instant,
    });
  }

  focusPortal(opts = {}) {
    const dbg = window.__CLEANSHEET_WORLD__;
    if (!dbg || typeof dbg.setCamera !== 'function') return;
    if (dbg.liveRange?.active || dbg.dailyRun?.active || dbg.joyride?.active || dbg.storyDirector?.active) return;

    const targetPos = opts.pos || [-2.92, 3.24, 4.45];
    const targetLook = opts.look || [0.35, 2.38, 22.0];
    const targetFov = opts.fov || 48;

    this._zoneGlide = null;
    this.currentZone = 'bay_vise';
    this._commitCameraToHost(targetPos, targetLook, targetFov);
    this._syncStudioCameraFar(this.target > 0.5 || this.progress > 0.01);
    this._syncChipUi();
  }

  openDoor(opts = {}) {
    const instant = Boolean(opts.instant);
    if (opts.fromUser) this._userPinnedOpen = true;

    const wasAlreadyOpen = this.target >= 0.99 && this.progress >= 0.99;
    this._animFrom = this.progress;
    this.target = 1.0;
    this._animDurMs = Number(opts.durationMs) > 0 ? Number(opts.durationMs) : PORTAL_CONFIG.animDurationMs;
    this._animStartMs = instant ? null : performance.now();
    if (instant) {
      this.progress = 1.0;
    }

    if (this.world?.desertRangeGroup) {
      this.world.desertRangeGroup.visible = true;
    }
    this._syncStudioCameraFar(true);

    if (!wasAlreadyOpen && !opts.silent) {
      this._playHydraulicDoorSound(true);
      this.world?._startOutdoorAmbientSound?.();
    }

    if (opts.frameCamera !== false && this.getCurrentZone() === 'bay_vise') {
      const dbg = window.__CLEANSHEET_WORLD__;
      const inFirstPerson = Boolean(dbg?.liveRange?.active || dbg?.dailyRun?.active);
      if (!inFirstPerson && dbg?.camera) {
        const dir = new THREE.Vector3();
        dbg.camera.getWorldDirection(dir);
        if (opts.frameCamera === true || dir.z < 0.35 || dbg.camera.position.z > 9.5) {
          this.focusPortal({ instant });
        }
      }
    }

    if (instant) {
      this._applyMechanicalPose(1.0, 0);
    }
    this._syncChipUi();
    return true;
  }

  closeDoor(opts = {}) {
    if (this._userPinnedOpen && !opts.fromUser && !opts.force) {
      this._syncStudioCameraFar(true);
      this._syncChipUi();
      return false;
    }
    if (opts.fromUser || opts.force) {
      this._userPinnedOpen = false;
    }

    const instant = Boolean(opts.instant);
    const wasAlreadyClosed = this.target <= 0.01 && this.progress <= 0.01;
    this._animFrom = this.progress;
    this.target = 0.0;
    this._animDurMs = Number(opts.durationMs) > 0 ? Number(opts.durationMs) : PORTAL_CONFIG.animDurationMs;
    this._animStartMs = instant ? null : performance.now();
    if (instant) {
      this.progress = 0.0;
      if (this.getCurrentZone() === 'bay_vise') {
        this._syncStudioCameraFar(false);
      }
    }

    if (!wasAlreadyClosed && !opts.silent) {
      this._playHydraulicDoorSound(false);
      if (this.getCurrentZone() === 'bay_vise') {
        this.world?._stopOutdoorAmbientSound?.();
      }
    }

    if (opts.frameCamera === true) {
      this.focusPortal({ instant });
    }

    if (instant) {
      this._applyMechanicalPose(0.0, 0);
    }
    this._syncChipUi();
    return true;
  }

  toggleDoor(opts = {}) {
    if (this.isOpen()) {
      return this.closeDoor({ ...opts, fromUser: true });
    }
    return this.openDoor({ ...opts, fromUser: true, frameCamera: opts.frameCamera ?? true });
  }

  isOpen() {
    return this.target > 0.5;
  }

  getProgress() {
    return this.progress;
  }

  getLightPreset() {
    return this.lightPreset;
  }

  setTimeOfDay(presetName, opts = {}) {
    return this.setLightPreset(presetName, opts);
  }

  setLightPreset(presetName, opts = {}) {
    const key = String(presetName || '').toLowerCase();
    const spec = LIGHT_PRESETS[key] || LIGHT_PRESETS.midday;
    this.lightPreset = spec.id;
    if (!opts.fromSystem) {
      this._userSelectedLight = true;
    }

    if (this.cycloramaMat) {
      this.cycloramaMat.map = this._getOrLoadPlateTexture(spec.id);
      this.cycloramaMat.color.setHex(spec.plateTint);
      this.cycloramaMat.needsUpdate = true;
    }
    if (this.zenithMat) {
      this.zenithMat.map = this._getOrBuildZenithTexture(spec.id);
      this.zenithMat.needsUpdate = true;
    }

    this.world?.splatBackdrop?.setLightPreset?.(spec.id);
    this.world?.updateDesertEnvironmentMap?.(spec);

    const ease = mechanicalEase(this.progress);
    const outdoorFactor = this.getCurrentZone() !== 'bay_vise' ? 1.0 : ease;

    if (this.world?.desertSun) {
      this.world.desertSun.color.setHex(spec.sunColor);
      this.world.desertSun.position.set(spec.sunPos[0], spec.sunPos[1], spec.sunPos[2]);
      this.world.desertSun.intensity = spec.sunIntensity * outdoorFactor;
    }
    if (this.world?.desertHemi) {
      this.world.desertHemi.color.setHex(spec.hemiSky);
      this.world.desertHemi.groundColor.setHex(spec.hemiGround);
      this.world.desertHemi.intensity = spec.hemiIntensity * outdoorFactor;
    }

    for (const grp of [this.world?.desertRangeGroup, this.world?.parkingLotGroup]) {
      if (!grp) continue;
      for (const gName of ['DesertRange_Ground', 'DesertRange_CalicheApron', 'AZParkingLot_GravelGround']) {
        const m = grp.getObjectByName(gName);
        if (m?.material?.color) {
          m.material.color.setHex(spec.groundTint);
        }
      }
    }

    if (!opts.silent) {
      this._syncChipUi();
    }
    return spec.id;
  }

  _applyMechanicalPose(ease, elapsed = 0) {
    // 1. Roll / telescope the 4 heavy horizontal ribbed blast-door panels upward clear of the sky throat
    for (const p of this.doorPanels) {
      const localU = THREE.MathUtils.clamp((ease * 1.12) - p.idx * 0.035, 0, 1);
      const stowedY = 8.95 + p.idx * 0.16;
      const stowedZ = p.baseZ - 0.14 - p.idx * 0.065;
      p.node.position.y = THREE.MathUtils.lerp(p.baseY, stowedY, localU);
      p.node.position.z = THREE.MathUtils.lerp(p.baseZ, stowedZ, THREE.MathUtils.smoothstep(localU, 0.55, 1.0));
      p.node.rotation.x = THREE.MathUtils.smoothstep(localU, 0.62, 1.0) * -0.16;
      p.node.visible = localU < 0.985;
    }

    // 1b. Retract upper portal header wall & stow overhead hood when blast door opens so y > 5.76m reveals sunlit desert sky!
    const portalHeader = this.scene.getObjectByName('ObsidianHall_Wall_PortalHeader');
    if (portalHeader) {
      if (portalHeader.userData.closedY === undefined) portalHeader.userData.closedY = portalHeader.position.y;
      portalHeader.position.y = portalHeader.userData.closedY + ease * 3.6;
      portalHeader.visible = ease < 0.88;
    }
    const frame7 = this.scene.getObjectByName('ObsidianHall_PortalFrame_7');
    if (frame7) {
      if (frame7.userData.closedY === undefined) frame7.userData.closedY = frame7.position.y;
      frame7.position.y = frame7.userData.closedY + ease * 3.2;
    }
    const sculptedPortal = this.rootGroup.getObjectByName('ObsidianHall_SculptedBay02Portal');
    if (sculptedPortal) {
      for (const hoodName of ['Portal_ArmoredFrame', 'Portal_BallisticBaffleSoffit', 'Portal_HydraulicCylinders', 'Portal_StructuralTrim']) {
        const hn = sculptedPortal.getObjectByName(hoodName);
        if (hn) {
          if (hn.userData.closedY === undefined) hn.userData.closedY = hn.position.y;
          hn.position.y = hn.userData.closedY + ease * 3.15;
        }
      }
    }
    if (this.fallbackGroup) {
      this.fallbackGroup.position.y = ease * 3.15;
    }

    // 2. Telescope twin chrome hydraulic lift piston rods cleanly into upper cylinders
    for (const r of this.hydraulicRods) {
      r.node.position.y = r.baseY + ease * 5.45;
      r.node.scale.y = THREE.MathUtils.lerp(1.0, 0.22, ease);
    }

    // 3. Switch Range-Status Beacon (`SAFE` emerald green <-> `RANGE HOT` pulsing amber-red)
    const pulse = 0.72 + 0.28 * Math.sin((elapsed || 0) * 5.6);
    const safeEmit = THREE.MathUtils.lerp(2.45, 0.05, THREE.MathUtils.smoothstep(ease, 0.0, 0.25));
    const hotEmit = THREE.MathUtils.lerp(0.06, 2.35 * pulse + 0.55, THREE.MathUtils.smoothstep(ease, 0.08, 0.45));

    for (const sm of this.safeLensMats) sm.emissiveIntensity = safeEmit;
    for (const hm of this.hotLensMats) hm.emissiveIntensity = hotEmit;
    const ptInt = ease > 0.08 ? (1.15 * ease * pulse) : 0.0;
    if (this.beaconLightL) this.beaconLightL.intensity = ptInt;
    if (this.beaconLightR) this.beaconLightR.intensity = ptInt;

    // 4. Retract studio indoor bullet trap smoothly below floor when range corridor is live
    for (const nm of [
      'WestSpine_BallisticBulletTrap',
      'WestSpine_BallisticBulletTrap_UpperBoresightGong',
    ]) {
      const obj = this.scene.getObjectByName(nm);
      if (obj) {
        if (obj.userData.closedY === undefined) obj.userData.closedY = obj.position.y;
        obj.position.y = obj.userData.closedY - ease * 8.6;
        obj.visible = ease < 0.98;
      }
    }

    // 5. Reveal outdoor DesertRange_Environment + scale sun/sky fill & PMREM reflections with active zone!
    const zone = this.getCurrentZone();
    const inExterior = zone === 'parking_lot' || zone === 'firing_line';
    const outdoorFactor = inExterior ? 1.0 : ease;
    const spec = LIGHT_PRESETS[this.lightPreset] || LIGHT_PRESETS.midday;

    if (this.world?.desertRangeGroup) {
      this.world.desertRangeGroup.visible = outdoorFactor > 0.002 || inExterior;
      if (this.world.desertSun) this.world.desertSun.intensity = spec.sunIntensity * outdoorFactor;
      if (this.world.desertHemi) this.world.desertHemi.intensity = spec.hemiIntensity * outdoorFactor;
    }
    this.world?.syncExteriorZoneState?.(zone, ease);

    // 6. Show bench-preview AR500 steel targets when door is open or standing on firing line (outside LiveRange/DailyRun)
    if (this.benchTargetsGroup) {
      const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
      const inFirstPerson = Boolean(
        dbg?.liveRange?.active ||
        dbg?.dailyRun?.active ||
        document.body.classList.contains('range-mode-active') ||
        document.body.classList.contains('daily-run-active')
      );
      this.benchTargetsGroup.visible = (ease > 0.05 || zone === 'firing_line') && !inFirstPerson;
    }
  }

  update(dt, elapsed = 0) {
    if (this._updating) return;
    this._updating = true;
    try {
      if (!this._bootUrlHandled && window.__CLEANSHEET_WORLD__?.ready) {
        this._bootUrlHandled = true;
        this._applyBootUrlParams();
      }

      // Advance active spatial zone spline glide (Parking Lot <-> Armory Vise <-> Firing Line)
      if (this._zoneGlide) {
        const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
        const cam = dbg?.camera;
        const inModalMode = Boolean(
          dbg?.liveRange?.active ||
          dbg?.dailyRun?.active ||
          dbg?.joyride?.active ||
          dbg?.storyDirector?.active
        );
        if (inModalMode || !cam) {
          this._zoneGlide = null;
        } else {
          const rawU = THREE.MathUtils.clamp(
            (performance.now() - this._zoneGlide.startMs) / this._zoneGlide.durationMs,
            0,
            1
          );
          const u = cinematicWalkEase(rawU);
          const curPos = this._zoneGlide.posCurve.getPoint(u);
          const curLook = this._zoneGlide.lookCurve.getPoint(u);
          cam.position.copy(curPos);
          cam.lookAt(curLook);
          cam.fov = THREE.MathUtils.lerp(this._zoneGlide.startFov, this._zoneGlide.endFov, u);
          cam.updateProjectionMatrix();

          if (rawU >= 1.0) {
            const finished = this._zoneGlide;
            this._zoneGlide = null;
            this._commitCameraToHost(finished.endPos, finished.endLook, finished.endFov);
            this._syncChipUi();
          }
        }
      }

      // Advance 1.1s blast door hydraulic progress
      if (this._animStartMs !== null && Math.abs(this.progress - this.target) > 0.0004) {
        const rawU = THREE.MathUtils.clamp((performance.now() - this._animStartMs) / this._animDurMs, 0, 1);
        this.progress = THREE.MathUtils.lerp(this._animFrom, this.target, rawU);
        if (rawU >= 1.0) {
          this.progress = this.target;
          this._animStartMs = null;
          if (this.target <= 0.001 && this.getCurrentZone() === 'bay_vise') {
            this._syncStudioCameraFar(false);
          }
        }
      } else {
        this.progress = this.target;
      }

      const ease = mechanicalEase(this.progress);
      this._applyMechanicalPose(ease, elapsed);
    } finally {
      this._updating = false;
    }
  }

  _applyBootUrlParams() {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const isInstant = params.get('fast') === '1' || params.get('audit') === '1';

    const lightParam = (params.get('light') || '').toLowerCase();
    if (lightParam && LIGHT_PRESETS[lightParam]) {
      this.setLightPreset(lightParam);
    }

    const startZone = (params.get('start') || params.get('zone') || '').toLowerCase();
    const doorParam = (params.get('door') || '').toLowerCase();
    const modeParam = (params.get('mode') || '').toLowerCase();
    const enteringRangeDirectly = modeParam === 'range' || modeParam === 'shoot' || modeParam === 'daily';

    if (startZone === 'lot' || startZone === 'parking' || startZone === 'parking_lot') {
      if (doorParam === 'open' || doorParam === '1') {
        this.openDoor({ fromUser: true, instant: true, frameCamera: false, silent: true });
      }
      this.flyToParkingLot({ instant: true, silent: true, preserveLight: Boolean(lightParam) });
      return;
    }

    if (startZone === 'firing_line' || startZone === 'pad' || startZone === 'line') {
      this.stepToFiringLine({ instant: true, silent: true });
      return;
    }

    if (doorParam === 'open' || doorParam === '1' || doorParam === 'range') {
      this.openDoor({
        fromUser: true,
        instant: isInstant,
        frameCamera: !enteringRangeDirectly,
      });
    }
  }

  mountDoorToggleChip() {
    if (typeof document === 'undefined') return null;
    if (this.chipEl && document.body.contains(this.chipEl)) {
      this._syncChipUi();
      return this.chipEl;
    }

    if (!document.getElementById('speedtac-portal-chip-styles')) {
      const st = document.createElement('style');
      st.id = 'speedtac-portal-chip-styles';
      st.textContent = `
        body.range-mode-active #speedtac-portal-chip,
        body.daily-run-active #speedtac-portal-chip,
        body.joyride-active #speedtac-portal-chip {
          display: none !important;
        }
        #speedtac-portal-chip {
          position: fixed;
          top: 108px;
          right: 16px;
          z-index: 36;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 7px;
          border-radius: 999px;
          background: rgba(9, 13, 22, 0.88);
          border: 1px solid rgba(217, 164, 65, 0.42);
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.07);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          user-select: none;
          pointer-events: auto;
          transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }
        #speedtac-portal-chip.is-open {
          border-color: rgba(245, 158, 11, 0.78);
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.58), 0 0 18px rgba(245, 158, 11, 0.18);
        }
        .stp-door-btn {
          appearance: none;
          border: none;
          background: rgba(255, 255, 255, 0.05);
          color: #f1f5f9;
          border-radius: 999px;
          padding: 6px 11px;
          font: inherit;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.04em;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          transition: background 0.16s ease, color 0.16s ease, transform 0.1s ease;
          white-space: nowrap;
        }
        .stp-door-btn:hover {
          background: rgba(255, 255, 255, 0.12);
        }
        .stp-door-btn:active {
          transform: scale(0.98);
        }
        #speedtac-portal-chip.is-open .stp-door-btn {
          background: linear-gradient(135deg, rgba(245, 158, 11, 0.26), rgba(239, 68, 68, 0.22));
          color: #fef3c7;
        }
        .stp-led {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 8px rgba(16, 185, 129, 0.85);
          flex-shrink: 0;
        }
        #speedtac-portal-chip.is-open .stp-led {
          background: #f59e0b;
          box-shadow: 0 0 10px rgba(245, 158, 11, 0.95);
        }
        .stp-sep {
          width: 1px;
          height: 16px;
          background: rgba(148, 163, 184, 0.24);
        }
        .stp-zones,
        .stp-lights {
          display: inline-flex;
          align-items: center;
          gap: 2px;
        }
        .stp-zone-btn,
        .stp-light-btn {
          appearance: none;
          border: 1px solid transparent;
          background: transparent;
          color: #94a3b8;
          border-radius: 999px;
          padding: 4px 8px;
          font: inherit;
          font-size: 10.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s ease;
          white-space: nowrap;
        }
        .stp-zone-btn:hover,
        .stp-light-btn:hover {
          color: #e2e8f0;
          background: rgba(255, 255, 255, 0.06);
        }
        .stp-zone-btn.active {
          color: #f8fafc;
          background: rgba(56, 189, 248, 0.20);
          border-color: rgba(56, 189, 248, 0.48);
        }
        .stp-light-btn.active {
          color: #fef08a;
          background: rgba(217, 164, 65, 0.22);
          border-color: rgba(217, 164, 65, 0.52);
        }
        @media (max-width: 760px) {
          #speedtac-portal-chip {
            top: 56px;
            right: 8px;
            left: auto;
            max-width: calc(100vw - 16px);
            padding: 4px 6px;
            gap: 4px;
            overflow-x: auto;
          }
          .stp-zones {
            display: none;
          }
          .stp-door-btn {
            padding: 5px 9px;
            font-size: 10px;
          }
          .stp-light-btn {
            padding: 3px 6px;
            font-size: 9.5px;
          }
        }
      `;
      document.head.appendChild(st);
    }

    const chip = document.createElement('div');
    chip.id = 'speedtac-portal-chip';
    chip.setAttribute('role', 'region');
    chip.setAttribute('aria-label', 'Proving Grounds Zones, Blast Door & Desert Light Controls');
    chip.innerHTML = `
      <div class="stp-zones" role="group" aria-label="Proving Grounds Zones">
        <button type="button" class="stp-zone-btn" data-stp-zone="parking_lot" title="Arrive at Sunlit Arizona Gravel Parking Lot & Range Check-In">Lot</button>
        <button type="button" class="stp-zone-btn" data-stp-zone="bay_vise" title="Walk through Armory entrance to Bay 02 Gunsmith Vise">Armory</button>
        <button type="button" class="stp-zone-btn" data-stp-zone="firing_line" title="Step past Blast Door onto Outdoor Firing Point Pad">Firing Pad</button>
      </div>
      <span class="stp-sep stp-zones" aria-hidden="true"></span>
      <button type="button" class="stp-door-btn" id="stp-btn-toggle" title="Roll open or close Bay 02 North Armored Blast Door">
        <span class="stp-led" aria-hidden="true"></span>
        <span id="stp-lbl-state">BAY DOOR: CLOSED</span>
      </button>
      <span class="stp-sep" aria-hidden="true"></span>
      <div class="stp-lights" role="group" aria-label="Desert Range Time of Day">
        <button type="button" class="stp-light-btn" data-stp-light="midday">Midday</button>
        <button type="button" class="stp-light-btn" data-stp-light="dusk">Dusk</button>
        <button type="button" class="stp-light-btn" data-stp-light="dawn">Dawn</button>
        <button type="button" class="stp-light-btn" data-stp-light="overcast">Overcast</button>
      </div>
    `;

    chip.querySelector('#stp-btn-toggle')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleDoor({ fromUser: true, frameCamera: true });
    });

    chip.querySelectorAll('[data-stp-zone]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const zn = btn.getAttribute('data-stp-zone');
        if (zn === 'parking_lot') this.flyToParkingLot();
        else if (zn === 'firing_line') this.stepToFiringLine();
        else this.walkIntoArmory();
      });
    });

    chip.querySelectorAll('[data-stp-light]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const preset = btn.getAttribute('data-stp-light');
        this.setLightPreset(preset);
        if (!this.isOpen() && this.getCurrentZone() === 'bay_vise') {
          this.openDoor({ fromUser: true, frameCamera: true });
        }
      });
    });

    document.body.appendChild(chip);
    this.chipEl = chip;
    this._syncChipUi();
    return chip;
  }

  _syncChipUi() {
    if (!this.chipEl) return;
    const open = this.isOpen();
    const zone = this.getCurrentZone();
    this.chipEl.classList.toggle('is-open', open);
    const lbl = this.chipEl.querySelector('#stp-lbl-state');
    if (lbl) {
      lbl.textContent = open ? 'BAY DOOR: OPEN TO RANGE' : 'BAY DOOR: CLOSED';
    }
    this.chipEl.querySelectorAll('[data-stp-zone]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-stp-zone') === zone);
    });
    this.chipEl.querySelectorAll('[data-stp-light]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-stp-light') === this.lightPreset);
    });
  }
}

export function registerSpeedTacPortal(portalInstance) {
  if (typeof window === 'undefined' || !portalInstance) return null;
  const api = {
    instance: portalInstance,
    openDoor: (opts = {}) => portalInstance.openDoor(opts),
    closeDoor: (opts = {}) => portalInstance.closeDoor(opts),
    toggleDoor: (opts = {}) => portalInstance.toggleDoor(opts),
    isOpen: () => portalInstance.isOpen(),
    getProgress: () => portalInstance.getProgress(),
    setLightPreset: (preset, opts = {}) => portalInstance.setLightPreset(preset, opts),
    getLightPreset: () => portalInstance.getLightPreset(),
    setTimeOfDay: (preset, opts = {}) => portalInstance.setTimeOfDay(preset, opts),
    focusPortal: (opts = {}) => portalInstance.focusPortal(opts),
    flyToParkingLot: (opts = {}) => portalInstance.flyToParkingLot(opts),
    walkIntoArmory: (opts = {}) => portalInstance.walkIntoArmory(opts),
    stepToFiringLine: (opts = {}) => portalInstance.stepToFiringLine(opts),
    getCurrentZone: () => portalInstance.getCurrentZone(),
    mountDoorToggleChip: () => portalInstance.mountDoorToggleChip(),
  };
  window.SpeedTacPortal = api;
  return api;
}
