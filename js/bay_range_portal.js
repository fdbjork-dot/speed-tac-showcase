// Bay 02 Armored Firing-Bay Sectional Blast Door, Photoreal Poly Haven Desert Cyclorama & Control Pill
// U.S. Pat. 11,204,208 B1 * "Stripped carrier only" * "Fit depends on your magazine."

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

export const PORTAL_CONFIG = {
  wallZ: 18.20,          // +Z downrange perimeter of Bay 02, 6.63m ahead of M4 muzzleZ = 11.57
  openHalfW: 6.20,       // 12.40m clear horizontal firing corridor (X = -6.20 .. +6.20)
  openH: 5.76,           // 5.76m clear vertical portal throat (Y = 0.00 .. +5.76)
  animDurationMs: 1100,  // 1.1s smooth mechanical roll-up & hydraulic stroke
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
    sunColor: 0xfff8e8,
    sunIntensity: 2.35,
    sunPos: [-18, 46, 24],
    hemiSky: 0xaed6ff,
    hemiGround: 0xcba679,
    hemiIntensity: 1.25,
    plateTint: 0xd6dae0,
    groundTint: 0xd4be9c,
  },
  dusk: {
    id: 'dusk',
    label: 'Dusk',
    plateUrl: './assets/img/holdtrace/plate_dusk.jpg',
    skyTop: '#566d88',
    skyMid: '#98a6b2',
    horizonHex: '#e2c294',
    sunColor: 0xffc987,
    sunIntensity: 2.15,
    sunPos: [38, 17, 28],
    hemiSky: 0x9cb4d4,
    hemiGround: 0xb98d5c,
    hemiIntensity: 1.02,
    plateTint: 0xd8d2c8,
    groundTint: 0xc7a06e,
  },
  dawn: {
    id: 'dawn',
    label: 'Dawn',
    plateUrl: './assets/img/holdtrace/plate_dawn.jpg',
    skyTop: '#5b6482',
    skyMid: '#9aa2b8',
    horizonHex: '#dfb59c',
    sunColor: 0xffbfa0,
    sunIntensity: 1.72,
    sunPos: [-42, 14, 26],
    hemiSky: 0x9aaad0,
    hemiGround: 0x8d725c,
    hemiIntensity: 0.88,
    plateTint: 0xd2cbc8,
    groundTint: 0xa98d74,
  },
  overcast: {
    id: 'overcast',
    label: 'Overcast',
    plateUrl: './assets/img/holdtrace/plate_overcast.jpg',
    skyTop: '#7c848f',
    skyMid: '#adb3ba',
    horizonHex: '#c8c6be',
    sunColor: 0xe6ebf2,
    sunIntensity: 1.18,
    sunPos: [-12, 38, 22],
    hemiSky: 0xcbd2dc,
    hemiGround: 0x8f8576,
    hemiIntensity: 1.32,
    plateTint: 0xd0d3d6,
    groundTint: 0xa89f8e,
  },
};

function mechanicalEase(t) {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  // Smooth heavy hydraulic S-curve with gentle mechanical detent at start & cushioned top latch
  return u < 0.5
    ? 4 * u * u * u
    : 1 - Math.pow(-2 * u + 2, 3) / 2;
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
    this._camGlide = null;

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
    this.setLightPreset(this.lightPreset, { silent: true });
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

    // Subtle range-hot point lights on upper portal jambs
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
    // Hide old procedural flat mountain planes & old sky sphere so real CC0 Poly Haven captures lead!
    for (const legacyName of [
      'DesertRange_MountainsFar',
      'DesertRange_MountainsMid',
      'DesertRange_MountainsNear',
      'DesertRange_SkyVault',
    ]) {
      const oldObj = desertRangeGroup.getObjectByName(legacyName);
      if (oldObj) oldObj.visible = false;
    }

    // 1. Upper Seamless Atmospheric Sky Dome (DesertRange_ZenithVault)
    const zenithGeo = new THREE.SphereGeometry(236, 48, 28);
    this.zenithMat = new THREE.MeshBasicMaterial({
      map: this._getOrBuildZenithTexture(this.lightPreset),
      color: new THREE.Color(0xd4d8de),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.zenithMesh = new THREE.Mesh(zenithGeo, this.zenithMat);
    this.zenithMesh.name = 'DesertRange_ZenithVault';
    this.zenithMesh.position.set(0, -6.0, 24.0);
    this.zenithMesh.renderOrder = -3;
    desertRangeGroup.add(this.zenithMesh);

    // 2. Curved Distant Poly Haven Desert Horizon Cyclorama behind the 300m berm (R = 178m at Z_center = 20 -> Z_apex = 198m)
    // Plate aspect is 2560x960 (8:3), 22 deg sky + 28 deg ground, horizon at v = 1 - 0.4396 = 0.5604.
    const radius = 178.0;
    const cylHeight = 96.0;
    const horizonV = 1.0 - 0.4396; // 0.5604
    const targetHorizonY = 5.45;   // Valley floor kisses the 300m backstop berm crest while real Poly Haven peaks soar overhead!
    // Center Y of cylinder so v = horizonV lands at targetHorizonY:
    // y(v) = centerY + (v - 0.5) * cylHeight  =>  centerY = targetHorizonY - (horizonV - 0.5) * cylHeight
    const centerY = targetHorizonY - (horizonV - 0.5) * cylHeight;

    const segTheta = 112;
    const segY = 24;
    const arcSpan = Math.PI * 1.18; // +/- 106 deg wrap around +Z downrange axis
    // In Three.js CylinderGeometry, theta = 0 is +Z!
    const cylGeo = new THREE.CylinderGeometry(
      radius,
      radius,
      cylHeight,
      segTheta,
      segY,
      true,
      -arcSpan * 0.5,
      arcSpan
    );

    // Custom UV + vertex-alpha feathering at top & bottom so the Poly Haven photo melts into sky & 3D desert floor!
    const pos = cylGeo.attributes.position;
    const uv = cylGeo.attributes.uv;
    const colors = new Float32Array(pos.count * 4);
    const coreHalfAngle = THREE.MathUtils.degToRad(38.0); // central 76 deg keeps u strictly inside 0.14..0.86 across portal & 1x FOV!

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      // Angle around +Z axis (vx > 0 is East/+X left of shooter, vx < 0 is West/-X right of shooter)
      const angle = Math.atan2(vx, vz); // -arcSpan/2 .. +arcSpan/2
      // Map angle cleanly: looking downrange (+Z), left of screen (+X) -> u=0, right of screen (-X) -> u=1
      const uRaw = 0.5 - (angle / (coreHalfAngle * 2.0)) * 0.94;
      const vRaw = (vy / cylHeight) + 0.5;
      uv.setXY(i, uRaw, THREE.MathUtils.clamp(vRaw, 0.004, 0.996));

      // Feather top 14% into zenith sky dome and bottom 15% into 3D caliche desert floor
      // Note: THREE.MathUtils.smoothstep(x, min, max) requires min < max!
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
    this.cycloramaMesh.position.set(0, centerY, 20.0);
    this.cycloramaMesh.renderOrder = -2;
    desertRangeGroup.add(this.cycloramaMesh);

    // Pre-warm remaining 3 Poly Haven plates asynchronously so switching Midday/Dusk/Dawn/Overcast is instant
    setTimeout(() => {
      for (const key of Object.keys(LIGHT_PRESETS)) {
        this._getOrLoadPlateTexture(key);
      }
    }, 350);
  }

  _buildBenchPreviewTargets(desertRangeGroup) {
    // Scale-accurate AR500 steel target stands visible from the Bay 02 bench when the blast door rolls open!
    // Automatically hidden whenever LiveRange or DailyRun is active (which render their own interactive targets).
    const grp = new THREE.Group();
    grp.name = 'DesertRange_BenchPreviewTargets';

    const standMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.72, fog: false });
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      emissive: 0x1e293b,
      emissiveIntensity: 0.16,
      roughness: 0.65,
      metalness: 0.15,
      side: THREE.DoubleSide,
      fog: false,
    });
    const bullMat = new THREE.MeshBasicMaterial({ color: 0xea580c, side: THREE.DoubleSide, fog: false });

    const eyeZ = 4.29;
    const sightY = 3.36;
    const specs = [
      { zDist: 19.8, yawDeg: 5.6, rad: 0.42, ipsc: false },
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

      // 1. Pneumatic lock release click/hiss at t = 0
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

      // 2. Smooth 1.1s twin-cylinder hydraulic pump hum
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

      // 3. Heavy cushioned mechanical detent thud at end of 1.1s travel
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

  _syncStudioCameraFar(doorOpen) {
    const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
    const cam = dbg?.camera;
    const inFirstPersonRange = Boolean(
      dbg?.liveRange?.active ||
      dbg?.dailyRun?.active ||
      document.body.classList.contains('range-mode-active') ||
      document.body.classList.contains('daily-run-active')
    );
    if (!cam || inFirstPersonRange) return;

    if (doorOpen) {
      if (this._savedStudioCamFar === null) {
        this._savedStudioCamFar = cam.far;
      }
      if (cam.far < 380) {
        cam.far = 380;
        cam.updateProjectionMatrix();
      }
      if (dbg?.cinemaPass?.uniforms?.uNearFar?.value) {
        dbg.cinemaPass.uniforms.uNearFar.value.y = 380.0;
      }
    } else if (this._savedStudioCamFar !== null) {
      cam.far = this._savedStudioCamFar;
      cam.updateProjectionMatrix();
      if (dbg?.cinemaPass?.uniforms?.uNearFar?.value) {
        dbg.cinemaPass.uniforms.uNearFar.value.y = 180.0;
      }
      this._savedStudioCamFar = null;
    }
  }

  focusPortal(opts = {}) {
    const dbg = window.__CLEANSHEET_WORLD__;
    if (!dbg || typeof dbg.setCamera !== 'function') return;
    if (dbg.liveRange?.active || dbg.dailyRun?.active || dbg.joyride?.active || dbg.storyDirector?.active) return;

    // Heroic over-the-bench downrange framing: cutaway M4 & Speed-Tac BCG in foreground,
    // looking straight past muzzleZ = 11.57 through the Bay 02 blast door onto the 25m-300m Arizona Range!
    const targetPos = opts.pos || [-2.92, 3.24, 4.45];
    const targetLook = opts.look || [0.35, 2.38, 22.0];
    const targetFov = opts.fov || 48;

    this._camGlide = null;
    this._inFocusCall = true;
    try {
      dbg.setCamera(targetPos, targetLook, targetFov);
      this._syncStudioCameraFar(this.target > 0.5 || this.progress > 0.01);
    } finally {
      this._inFocusCall = false;
    }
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

    // If opened in studio mode while the camera is facing away from +Z (e.g. Preset 1 looking -Z),
    // smoothly swing behind the cutaway M4 so the user sees straight past the muzzle out the open Bay Door!
    if (opts.frameCamera !== false) {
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
    // Keep door open if user explicitly pinned it open in studio unless user clicked close or force=true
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
      this._syncStudioCameraFar(false);
    }

    if (!wasAlreadyClosed && !opts.silent) {
      this._playHydraulicDoorSound(false);
      this.world?._stopOutdoorAmbientSound?.();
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

  setLightPreset(presetName, opts = {}) {
    const key = String(presetName || '').toLowerCase();
    const spec = LIGHT_PRESETS[key] || LIGHT_PRESETS.midday;
    this.lightPreset = spec.id;

    if (this.cycloramaMat) {
      this.cycloramaMat.map = this._getOrLoadPlateTexture(spec.id);
      this.cycloramaMat.color.setHex(spec.plateTint);
      this.cycloramaMat.needsUpdate = true;
    }
    if (this.zenithMat) {
      this.zenithMat.map = this._getOrBuildZenithTexture(spec.id);
      this.zenithMat.needsUpdate = true;
    }

    // Match 3D range sunlight direction, color & bounce to the active Poly Haven plate!
    if (this.world?.desertSun) {
      this.world.desertSun.color.setHex(spec.sunColor);
      this.world.desertSun.position.set(spec.sunPos[0], spec.sunPos[1], spec.sunPos[2]);
      const ease = mechanicalEase(this.progress);
      this.world.desertSun.intensity = spec.sunIntensity * ease;
    }
    if (this.world?.desertHemi) {
      this.world.desertHemi.color.setHex(spec.hemiSky);
      this.world.desertHemi.groundColor.setHex(spec.hemiGround);
      const ease = mechanicalEase(this.progress);
      this.world.desertHemi.intensity = spec.hemiIntensity * ease;
    }

    // Harmonize 3D caliche ground & apron tint with plate lighting
    const desertGrp = this.world?.desertRangeGroup;
    if (desertGrp) {
      for (const gName of ['DesertRange_Ground', 'DesertRange_CalicheApron']) {
        const m = desertGrp.getObjectByName(gName);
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
    // 1. Roll / telescope the 4 heavy horizontal ribbed blast-door panels upward into the overhead hood (Y = 6.02 .. 7.42m)
    for (const p of this.doorPanels) {
      // Stagger bottom panels slightly ahead on initial lift like a true sectional cable/hydraulic carriage
      const localU = THREE.MathUtils.clamp((ease * 1.12) - p.idx * 0.035, 0, 1);
      const stowedY = 6.04 + p.idx * 0.34;
      const stowedZ = p.baseZ - 0.14 - p.idx * 0.065;
      p.node.position.y = THREE.MathUtils.lerp(p.baseY, stowedY, localU);
      p.node.position.z = THREE.MathUtils.lerp(p.baseZ, stowedZ, THREE.MathUtils.smoothstep(localU, 0.55, 1.0));
      // Slight inward cant as panels tuck into upper ballistic drum shroud
      p.node.rotation.x = THREE.MathUtils.smoothstep(localU, 0.62, 1.0) * -0.16;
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

    for (const sm of this.safeLensMats) {
      sm.emissiveIntensity = safeEmit;
    }
    for (const hm of this.hotLensMats) {
      hm.emissiveIntensity = hotEmit;
    }
    const ptInt = ease > 0.08 ? (1.15 * ease * pulse) : 0.0;
    if (this.beaconLightL) this.beaconLightL.intensity = ptInt;
    if (this.beaconLightR) this.beaconLightR.intensity = ptInt;

    // 4. Retract studio indoor bullet trap & monolith smoothly below floor when range corridor is live
    for (const nm of [
      'WestSpine_BallisticBulletTrap',
      'WestSpine_BallisticBulletTrap_UpperBoresightGong',
      'ObsidianHall_SouthSanctuaryMonolith',
    ]) {
      const obj = this.scene.getObjectByName(nm);
      if (obj) {
        if (obj.userData.closedY === undefined) obj.userData.closedY = obj.position.y;
        obj.position.y = obj.userData.closedY - ease * 8.6;
        obj.visible = ease < 0.98;
      }
    }

    // 5. Reveal outdoor DesertRange_Environment + scale sun/sky fill withactive preset
    const spec = LIGHT_PRESETS[this.lightPreset] || LIGHT_PRESETS.midday;
    if (this.world?.desertRangeGroup) {
      this.world.desertRangeGroup.visible = ease > 0.002;
      if (this.world.desertSun) this.world.desertSun.intensity = spec.sunIntensity * ease;
      if (this.world.desertHemi) this.world.desertHemi.intensity = spec.hemiIntensity * ease;
    }

    // 6. Show bench-preview AR500 steel targets only when door is open in studio/bench view
    if (this.benchTargetsGroup) {
      const dbg = window.__CLEANSHEET_WORLD__ || window.__SPEEDTAC_DEBUG__;
      const inFirstPerson = Boolean(
        dbg?.liveRange?.active ||
        dbg?.dailyRun?.active ||
        document.body.classList.contains('range-mode-active') ||
        document.body.classList.contains('daily-run-active')
      );
      this.benchTargetsGroup.visible = ease > 0.05 && !inFirstPerson;
    }
  }

  update(dt, elapsed = 0) {
    if (this._updating) return;
    this._updating = true;
    try {
      // Handle boot URL deep-link (?door=open & ?light=...) once world & __CLEANSHEET_WORLD__ are ready
      if (!this._bootUrlHandled && window.__CLEANSHEET_WORLD__?.ready) {
        this._bootUrlHandled = true;
        this._applyBootUrlParams();
      }

      // Advance 1.1s door progress
      if (this._animStartMs !== null && Math.abs(this.progress - this.target) > 0.0004) {
        const rawU = THREE.MathUtils.clamp((performance.now() - this._animStartMs) / this._animDurMs, 0, 1);
        this.progress = THREE.MathUtils.lerp(this._animFrom, this.target, rawU);
        if (rawU >= 1.0) {
          this.progress = this.target;
          this._animStartMs = null;
          if (this.target <= 0.001) {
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
    const lightParam = (params.get('light') || '').toLowerCase();
    if (lightParam && LIGHT_PRESETS[lightParam]) {
      this.setLightPreset(lightParam);
    }
    const doorParam = (params.get('door') || '').toLowerCase();
    if (doorParam === 'open' || doorParam === '1' || doorParam === 'range') {
      const modeParam = (params.get('mode') || '').toLowerCase();
      const enteringRangeDirectly = modeParam === 'range' || modeParam === 'shoot' || modeParam === 'daily';
      this.openDoor({
        fromUser: true,
        instant: params.get('fast') === '1' || params.get('audit') === '1',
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
          padding: 6px 12px;
          font: inherit;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.04em;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 7px;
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
        .stp-lights {
          display: inline-flex;
          align-items: center;
          gap: 2px;
        }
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
        .stp-light-btn:hover {
          color: #e2e8f0;
          background: rgba(255, 255, 255, 0.06);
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
    chip.setAttribute('aria-label', 'Bay 02 Range Blast Door & Desert Light Controls');
    chip.innerHTML = `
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

    chip.querySelectorAll('[data-stp-light]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const preset = btn.getAttribute('data-stp-light');
        this.setLightPreset(preset);
        if (!this.isOpen()) {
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
    this.chipEl.classList.toggle('is-open', open);
    const lbl = this.chipEl.querySelector('#stp-lbl-state');
    if (lbl) {
      lbl.textContent = open ? 'BAY DOOR: OPEN TO RANGE' : 'BAY DOOR: CLOSED';
    }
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
    setLightPreset: (preset) => portalInstance.setLightPreset(preset),
    getLightPreset: () => portalInstance.getLightPreset(),
    focusPortal: (opts = {}) => portalInstance.focusPortal(opts),
    mountDoorToggleChip: () => portalInstance.mountDoorToggleChip(),
  };
  window.SpeedTacPortal = api;
  return api;
}
