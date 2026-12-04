// Speed-Tac Real-Time Mechanical & Internal-Ballistics Digital Twin Engine (engineering_marvel.js)
// Powers:
//   1. Multiphysics Vision Lens: Force/Stress (MPa), Coaxial Gas-Piston Flow (PSI), & FLIR Thermal (K)
//   2. Synchronized 68.0 ms High-Speed Ballistic Oscilloscope ("EKG" wave graph with live drag-to-scrub!)
//   3. 3-Axis GPU MRI Laser Section Slicer (X / Y / Z clipping plane + glowing 3D laser scan frame)
//   4. Blueprint Ruler & Dynamic 3D Force-Vector Mode (isometric projection + live lbf force arrows + dimensions)
//   5. 3D 5-Axis Trochoidal CNC Cutter-Path Splines (West Proving Rig + East Spine Cell E1)
//   6. Through-the-Glass 1-8x24 FFP Scope Cam [O] (scroll-wheel 1x–8x zoom + boresight gong + height-over-bore holdover)

import * as THREE from '../vendor/three.module.js';
import { CYCLE, referenceCycle } from './engine/index.js';

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / Math.max(1e-5, e1 - e0));
  return t * t * (3 - 2 * t);
}

// Scientific colormaps using sRGB-calibrated THREE.Color stops (prevents linear-to-sRGB gamma washout!)
const _STRESS_STOPS = [
  new THREE.Color(0x1e3a8a), // 0.00: Deep Sapphire (0 MPa)
  new THREE.Color(0x06b6d4), // 0.25: Electric Cyan (95 MPa)
  new THREE.Color(0x22c55e), // 0.52: Emerald Green (195 MPa)
  new THREE.Color(0xf59e0b), // 0.76: High-Load Amber (290 MPa)
  new THREE.Color(0xdc2626), // 1.00: Peak Breech Crimson Red (379 MPa / 55k PSI!)
];

const _THERMAL_STOPS = [
  new THREE.Color(0x111827), // 0.00: Cool Steel (300 K)
  new THREE.Color(0x6d28d9), // 0.28: FLIR Indigo/Violet
  new THREE.Color(0xdc2626), // 0.58: FLIR Crimson
  new THREE.Color(0xf97316), // 0.82: FLIR Blaze Orange
  new THREE.Color(0xfef08a), // 1.00: White-Hot Incandescent (1,180 K)
];

function evalStressColor(u, outColor) {
  const x = clamp01(u);
  if (x < 0.25) return outColor.lerpColors(_STRESS_STOPS[0], _STRESS_STOPS[1], x / 0.25);
  if (x < 0.52) return outColor.lerpColors(_STRESS_STOPS[1], _STRESS_STOPS[2], (x - 0.25) / 0.27);
  if (x < 0.76) return outColor.lerpColors(_STRESS_STOPS[2], _STRESS_STOPS[3], (x - 0.52) / 0.24);
  return outColor.lerpColors(_STRESS_STOPS[3], _STRESS_STOPS[4], (x - 0.76) / 0.24);
}

function evalThermalColor(u, outColor) {
  const x = clamp01(u);
  if (x < 0.28) return outColor.lerpColors(_THERMAL_STOPS[0], _THERMAL_STOPS[1], x / 0.28);
  if (x < 0.58) return outColor.lerpColors(_THERMAL_STOPS[1], _THERMAL_STOPS[2], (x - 0.28) / 0.30);
  if (x < 0.82) return outColor.lerpColors(_THERMAL_STOPS[2], _THERMAL_STOPS[3], (x - 0.58) / 0.24);
  return outColor.lerpColors(_THERMAL_STOPS[3], _THERMAL_STOPS[4], (x - 0.82) / 0.18);
}

function makeBlueprintBadgeSprite(text, subText = '', borderHex = '#38d6f5') {
  const c = document.createElement('canvas');
  c.width = 680;
  c.height = subText ? 136 : 96;
  const g = c.getContext('2d');

  g.fillStyle = 'rgba(6, 20, 38, 0.94)';
  g.strokeStyle = borderHex;
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(6, 6, c.width - 12, c.height - 12, 12);
  g.fill();
  g.stroke();

  g.fillStyle = borderHex;
  g.font = '800 25px ui-monospace, SFMono-Regular, Menlo, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width * 0.5, subText ? 46 : c.height * 0.52);

  if (subText) {
    g.fillStyle = '#e2e8f0';
    g.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.fillText(subText, c.width * 0.5, 92);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  sp.scale.set(1.06, subText ? 0.21 : 0.15, 1);
  return sp;
}

// Fallback display config (reference rifle) used only before the bench has synced a build.
const DEFAULT_CYCLE_DISPLAY = {
  cycleMs: 68.4, cyclicRpm: 877, peakGasPsi: 2507, unlockStartP: 0.452, unlockPeakP: 0.500,
  gasDecay: 23.0, accelExp: 1.0, camMult: 0.92, dwellDecay: 22.0, strokeFracMax: 1.0,
  massMult: 1.0, gasTuned: true, untunedLw: false, heatProfile: 1.0, muzzleVelFps: 2970,
};

export class EngineeringMarvelController {
  constructor({ scene, camera, renderer, world, oscCanvas = null, onStateChange = null }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.world = world;
    this.ar = world?.arCycle3D || null;
    this.east = world?.eastSpine || null;
    this.oscCanvas = oscCanvas;
    this.onStateChange = onStateChange;

    // 1) Multiphysics Vision State
    this.visionMode = 'pbr'; // 'pbr' | 'stress' | 'gas' | 'thermal'
    this._roleMaterials = {};
    this._overriddenMeshes = [];
    this.gasVisionGroup = null;
    this._gasChamberMesh = null;
    this._gasTubeStreamMesh = null;
    this._gasPistonCavityMesh = null;
    this._heatAccum = 0.28; // Persistent barrel/gas-tube warm operational baseline
    this._carrierShotWarmth = 0.14; // Progressive gas-key & carrier-piston shot warmth
    this._prevFireCheckP = 0.0;

    // 2) 68.0 ms Scrubbable Ballistic Oscilloscope State + Build-Reactive Physics Config
    this.oscVisible = false;
    this._oscDragging = false;
    this._benchCycleCfg = { ...DEFAULT_CYCLE_DISPLAY, carrierLabel: 'Speed-Tac Dual-Relief', barrelLabel: 'Standard Profile', ejectionClockText: '3:00', ejectionLabel: 'TUNED' };
    const initBoreY = this.ar?.boreY ?? 2.40;
    const initBoltZ = this.ar?.boltFaceZ ?? 7.65;
    this._gradientUniforms = {
      uMarvelMode: { value: 0.0 },
      uBreechSpot: { value: new THREE.Vector3(0, initBoreY, initBoltZ + 0.18) },
      uCarrierPos: { value: new THREE.Vector3(0, initBoreY, initBoltZ) },
      uLugSpotA: { value: new THREE.Vector3(-0.13, initBoreY + 0.085, initBoltZ - 0.05) },
      uLugSpotB: { value: new THREE.Vector3(-0.13, initBoreY - 0.085, initBoltZ - 0.05) },
      uExtractorSpot: { value: new THREE.Vector3(-0.145, initBoreY + 0.01, initBoltZ + 0.02) },
      uCamSlotSpot: { value: new THREE.Vector3(0.01, initBoreY + 0.155, initBoltZ - 0.68) },
      uCarrierRearSpot: { value: new THREE.Vector3(0, initBoreY, initBoltZ - 3.02) },
      uSearSpot: { value: new THREE.Vector3(0, initBoreY - 0.66, initBoltZ - 2.08) },
      uLugPeak: { value: 0.0 },
      uCamPeak: { value: 0.0 },
      uBufferHitPeak: { value: 0.0 },
      uFcgPeak: { value: 0.0 },
      uHeatSoak: { value: 0.30 },
      uHeatBloomZ: { value: 1.1 },
      uCarrierWarmth: { value: 0.16 },
      uGasBlockZ: { value: initBoltZ + 2.30 },
      uMagBind: { value: 0.0 },
    };
    this._precomputedCurves = this._buildBallisticReferenceCurves(240);

    // 3) 3-Axis GPU MRI Laser Slicer State
    this.slicerActive = false;
    this.slicerAxis = 'x'; // 'x' | 'y' | 'z'
    this.slicerProgress = 0.50; // 0..1
    this.clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.0);
    this.slicerLaserFrame = null;

    // 4) Blueprint Ruler & Force-Vector Mode State
    this.blueprintActive = false;
    this._savedSceneBg = null;
    this._savedFog = null;
    this.blueprintGroup = null;
    this._forceArrows = {};

    // 5) 3D CNC Cutter-Path Splines State
    this.cncPathsVisible = false;
    this.westCncPathGroup = null;
    this.eastCncPathGroup = null;
    this._cncPathPulses = [];

    // 6) 1-8x24 FFP Scope Cam State
    this.scopeCamActive = false;
    this.scopeZoomMag = 3.0; // 1.0x .. 8.0x FFP zoom!
    this.boresightGongGroup = null;
    this._gongHitGlowMat = null;

    this._tmpColor = new THREE.Color();

    this._initRoleMaterials();
    this._buildGasVisionOverlays();
    this._buildSlicerLaserFrame();
    this._buildBlueprintAndForceVectors();
    this._build3DCncToolpaths();
    this._buildDownrangeBoresightGong();
    this._bindOscilloscopePointer();
  }

  // ===========================================================================
  // ANALYTICAL BUILD-REACTIVE INTERNAL BALLISTICS & KINEMATICS CURVES
  // Swapping Carrier (Standard / Lightweight / Gas-Tuned) or Barrel (Light / Standard / Heavy)
  // dynamically reshapes Chamber PSI decay, Gas Cavity spike, Unlock timing & Carrier Stroke!
  // ===========================================================================
  syncBenchBuild(build, stats) {
    if (!build || !stats) return;
    // Every cycle number comes from the engine's cycle twin (js/engine/cycle.js).
    // This controller only draws it.
    const carrier = stats.parts.carrier;
    const barrel = stats.parts.barrel;
    const cyc = stats.cycle;
    this._benchCycleCfg = {
      ...cyc.display,
      massMult: carrier.cycle_mass_mult || 1.0,
      gasTuned: Boolean(build.gasTuned),
      untunedLw: Boolean(stats.isUntunedLw),
      shortStroke: cyc.shortStroke,
      heatProfile: barrel.heat_profile || 1.0,
      muzzleVelFps: barrel.muzzle_vel_fps || 2970,
      ejectionClockText: cyc.ejectionClockText,
      ejectionLabel: cyc.ejectionLabel,
      carrierLabel: carrier.shortName,
      barrelLabel: barrel.shortName,
    };
    const titleEl = typeof document !== 'undefined' ? document.getElementById('mvl-cycle-ms-title') : null;
    if (titleEl) {
      titleEl.textContent = cyc.shortStroke
        ? 'SHORT STROKE — CARRIER DID NOT COMPLETE THE CYCLE'
        : `${cyc.display.cycleMs.toFixed(1)} ms SPLIT-SECOND SHOT TIMELINE`;
    }
    this._precomputedCurves = this._buildBallisticReferenceCurves(240);
    this.onStateChange?.();
  }

  evaluatePhysicsAt(frac01) {
    const p = ((frac01 % 1) + 1) % 1;
    const cfg = { ...DEFAULT_CYCLE_DISPLAY, ...(this._benchCycleCfg || {}) };
    const tMs = p * cfg.cycleMs;

    // Barrel length/velocity changes bore dwell decay (Heavy 16" holds pressure longer; Light 14.5" decays faster)
    const dwellDecay = cfg.dwellDecay;

    // 1. Chamber Pressure (0 .. 55,000 PSI / 379.2 MPa): Ignites right at 4·FIRE (p=0.382, peaking at p=0.404!)
    let chamberPsi = 0;
    if (p >= 0.382 && p <= 0.60) {
      if (p < 0.404) {
        const u = (p - 0.382) / 0.022;
        chamberPsi = 55000 * (u * u * (3 - 2 * u));
      } else {
        chamberPsi = 55000 * Math.exp(-(p - 0.404) * dwellDecay);
      }
    }

    // 2. Coaxial Stoner Carrier Gas-Cavity Pressure: responds to Adjustable Gas Block & Barrel dwell!
    const peakGasPsi = cfg.peakGasPsi;
    const unlockStartP = cfg.unlockStartP;
    const unlockPeakP = cfg.unlockPeakP;
    let gasCavityPsi = 0;
    if (p >= unlockStartP && p <= 0.64) {
      if (p < unlockPeakP) {
        const u = (p - unlockStartP) / Math.max(0.01, unlockPeakP - unlockStartP);
        gasCavityPsi = peakGasPsi * Math.sin(u * Math.PI * 0.5);
      } else {
        gasCavityPsi = peakGasPsi * Math.exp(-(p - unlockPeakP) * cfg.gasDecay);
      }
    }

    // 3. Carrier Displacement (0 .. 95.2 mm) & Bolt Rotation (responds to carrier reciprocating mass!)
    const kin = this.ar ? this.ar._computeCycleKinematics(p) : { strokeFrac: 0, boltSpin: 0, fireFlash: 0 };
    const shapedStroke = (kin.strokeFrac > 0 ? Math.pow(kin.strokeFrac, cfg.accelExp) : 0) * cfg.strokeFracMax;
    const carrierMm = shapedStroke * 95.2;
    const boltLockDeg = (1.0 - kin.boltSpin) * 22.5;

    // 4. Buffer Spring Force (9.4 lbf preload at battery -> 18.6 lbf full compression)
    const springLbf = 9.4 + shapedStroke * 9.2;

    // 5. Cam-Pin Helical Track Contact Stress (spikes higher on untuned early-unlocking Lightweight carrier!)
    const camMult = cfg.camMult;
    const camStressNorm = (p >= (unlockPeakP - 0.01) && p <= 0.60)
      ? Math.min(1.0, Math.sin(clamp01((p - (unlockPeakP - 0.01)) / 0.11) * Math.PI) * camMult)
      : (p >= 0.28 && p <= 0.38 ? Math.sin(clamp01((p - 0.28) / 0.10) * Math.PI) * 0.48 : 0.08);

    // 6. 7-Lug Breech Von Mises Stress (peaks at 379 MPa under 55,000 PSI chamber thrust!)
    const lugStressMpa = (chamberPsi / 55000) * 379.0 + (boltLockDeg > 18 ? 18 : 6);

    return {
      p,
      tMs,
      chamberPsi,
      gasCavityPsi,
      carrierMm,
      boltLockDeg,
      springLbf,
      camStressNorm,
      lugStressMpa,
      strokeFrac: shapedStroke,
      boltSpin: kin.boltSpin,
    };
  }

  _buildBallisticReferenceCurves(samples = 240) {
    const arr = [];
    for (let i = 0; i <= samples; i++) {
      arr.push(this.evaluatePhysicsAt(i / samples));
    }
    return arr;
  }

  // ===========================================================================
  // 1. MULTIPHYSICS VISION LENS (FORCE/STRESS, GAS FLOW, FLIR HEAT)
  // ===========================================================================
  _initRoleMaterials() {
    const uniformsRef = this._gradientUniforms;
    const attachSpatialGradientShader = (mat, roleGain = 1.0, roleTag = 'part') => {
      mat.customProgramCacheKey = () => `marvel_spatial_grad_v2_${roleTag}_${roleGain.toFixed(2)}`;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uMarvelMode = uniformsRef.uMarvelMode;
        shader.uniforms.uBreechSpot = uniformsRef.uBreechSpot;
        shader.uniforms.uCarrierPos = uniformsRef.uCarrierPos;
        shader.uniforms.uLugSpotA = uniformsRef.uLugSpotA;
        shader.uniforms.uLugSpotB = uniformsRef.uLugSpotB;
        shader.uniforms.uExtractorSpot = uniformsRef.uExtractorSpot;
        shader.uniforms.uCamSlotSpot = uniformsRef.uCamSlotSpot;
        shader.uniforms.uCarrierRearSpot = uniformsRef.uCarrierRearSpot;
        shader.uniforms.uSearSpot = uniformsRef.uSearSpot;
        shader.uniforms.uLugPeak = uniformsRef.uLugPeak;
        shader.uniforms.uCamPeak = uniformsRef.uCamPeak;
        shader.uniforms.uBufferHitPeak = uniformsRef.uBufferHitPeak;
        shader.uniforms.uFcgPeak = uniformsRef.uFcgPeak;
        shader.uniforms.uHeatSoak = uniformsRef.uHeatSoak;
        shader.uniforms.uHeatBloomZ = uniformsRef.uHeatBloomZ;
        shader.uniforms.uCarrierWarmth = uniformsRef.uCarrierWarmth;
        shader.uniforms.uGasBlockZ = uniformsRef.uGasBlockZ;
        shader.uniforms.uMagBind = uniformsRef.uMagBind;

        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vMarvelWPos;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMarvelWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');

        const isBarrel = roleTag === 'barrel' ? '1.0' : '0.0';
        const isFcg = roleTag === 'fcg' ? '1.0' : '0.0';

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            varying vec3 vMarvelWPos;
            uniform float uMarvelMode;
            uniform vec3 uBreechSpot;
            uniform vec3 uCarrierPos;
            uniform vec3 uLugSpotA;
            uniform vec3 uLugSpotB;
            uniform vec3 uExtractorSpot;
            uniform vec3 uCamSlotSpot;
            uniform vec3 uCarrierRearSpot;
            uniform vec3 uSearSpot;
            uniform float uLugPeak;
            uniform float uCamPeak;
            uniform float uBufferHitPeak;
            uniform float uFcgPeak;
            uniform float uHeatSoak;
            uniform float uHeatBloomZ;
            uniform float uCarrierWarmth;
            uniform float uGasBlockZ;
            uniform float uMagBind;

            // ~4 mm real fade radius at 18x scale (4 mm * 18 = 0.072m; Gaussian sigma ~0.085m)
            float hotspotFalloff(vec3 p, vec3 c, float radiusM) {
              vec3 d = (p - c) / max(0.02, radiusM);
              return exp(-dot(d, d));
            }

            vec3 evalMarvelRamp(float u, float mode) {
              float x = clamp(u, 0.0, 1.0);
              if (mode < 1.5) {
                // True spatial Stress gradient: Deep Sapphire -> Cyan -> Emerald -> Amber -> Crimson (379 MPa)
                vec3 c0 = vec3(0.012, 0.038, 0.22);
                vec3 c1 = vec3(0.005, 0.46, 0.68);
                vec3 c2 = vec3(0.02, 0.58, 0.14);
                vec3 c3 = vec3(0.94, 0.36, 0.01);
                vec3 c4 = vec3(0.82, 0.015, 0.02);
                if (x < 0.25) return mix(c0, c1, x / 0.25);
                if (x < 0.52) return mix(c1, c2, (x - 0.25) / 0.27);
                if (x < 0.76) return mix(c2, c3, (x - 0.52) / 0.24);
                return mix(c3, c4, (x - 0.76) / 0.24);
              } else {
                // True spatial FLIR Thermal bloom: Cool Steel -> Violet -> Crimson -> Orange -> Incandescent Yellow
                vec3 t0 = vec3(0.012, 0.015, 0.045);
                vec3 t1 = vec3(0.18, 0.028, 0.54);
                vec3 t2 = vec3(0.76, 0.02, 0.03);
                vec3 t3 = vec3(0.96, 0.24, 0.01);
                vec3 t4 = vec3(1.0, 0.90, 0.28);
                if (x < 0.28) return mix(t0, t1, x / 0.28);
                if (x < 0.58) return mix(t1, t2, (x - 0.28) / 0.30);
                if (x < 0.82) return mix(t2, t3, (x - 0.58) / 0.24);
                return mix(t3, t4, (x - 0.82) / 0.18);
              }
            }`
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            if (uMarvelMode > 0.5) {
              if (uMarvelMode < 1.5) {
                // B3: True spatial Von Mises stress gradient (~4 mm real = ~0.075..0.11m studio falloff)
                // 1) Peak at the two bolt lug roots flanking the extractor (-X side) during FIRE
                float lugTwoRoots = max(
                  hotspotFalloff(vMarvelWPos, uLugSpotA, 0.105),
                  hotspotFalloff(vMarvelWPos, uLugSpotB, 0.105)
                );
                // Secondary radial hoop load across remaining locking lugs & chamber throat
                float chHoop = hotspotFalloff(vMarvelWPos, vec3(0.0, uCarrierPos.y, uBreechSpot.z), 0.24) * (0.42 + 0.35 * ${isBarrel});
                float fireStress = max(lugTwoRoots, chHoop) * uLugPeak * ${roleGain.toFixed(2)};

                // 2) Second smaller pulse at cam pin hole, extractor claw & carrier cam slot at UNLOCK (scaled by camMult)
                float extClaw = hotspotFalloff(vMarvelWPos, uExtractorSpot, 0.095);
                float camSlot = hotspotFalloff(vMarvelWPos, uCamSlotSpot, 0.125);
                float unlockStress = max(extClaw * 0.92, camSlot) * uCamPeak;

                // 3) Pulse on carrier rear face (& buffer face) at rear buffer impact (scaled by bufferImpactJ)
                float rearHit = hotspotFalloff(vMarvelWPos, uCarrierRearSpot, 0.16) * uBufferHitPeak;

                // 4) Trigger group sear/hammer contact hotspot at trigger break & reset
                float fcgSear = hotspotFalloff(vMarvelWPos, uSearSpot, 0.13) * uFcgPeak * (0.35 + 0.65 * ${isFcg});

                // 5) Closed-bolt flat-carrier magazine bind hotspot (only during mag_test bind)
                float bindF = hotspotFalloff(vMarvelWPos, vec3(0.0, uCarrierPos.y - 0.20, uCarrierPos.z - 1.07), 0.18) * uMagBind;

                float uS = max(max(max(fireStress, unlockStress), max(rearHit, fcgSear)), bindF);

                // Near-zero stress on the carrier underside relief zone during firing cycle!
                float inReliefY = 1.0 - smoothstep(uCarrierPos.y - 0.19, uCarrierPos.y - 0.11, vMarvelWPos.y);
                float inReliefZ = 1.0 - smoothstep(0.45, 0.72, abs(vMarvelWPos.z - (uCarrierPos.z - 1.07)));
                float reliefSuppress = 1.0 - inReliefY * inReliefZ * (1.0 - clamp(uMagBind, 0.0, 1.0)) * (1.0 - ${isFcg});
                uS = clamp(uS * reliefSuppress + 0.015 * reliefSuppress, 0.0, 1.0);

                diffuseColor.rgb = evalMarvelRamp(uS, 1.0);
              } else {
                // B4: FLIR Thermal gradient — chamber/barrel bloom + dynamic gasSystem block hotspot + carrier interior & gas key shot warmth!
                float dzFwd = max(0.0, vMarvelWPos.z - (uBreechSpot.z + 0.12));
                float dzBack = max(0.0, (uBreechSpot.z + 0.12) - vMarvelWPos.z);
                float chamberBloom = exp(-(dzFwd * dzFwd) / max(0.20, uHeatBloomZ * uHeatBloomZ)) * exp(-dzBack * 1.65) * (0.35 + 0.65 * ${isBarrel});

                // Gas block hotspot shifts dynamically between Carbine (7.4") and Mid-Length (9.4") gas port!
                float gbSpot = hotspotFalloff(vMarvelWPos, vec3(0.0, uCarrierPos.y + 0.10, uGasBlockZ), 0.26);
                float gasLine = exp(-pow((vMarvelWPos.y - (uCarrierPos.y + 0.24)) * 5.2, 2.0))
                  * exp(-pow(vMarvelWPos.x * 5.0, 2.0))
                  * smoothstep(uCarrierPos.z - 0.75, uCarrierPos.z - 0.45, vMarvelWPos.z)
                  * (1.0 - smoothstep(uGasBlockZ - 0.05, uGasBlockZ + 0.22, vMarvelWPos.z));

                // Carrier coaxial gas-piston interior & gas key warm progressively with shots!
                float gasKeyWarm = hotspotFalloff(vMarvelWPos, vec3(0.0, uCarrierPos.y + 0.24, uCarrierPos.z - 0.76), 0.22);
                float pistonCavityWarm = hotspotFalloff(vMarvelWPos, vec3(0.0, uCarrierPos.y + 0.01, uCarrierPos.z - 0.72), 0.28);
                float carrierHeat = max(gasKeyWarm, pistonCavityWarm * 0.92) * (uCarrierWarmth * 0.78 + uCamPeak * 0.42);

                float barrelBase = uHeatSoak * (0.48 * ${isBarrel} + 0.10 * (1.0 - ${isBarrel}));
                float uT = clamp(
                  barrelBase
                  + chamberBloom * (0.42 + uLugPeak * 0.65)
                  + gbSpot * (uHeatSoak * 0.72 + uCamPeak * 0.55)
                  + gasLine * (uHeatSoak * 0.36 + uCamPeak * 0.58)
                  + carrierHeat,
                  0.03,
                  1.0
                );
                diffuseColor.rgb = evalMarvelRamp(uT, 2.0);
              }
            }`
          );
      };
      return mat;
    };

    const mk = (hex, rough = 0.36, metal = 0.45, opac = 1.0, gradGain = 0.0, roleTag = 'part') => {
      const m = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: rough,
        metalness: metal,
        transparent: opac < 0.99,
        opacity: opac,
        depthWrite: opac >= 0.99,
        side: THREE.DoubleSide,
      });
      return gradGain > 0 ? attachSpatialGradientShader(m, gradGain, roleTag) : m;
    };

    this._roleMaterials = {
      lugs: mk(0x1d4ed8, 0.30, 0.55, 1.0, 1.08, 'lugs'),
      cam: mk(0x1d4ed8, 0.30, 0.55, 1.0, 1.00, 'cam'),
      carrier: mk(0x1e3a8a, 0.34, 0.50, 1.0, 0.92, 'carrier'),
      underside: mk(0x1e3a8a, 0.32, 0.50, 1.0, 0.85, 'underside'),
      gasSys: mk(0x0284c7, 0.28, 0.45, 1.0, 0.95, 'gasSys'),
      barrel: mk(0x1e3a8a, 0.34, 0.52, 1.0, 1.05, 'barrel'),
      fcg: mk(0x1e3a8a, 0.34, 0.50, 1.0, 0.95, 'fcg'),
      spring: mk(0x0ea5e9, 0.30, 0.50, 1.0, 0.85, 'spring'),
      brass: mk(0xf59e0b, 0.28, 0.45, 1.0, 0.0, 'brass'),
      chassisSolid: new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.72,
        metalness: 0.18,
        envMapIntensity: 0.12,
        side: THREE.DoubleSide,
      }),
      chassisGhost: mk(0x1e293b, 0.18, 0.25, 0.17),
      carrierGhost: mk(0x38bdf8, 0.16, 0.30, 0.24),
    };
  }

  _classifyMeshRole(mesh) {
    if (this.ar && (
      mesh === this.ar.magCatchBar ||
      mesh === this.ar.magCatchShortfallIndicator ||
      mesh === this.ar.redDotReticleMesh ||
      mesh === this.ar.prismReticleMesh
    )) {
      return null;
    }
    let cur = mesh;
    while (cur) {
      const nm = cur.name || '';
      if (nm.includes('HoloCheckpoints') || nm.includes('MicroProbeCraft') || nm.includes('ExplodeDatum') || nm.includes('LaserStencil')) {
        return null;
      }
      if (nm === 'BCG_StandardFlatUnderside' || nm === 'BCG_SpeedTacTwinReliefPockets') return 'underside';
      if (nm === 'SM_M4_Bolt' || nm === 'AR15_BarrelExtension' || nm.includes('SculptedBarrelExt') || nm.includes('BarrelExtensionLugs')) return 'lugs';
      if (nm === 'SM_M4_Bolt_Cam_Pin' || nm.includes('CamTrack') || nm.includes('Extractor')) return 'cam';
      if (nm === 'SM_M4_Bolt_Carrier_Key' || nm.startsWith('SM_BoltRing') || nm.includes('GasTube') || nm.includes('GasBlock')) return 'gasSys';
      if (nm === 'SM_M4_Bolt_Carrier' || nm.startsWith('BCG_LW_') || nm.includes('LWFlutes')) return 'carrier';
      if (nm === 'AR15_BufferSpring_11Coil' || nm === 'AR15_BufferWeight' || nm.startsWith('Buf_')) return 'spring';
      if (nm.includes('FCGAssembly') || nm === 'SM_M4_Firing_Pin' || nm.startsWith('Trig_') || nm.startsWith('Hammer_')) return 'fcg';
      if (nm.includes('SculptedCutawayBarrel') || nm.includes('SculptedChamber') || nm.startsWith('Barrel_HeavyFlute')) return 'barrel';
      if (nm.includes('CutawayUpper') || nm.includes('CutawayLower') || nm.includes('Handguard') || nm.includes('LPVO') || nm.includes('Optic_')) return 'chassis';
      cur = cur.parent;
    }
    if (this.ar) {
      if (mesh === this.ar.ejectedBrassMesh || mesh === this.ar.spentChamberCaseMesh || mesh === this.ar.firedBulletMesh) {
        return 'brass';
      }
    }
    return null;
  }

  _buildGasVisionOverlays() {
    this.gasVisionGroup = new THREE.Group();
    this.gasVisionGroup.name = 'Marvel_GasFlowVisionGroup';
    this.gasVisionGroup.visible = false;

    const boreY = this.ar?.boreY ?? 2.40;
    const boltFaceZ = this.ar?.boltFaceZ ?? 7.65;

    // 1) Chamber & Bore Propellant Gas Column
    const boreGasGeo = new THREE.CylinderGeometry(0.082, 0.105, 1.0, 20);
    boreGasGeo.rotateX(Math.PI * 0.5);
    boreGasGeo.translate(0, 0, 0.5);
    this._gasChamberMesh = new THREE.Mesh(
      boreGasGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this._gasChamberMesh.position.set(0, boreY, boltFaceZ + 0.48);
    this.gasVisionGroup.add(this._gasChamberMesh);

    // 2) Full-Length Stainless Gas Tube Glowing Plasma Stream
    const tubeStreamGeo = new THREE.CylinderGeometry(0.028, 0.028, 2.86, 14);
    tubeStreamGeo.rotateX(Math.PI * 0.5);
    this._gasTubeStreamMesh = new THREE.Mesh(
      tubeStreamGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38d6f5,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this._gasTubeStreamMesh.position.set(0, boreY + 0.24, boltFaceZ + 0.96);
    this.gasVisionGroup.add(this._gasTubeStreamMesh);

    this.scene.add(this.gasVisionGroup);

    // 3) Coaxial Stoner Internal Carrier Expansion Cavity (mounted directly inside ar.carrierPivot!)
    if (this.ar?.carrierPivot) {
      const cavGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.62, 24);
      cavGeo.rotateX(Math.PI * 0.5);
      this._gasPistonCavityMesh = new THREE.Mesh(
        cavGeo,
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this._gasPistonCavityMesh.position.set(0, 0, -0.78);
      this._gasPistonCavityMesh.visible = false;
      this.ar.carrierPivot.add(this._gasPistonCavityMesh);
    }
  }

  setVisionMode(mode) {
    const valid = ['pbr', 'stress', 'gas', 'thermal'].includes(mode) ? mode : 'pbr';
    if (valid === this.visionMode) return this.visionMode;

    // Always restore original PBR materials cleanly first
    this._restoreOriginalMaterials();
    this.visionMode = valid;

    if (valid !== 'pbr' && this.ar?.group) {
      this.ar.group.traverse((node) => {
        if (!node.isMesh || !node.material) return;
        if (node.material.map && (node === this.ar.scopeReticleMesh || node === this.ar.etchPlaneRight || node === this.ar.etchPlaneLeft)) {
          return;
        }
        const role = this._classifyMeshRole(node);
        if (!role) return;
        if (!node.userData.__marvelOrigMat) {
          node.userData.__marvelOrigMat = node.material;
        }
        this._overriddenMeshes.push({ mesh: node, role });

        if (valid === 'gas') {
          if (role === 'chassis') node.material = this._roleMaterials.chassisGhost;
          else if (role === 'carrier') node.material = this._roleMaterials.carrierGhost;
          else if (role === 'gasSys') node.material = this._roleMaterials.gasSys;
        } else {
          if (role === 'chassis') node.material = this._roleMaterials.chassisSolid;
          else if (this._roleMaterials[role]) node.material = this._roleMaterials[role];
        }
      });
    }

    if (this.gasVisionGroup) this.gasVisionGroup.visible = (valid === 'gas');
    if (this._gasPistonCavityMesh) this._gasPistonCavityMesh.visible = (valid === 'gas');
    this.onStateChange?.();
    return this.visionMode;
  }

  _restoreOriginalMaterials() {
    for (const item of this._overriddenMeshes) {
      if (item.mesh && item.mesh.userData.__marvelOrigMat) {
        item.mesh.material = item.mesh.userData.__marvelOrigMat;
        delete item.mesh.userData.__marvelOrigMat;
      }
    }
    this._overriddenMeshes.length = 0;
    if (this.gasVisionGroup) this.gasVisionGroup.visible = false;
    if (this._gasPistonCavityMesh) this._gasPistonCavityMesh.visible = false;
    if (this.ar) {
      this.ar.setFinish(this.ar.finish || 'st3');
      if (this.ar.peelDepth > 0.02) this.ar.setPeelDepth(this.ar.peelDepth);
      else if (this.ar.xray) this.ar.setXRay(true);
    }
  }

  // ===========================================================================
  // 2. 68.0 ms HIGH-SPEED SCRUBBABLE BALLISTIC OSCILLOSCOPE ("EKG" GRAPH)
  // ===========================================================================
  toggleOscilloscope(force = null) {
    this.oscVisible = force !== null ? Boolean(force) : !this.oscVisible;
    this.onStateChange?.();
    return this.oscVisible;
  }

  _bindOscilloscopePointer() {
    if (!this.oscCanvas) return;
    const scrubAtEvent = (ev) => {
      const rect = this.oscCanvas.getBoundingClientRect();
      if (rect.width <= 10) return;
      const padL = 46;
      const padR = 16;
      const plotW = Math.max(10, rect.width - padL - padR);
      const u = clamp01((ev.clientX - rect.left - padL) / plotW);
      this.ar?.setExactCycleFraction?.(u);
      this.onStateChange?.();
    };
    this.oscCanvas.addEventListener('pointerdown', (e) => {
      this._oscDragging = true;
      this.oscCanvas.setPointerCapture?.(e.pointerId);
      scrubAtEvent(e);
    });
    this.oscCanvas.addEventListener('pointermove', (e) => {
      if (!this._oscDragging) return;
      scrubAtEvent(e);
    });
    const endDrag = () => { this._oscDragging = false; };
    this.oscCanvas.addEventListener('pointerup', endDrag);
    this.oscCanvas.addEventListener('pointercancel', endDrag);
  }

  _renderOscilloscope(curPhys) {
    const c = this.oscCanvas;
    if (!c || !this.oscVisible) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = c.clientWidth || 720;
    const cssH = c.clientHeight || 132;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (c.width !== targetW || c.height !== targetH) {
      c.width = targetW;
      c.height = targetH;
    }

    const ctx = c.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#060a12';
    ctx.fillRect(0, 0, cssW, cssH);

    const padL = 46, padR = 16, padT = 22, padB = 20;
    const pw = Math.max(20, cssW - padL - padR);
    const ph = Math.max(20, cssH - padT - padB);

    // 8-Cycle vertical stage dividers & labels
    const stages = [
      [0.00, '1·FEED'], [0.14, '2·CHMB'], [0.28, '3·LOCK'], [0.38, '4·FIRE'],
      [0.50, '5·UNLK'], [0.60, '6·EXTR'], [0.72, '7·EJCT'], [0.85, '8·COCK'],
    ];
    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    stages.forEach(([u0, lbl]) => {
      const x = padL + u0 * pw;
      ctx.strokeStyle = u0 === 0.38 ? 'rgba(244, 196, 90, 0.34)' : 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + ph);
      ctx.stroke();
      ctx.fillStyle = u0 === 0.38 ? '#f4c45a' : '#64748b';
      ctx.fillText(lbl, x + 3, 11);
    });

    // Horizontal grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
    for (let r = 0; r <= 3; r++) {
      const gy = padT + (r / 3) * ph;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + pw, gy);
      ctx.stroke();
    }
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText('55k', padL - 6, padT + 4);
    ctx.fillText('28k', padL - 6, padT + ph * 0.5);
    ctx.fillText('0', padL - 6, padT + ph - 2);

    // Plot helper
    const pts = this._precomputedCurves;
    const drawCurve = (valFn, strokeHex, width = 2.0) => {
      ctx.strokeStyle = strokeHex;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const u = i / (pts.length - 1);
        const v01 = clamp01(valFn(pts[i]));
        const x = padL + u * pw;
        const y = padT + (1.0 - v01) * ph;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    // 4 Synchronized Traces: Chamber PSI (Gold), Carrier Gas Cavity PSI (Cyan), Carrier Travel mm (Mint), Bolt Lock deg (Coral)
    drawCurve((s) => s.chamberPsi / 55000, '#f4c45a', 2.2);
    drawCurve((s) => s.gasCavityPsi / 3200, '#38d6f5', 2.0);
    drawCurve((s) => s.carrierMm / 100.0, '#4ade80', 1.9);
    drawCurve((s) => s.boltLockDeg / 25.0, '#fb7185', 1.6);

    // Live Playhead Cursor
    const curX = padL + curPhys.p * pw;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(curX, padT - 3);
    ctx.lineTo(curX, padT + ph + 3);
    ctx.stroke();

    // Glowing intersection dots on all 4 traces
    for (const [v01, col] of [
      [curPhys.chamberPsi / 55000, '#f4c45a'],
      [curPhys.gasCavityPsi / 3200, '#38d6f5'],
      [curPhys.carrierMm / 100.0, '#4ade80'],
      [curPhys.boltLockDeg / 25.0, '#fb7185'],
    ]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(curX, padT + (1.0 - clamp01(v01)) * ph, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Time Axis Ticks (adapts dynamically when Lightweight Carrier shortens cyclic period!)
    const totMs = this._benchCycleCfg?.cycleMs || 68.0;
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    for (let k = 0; k <= 4; k++) {
      const tx = padL + (k / 4) * pw;
      ctx.fillText(`${((totMs * k) / 4).toFixed(1)} ms`, tx, cssH - 8);
    }
    ctx.fillStyle = '#7dd3fc';
    ctx.textAlign = 'right';
    const cc = this._benchCycleCfg || DEFAULT_CYCLE_DISPLAY;
    const rateTxt = cc.shortStroke ? 'SHORT STROKE' : `${cc.cyclicRpm} RPM`;
    ctx.fillText(`${rateTxt} • brass ${cc.ejectionClockText || '3:00'} • ${cc.carrierLabel || 'Speed-Tac'}`, padL + pw - 2, padT + 11);

    ctx.restore();
  }

  // ===========================================================================
  // 3. 3-AXIS GPU MRI LASER SECTION SLICER
  // ===========================================================================
  _buildSlicerLaserFrame() {
    const grp = new THREE.Group();
    grp.name = 'Marvel_MRILaserSlicerFrame';
    grp.visible = false;

    const ringPts = [
      new THREE.Vector3(-0.75, -1.15, 0),
      new THREE.Vector3( 0.75, -1.15, 0),
      new THREE.Vector3( 0.75,  1.25, 0),
      new THREE.Vector3(-0.75,  1.25, 0),
      new THREE.Vector3(-0.75, -1.15, 0),
    ];
    const border = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ringPts),
      new THREE.LineBasicMaterial({ color: 0x38d6f5, transparent: true, opacity: 0.90 })
    );
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(1.50, 2.40),
      new THREE.MeshBasicMaterial({
        color: 0x38d6f5,
        transparent: true,
        opacity: 0.06,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    grp.add(border, sheet);
    this.slicerLaserFrame = grp;
    this.scene.add(grp);
  }

  setSlicerState(active, axis = this.slicerAxis, progress01 = this.slicerProgress) {
    this.slicerActive = Boolean(active);
    if (axis && ['x', 'y', 'z'].includes(axis)) this.slicerAxis = axis;
    if (Number.isFinite(progress01)) this.slicerProgress = clamp01(progress01);

    if (!this.slicerActive) {
      this.renderer.localClippingEnabled = false;
      this.renderer.clippingPlanes = [];
      if (this.slicerLaserFrame) this.slicerLaserFrame.visible = false;
      this.onStateChange?.();
      return;
    }

    this.renderer.localClippingEnabled = true;
    this.renderer.clippingPlanes = [this.clipPlane];
    this._updateSlicerPlaneTransform();
    this.onStateChange?.();
  }

  _updateSlicerPlaneTransform() {
    if (!this.slicerActive) return;
    const u = this.slicerProgress;
    const boreY = this.ar?.boreY ?? 2.40;

    if (this.slicerAxis === 'x') {
      // Slice from -X (-0.42m) through sagittal centerline (0.0m) to +X (+0.42m) -> keeps +X half visible!
      const cutX = -0.42 + u * 0.84;
      this.clipPlane.set(new THREE.Vector3(1, 0, 0), -cutX);
      if (this.slicerLaserFrame) {
        this.slicerLaserFrame.visible = true;
        this.slicerLaserFrame.position.set(cutX, boreY - 0.05, 6.8);
        this.slicerLaserFrame.rotation.set(0, Math.PI * 0.5, 0);
        this.slicerLaserFrame.scale.set(7.4, 1.1, 1);
      }
    } else if (this.slicerAxis === 'y') {
      // Slice from top of LPVO scope (3.65m) down to magwell (1.15m) -> keeps lower half visible!
      const cutY = 3.65 - u * 2.50;
      this.clipPlane.set(new THREE.Vector3(0, -1, 0), cutY);
      if (this.slicerLaserFrame) {
        this.slicerLaserFrame.visible = true;
        this.slicerLaserFrame.position.set(0, cutY, 6.8);
        this.slicerLaserFrame.rotation.set(Math.PI * 0.5, 0, 0);
        this.slicerLaserFrame.scale.set(0.9, 4.6, 1);
      }
    } else {
      // Axial bore slice from muzzle (11.9m) back to buffer tube (1.5m) -> keeps rear half visible!
      const cutZ = 11.9 - u * 10.4;
      this.clipPlane.set(new THREE.Vector3(0, 0, -1), cutZ);
      if (this.slicerLaserFrame) {
        this.slicerLaserFrame.visible = true;
        this.slicerLaserFrame.position.set(0, boreY - 0.05, cutZ);
        this.slicerLaserFrame.rotation.set(0, 0, 0);
        this.slicerLaserFrame.scale.set(1.0, 1.1, 1);
      }
    }
  }

  // ===========================================================================
  // 4. BLUEPRINT RULER & LIVE 3D FORCE-VECTOR MODE
  // ===========================================================================
  _buildBlueprintAndForceVectors() {
    const grp = new THREE.Group();
    grp.name = 'Marvel_BlueprintRulerAndForces';
    grp.visible = false;

    const boreY = this.ar?.boreY ?? 2.40;
    const boltFaceZ = this.ar?.boltFaceZ ?? 7.65;
    const magZ = this.ar?.magZ ?? 6.58;

    // 1) Blueprint Technical Coordinate Grid Plane behind the rifle (+X = +0.55m)
    const grid = new THREE.GridHelper(13.0, 26, 0x38d6f5, 0x1e3a5f);
    grid.rotation.z = Math.PI * 0.5;
    grid.position.set(0.62, boreY - 0.15, 6.65);
    grp.add(grid);

    // 2) Engineering Ruler Dimension Lines + Real 1:1 Firearm Measurements!
    const dimLineMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.90 });
    const addDimensionRuler = (z0, z1, yLevel, label, subLabel) => {
      const pts = [
        new THREE.Vector3(-0.35, yLevel - 0.12, z0),
        new THREE.Vector3(-0.35, yLevel + 0.06, z0),
        new THREE.Vector3(-0.35, yLevel, z0),
        new THREE.Vector3(-0.35, yLevel, z1),
        new THREE.Vector3(-0.35, yLevel + 0.06, z1),
        new THREE.Vector3(-0.35, yLevel - 0.12, z1),
      ];
      grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), dimLineMat));
      const badge = makeBlueprintBadgeSprite(label, subLabel, '#38d6f5');
      badge.position.set(-0.38, yLevel + 0.16, (z0 + z1) * 0.5);
      grp.add(badge);
    };

    // Overall Carbine Action & Barrel Span (1.43m .. 11.57m at 18x = 22.1" overall upper+ext)
    addDimensionRuler(1.43, 11.57, boreY + 1.56, 'TOTAL ACTION & BORE SPAN: 563.3 mm (22.18")', '18:1 METROLOGY SCALE • BORE DATUM Z');
    // BCG Reciprocating Stroke (5.97m .. 7.65m)
    addDimensionRuler(5.97, 7.65, boreY - 1.32, 'BCG STROKE: 95.2 mm (3.750")', '7-LUG ROTATION: 22.5°');
    // Barrel 1:7" Rifled Section
    addDimensionRuler(7.65, 11.57, boreY - 0.84, 'BARREL & CHAMBER: 14.5" M4 PROFILE', 'TWIST: 1:7.0" RH • 6 GROOVES');

    // Dual-Relief Clearance Datum Callout (offset cleanly forward/high of mag stack arrow so zero overlap!)
    const reliefCallout = makeBlueprintBadgeSprite('DUAL-RELIEF POCKET: -2.54 mm (-0.100")', 'U.S. PAT. 11,204,208 B1 • 0 MPa LOCKUP DELTA', '#f4c45a');
    reliefCallout.position.set(-0.55, boreY - 0.36, magZ - 1.45);
    grp.add(reliefCallout);

    // 3) Dynamic 3D Free-Body Force Vectors (ArrowHelpers + Live Force Badges!)
    const mkForceArrow = (dirVec, originVec, colorHex, labelStr) => {
      const arrow = new THREE.ArrowHelper(dirVec.clone().normalize(), originVec, 0.85, colorHex, 0.22, 0.13);
      const badge = makeBlueprintBadgeSprite(labelStr, '', `#${colorHex.toString(16).padStart(6, '0')}`);
      badge.scale.set(0.72, 0.135, 1);
      grp.add(arrow, badge);
      return { arrow, badge, dir: dirVec.clone().normalize(), origin: originVec.clone() };
    };

    this._forceArrows = {
      chamber: mkForceArrow(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-0.30, boreY + 0.16, boltFaceZ + 0.55), 0xf87171, 'F_BREECH: 6,200 lbf'),
      gas: mkForceArrow(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-0.30, boreY + 0.34, boltFaceZ - 0.35), 0x38d6f5, 'F_PISTON: 480 lbf'),
      spring: mkForceArrow(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-0.30, boreY, 2.35), 0x4ade80, 'F_SPRING: 14.2 lbf'),
      mag: mkForceArrow(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.32, boreY - 1.02, magZ + 0.32), 0xf4c45a, 'F_STACK: 18 lbf'),
    };

    this.blueprintGroup = grp;
    this.scene.add(grp);
  }

  toggleBlueprintMode(force = null) {
    const next = force !== null ? Boolean(force) : !this.blueprintActive;
    if (next === this.blueprintActive) return this.blueprintActive;
    this.blueprintActive = next;

    if (next) {
      this._savedSceneBg = this.scene.background ? this.scene.background.clone() : null;
      this.scene.background = new THREE.Color(0x07192f); // Classic Prussian CAD Blueprint Indigo!
      if (this.blueprintGroup) this.blueprintGroup.visible = true;
    } else {
      this.scene.background = this._savedSceneBg;
      if (this.blueprintGroup) this.blueprintGroup.visible = false;
    }
    this.onStateChange?.();
    return this.blueprintActive;
  }

  // ===========================================================================
  // 5. GLOWING 3D 5-AXIS TROCHOIDAL CNC CUTTER-PATH LINES (WEST + EAST E1)
  // ===========================================================================
  _makePocketToolpathMesh(scale = 1.0) {
    const grp = new THREE.Group();
    const cutMat = new THREE.LineBasicMaterial({ color: 0x38d6f5, transparent: true, opacity: 0.92 });
    const rapidMat = new THREE.LineDashedMaterial({ color: 0xf4c45a, dashSize: 0.04 * scale, gapSize: 0.025 * scale, transparent: true, opacity: 0.88 });

    // Build trochoidal helical milling passes along BOTH Left (-X) and Right (+X) Dual-Relief Pockets!
    for (const sx of [-1, 1]) {
      const pts = [];
      const loops = 18;
      for (let i = 0; i <= loops * 16; i++) {
        const u = i / (loops * 16);
        const ang = (i / 16) * Math.PI * 2.0;
        const cx = sx * 0.088 * scale + Math.cos(ang) * 0.036 * scale;
        const cz = (-0.48 + u * 0.96) * scale + Math.sin(ang) * 0.026 * scale;
        const cy = 0.012 * scale;
        pts.push(new THREE.Vector3(cx, cy, cz));
      }
      grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cutMat));
    }

    // G00 Rapid Step-Over Bridge Arch between Pocket L and Pocket R!
    const bridgePts = [
      new THREE.Vector3(-0.088 * scale, 0.012 * scale, 0.48 * scale),
      new THREE.Vector3(-0.088 * scale, 0.14 * scale, 0.48 * scale),
      new THREE.Vector3( 0.088 * scale, 0.14 * scale, -0.48 * scale),
      new THREE.Vector3( 0.088 * scale, 0.012 * scale, -0.48 * scale),
    ];
    const bridgeLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(bridgePts), rapidMat);
    bridgeLine.computeLineDistances();
    grp.add(bridgeLine);

    // Animated Feed-Pulse Bead racing along the toolpath!
    const bead = new THREE.Mesh(
      new THREE.SphereGeometry(0.018 * scale, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    grp.add(bead);
    this._cncPathPulses.push({ bead, scale });

    return grp;
  }

  _build3DCncToolpaths() {
    // 1) West Spine Carrier Underside Toolpath (attached directly to ar.carrierPivot so it rolls open in CNC Mode!)
    if (this.ar?.carrierPivot) {
      this.westCncPathGroup = this._makePocketToolpathMesh(1.0);
      this.westCncPathGroup.name = 'Marvel_WestCncToolpath';
      this.westCncPathGroup.position.set(0, (this.ar._underY ?? -0.198) - 0.018, this.ar._magLocalZ ?? -1.07);
      this.westCncPathGroup.visible = false;
      this.ar.carrierPivot.add(this.westCncPathGroup);
    }

    // 2) East Spine Cell E1 5-Axis Trunnion Floating Toolpath + G-Code Callout (X = 7.5m, Z = 7.8m)
    this.eastCncPathGroup = this._makePocketToolpathMesh(0.42);
    this.eastCncPathGroup.name = 'Marvel_EastE1CncToolpath';
    this.eastCncPathGroup.position.set(7.50, 1.36, 7.80);
    const gcodeSprite = makeBlueprintBadgeSprite('G43.4 5-AXIS TCPC • S18500 M03', 'G03 TROCHOIDAL POCKET • Fz 0.0022"', '#f4c45a');
    gcodeSprite.scale.set(0.62, 0.15, 1);
    gcodeSprite.position.set(0, 0.34, 0);
    this.eastCncPathGroup.add(gcodeSprite);
    this.eastCncPathGroup.visible = false;
    this.scene.add(this.eastCncPathGroup);
  }

  toggleCncPaths(force = null) {
    this.cncPathsVisible = force !== null ? Boolean(force) : !this.cncPathsVisible;
    this.onStateChange?.();
    return this.cncPathsVisible;
  }

  // ===========================================================================
  // 6. 1-8x24 FFP THROUGH-THE-SCOPE CAM [O] + REACTIVE BORESIGHT GONG
  // ===========================================================================
  _buildDownrangeBoresightGong() {
    const boreY = this.ar?.boreY ?? 2.40;
    const trapZ = this.ar?.targetTrapZ ?? 14.35;
    const scopeLineY = boreY + 0.90;

    const grp = new THREE.Group();
    grp.name = 'WestSpine_BallisticBulletTrap_UpperBoresightGong';
    grp.position.set(0, 0, trapZ);

    const riserMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.36 });
    for (const sx of [-0.36, 0.36]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 12), riserMat);
      post.position.set(sx, boreY + 0.68, 0.08);
      grp.add(post);
    }
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 0.04), riserMat);
    crossbar.position.set(0, boreY + 1.04, 0.08);
    grp.add(crossbar);

    const gongPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.20, 0.20, 0.028, 32),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.88, roughness: 0.28 })
    );
    gongPlate.rotation.x = Math.PI * 0.5;
    gongPlate.position.set(0, scopeLineY, -0.08);

    this._gongHitGlowMat = new THREE.MeshBasicMaterial({
      color: 0xf4c45a,
      transparent: true,
      opacity: 0.85,
    });
    const gongRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.012, 10, 28), this._gongHitGlowMat);
    gongRing.position.set(0, scopeLineY, -0.098);
    const centerDot = new THREE.Mesh(new THREE.CircleGeometry(0.026, 20), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    centerDot.position.set(0, scopeLineY, -0.100);
    centerDot.rotation.y = Math.PI;

    grp.add(gongPlate, gongRing, centerDot);
    this.boresightGongGroup = grp;
    this.scene.add(grp);
  }

  toggleScopeCam(force = null) {
    this.scopeCamActive = force !== null ? Boolean(force) : !this.scopeCamActive;
    if (!this.scopeCamActive) {
      this.camera.near = 0.04;
      this.camera.updateProjectionMatrix();
    }
    this.onStateChange?.();
    return this.scopeCamActive;
  }

  adjustScopeZoom(deltaSteps) {
    this.scopeZoomMag = THREE.MathUtils.clamp(this.scopeZoomMag + deltaSteps, 1.0, 8.0);
    this.onStateChange?.();
    return this.scopeZoomMag;
  }

  // ===========================================================================
  // MAIN 60-FPS PER-FRAME UPDATE
  // ===========================================================================
  update(dt, elapsed) {
    if (!this.ar) this.ar = this.world?.arCycle3D || null;
    if (!this.ar) return false;

    const phys = this.evaluatePhysicsAt(this.ar._activeCycleFrac || 0);
    const isFlatMagBind = (this.ar.mode === 'mag_test' && this.ar.variant === 'flat' && this.ar.magId !== 'usgi_28');

    // Suppress bright orange ballistic PointLights during false-color Stress/Thermal FEA modes so receivers stay dark charcoal
    // and 379 MPa crimson stress never washes out to yellow-white!
    if (this.visionMode === 'stress' || this.visionMode === 'thermal') {
      if (this.ar.primerFlashLight) this.ar.primerFlashLight.intensity = 0;
      if (this.ar.muzzleFlashLight) this.ar.muzzleFlashLight.intensity = 0;
    }

    // 1) Update Multiphysics Vision Colors & Spatial GPU Gradient Uniforms (zero allocations!)
    const gu = this._gradientUniforms;
    const boreY = this.ar.boreY ?? 2.40;
    const boltFaceZ = this.ar.boltFaceZ ?? 7.65;
    const cPos = this.ar.carrierPivot?.position;
    const cx = cPos ? cPos.x : 0.0;
    const cy = cPos ? cPos.y : boreY;
    const cz = cPos ? cPos.z : boltFaceZ;

    gu.uBreechSpot.value.set(0, boreY, boltFaceZ + 0.18);
    gu.uCarrierPos.value.set(cx, cy, cz);
    // Two bolt lug roots flanking the right-hand (-X) extractor
    gu.uLugSpotA.value.set(cx - 0.132, cy + 0.086, cz - 0.055);
    gu.uLugSpotB.value.set(cx - 0.132, cy - 0.086, cz - 0.055);
    // Extractor claw (-X front lip) & helical cam-pin hole / carrier cam track
    gu.uExtractorSpot.value.set(cx - 0.145, cy + 0.012, cz + 0.018);
    gu.uCamSlotSpot.value.set(cx + 0.015, cy + 0.155, cz - 0.68);
    // Carrier rear impact tail (meets buffer face) & FCG sear/hammer engagement
    gu.uCarrierRearSpot.value.set(cx, cy, cz - 3.02);
    gu.uSearSpot.value.set(0, boreY - 0.64, boltFaceZ - 2.08);

    const activeStats = this.ar._activeBenchStats || null;
    const gasSysId = activeStats?.build?.gasSystem || this.ar._activeBenchBuild?.gasSystem || 'gas_carbine';
    const gasPortZ = this.ar.gasPortZ || (boltFaceZ + (gasSysId === 'gas_mid' ? 2.92 : 2.30));
    gu.uGasBlockZ.value = gasPortZ;

    // Track progressive carrier interior & gas-key shot warmth (driven by shots + heatProfile)
    const hProf = this._benchCycleCfg?.heatProfile || 1.0;
    const firedWrap = (this._prevFireCheckP < 0.40 && phys.p >= 0.40 && !this.ar.cyclePaused && this.ar.mode === 'cycle');
    this._prevFireCheckP = phys.p;
    if (firedWrap) {
      this._carrierShotWarmth = Math.min(1.0, this._carrierShotWarmth + 0.11 * hProf);
    } else {
      const targetRestWarmth = 0.14 * Math.sqrt(hProf);
      this._carrierShotWarmth = THREE.MathUtils.lerp(this._carrierShotWarmth, targetRestWarmth, Math.min(1, (dt || 0.016) * 0.18));
    }
    gu.uCarrierWarmth.value = clamp01(this._carrierShotWarmth);

    if (this.visionMode === 'stress') {
      gu.uMarvelMode.value = 1.0;
      const lugU = clamp01(phys.lugStressMpa / CYCLE.lug_peak_mpa);
      const camMult = this._benchCycleCfg?.camMult ?? 1.0;
      const camU = clamp01(phys.camStressNorm * (0.78 + 0.22 * camMult));
      const cycStats = activeStats?.cycle;
      const refImpactJ = Math.max(0.2, referenceCycle().impactJ);
      const impactJ = cycStats?.shortStroke ? 0.0 : (cycStats?.bufferImpactJ ?? refImpactJ);
      const hitWindow = (!cycStats?.shortStroke && phys.p >= 0.73 && phys.p <= 0.89)
        ? Math.sin(((phys.p - 0.73) / 0.16) * Math.PI)
        : 0.0;
      const bufHitU = clamp01(hitWindow * (impactJ / refImpactJ) * 0.86);
      const fcgBreakWindow = (phys.p >= 0.36 && phys.p <= 0.44)
        ? Math.sin(((phys.p - 0.36) / 0.08) * Math.PI)
        : ((phys.p >= 0.62 && phys.p <= 0.76) ? 0.48 * Math.sin(((phys.p - 0.62) / 0.14) * Math.PI) : 0.08);

      gu.uLugPeak.value = lugU;
      gu.uCamPeak.value = camU;
      gu.uBufferHitPeak.value = bufHitU;
      gu.uFcgPeak.value = clamp01(fcgBreakWindow);
      gu.uMagBind.value = isFlatMagBind ? 0.98 : 0.0;

      // Base material color stays cool sapphire so per-pixel GPU hotspots (~4 mm real fade) stand out cleanly!
      const applyCoolBase = (mat, emissiveBoost = 0.0) => {
        evalStressColor(0.02, mat.color);
        evalStressColor(clamp01(emissiveBoost), mat.emissive);
        mat.emissiveIntensity = 0.08 + emissiveBoost * 0.14;
      };
      applyCoolBase(this._roleMaterials.lugs, lugU * 0.35);
      applyCoolBase(this._roleMaterials.cam, camU * 0.30);
      applyCoolBase(this._roleMaterials.carrier, Math.max(camU, bufHitU) * 0.22);
      applyCoolBase(this._roleMaterials.underside, isFlatMagBind ? 0.65 : 0.0);
      applyCoolBase(this._roleMaterials.gasSys, clamp01(phys.gasCavityPsi / (CYCLE.chamber_peak_psi * 0.055)) * 0.25);
      applyCoolBase(this._roleMaterials.barrel, lugU * 0.25);
      applyCoolBase(this._roleMaterials.fcg, fcgBreakWindow * 0.25);
      applyCoolBase(this._roleMaterials.spring, Math.max(bufHitU, phys.strokeFrac * 0.35) * 0.25);

      const brassU = isFlatMagBind ? 0.95 : clamp01(phys.chamberPsi / (CYCLE.chamber_peak_psi * 0.82));
      evalStressColor(brassU, this._roleMaterials.brass.color);
      this._roleMaterials.brass.emissive.copy(this._roleMaterials.brass.color);
      this._roleMaterials.brass.emissiveIntensity = 0.12 + brassU * 0.28;
    } else if (this.visionMode === 'thermal') {
      gu.uMarvelMode.value = 2.0;
      const flashSpike = clamp01(phys.chamberPsi / CYCLE.chamber_peak_psi);
      const gasSpike = clamp01(phys.gasCavityPsi / (CYCLE.chamber_peak_psi * 0.052));
      const postFireWave = phys.p >= 0.38 ? clamp01((phys.p - 0.38) / 0.52) : 0.0;
      this._heatAccum = THREE.MathUtils.lerp(this._heatAccum, (0.28 + flashSpike * 0.55) * Math.sqrt(hProf), Math.min(1, (dt || 0.016) * 3.0));
      gu.uLugPeak.value = flashSpike;
      gu.uCamPeak.value = gasSpike;
      gu.uHeatSoak.value = clamp01(this._heatAccum);
      // Axial heat bloom expands down the barrel from chamber out toward muzzle as timeline advances!
      gu.uHeatBloomZ.value = (0.72 + postFireWave * 1.95) * (0.8 + 0.35 * hProf);

      const applyCoolThermalBase = (mat, glowU = 0.0) => {
        evalThermalColor(0.04, mat.color);
        evalThermalColor(clamp01(glowU), mat.emissive);
        mat.emissiveIntensity = 0.12 + glowU * 0.32;
      };
      applyCoolThermalBase(this._roleMaterials.lugs, 0.25 + flashSpike * 0.45);
      applyCoolThermalBase(this._roleMaterials.barrel, this._heatAccum * 0.55 + flashSpike * 0.35);
      applyCoolThermalBase(this._roleMaterials.gasSys, 0.32 + gasSpike * 0.45);
      applyCoolThermalBase(this._roleMaterials.carrier, this._carrierShotWarmth * 0.45 + gasSpike * 0.30);
      applyCoolThermalBase(this._roleMaterials.underside, 0.04);
      applyCoolThermalBase(this._roleMaterials.cam, 0.16 + gasSpike * 0.25);
      applyCoolThermalBase(this._roleMaterials.fcg, 0.05);
      applyCoolThermalBase(this._roleMaterials.spring, 0.05 + phys.strokeFrac * 0.08);

      // Spent/ejected brass acts as Stoner's thermal heat sink (~84% FLIR orange-yellow!)
      const brassHeat = (phys.p >= 0.425 && phys.p <= 0.88) ? 0.84 : 0.16;
      evalThermalColor(brassHeat, this._roleMaterials.brass.color);
      this._roleMaterials.brass.emissive.copy(this._roleMaterials.brass.color);
      this._roleMaterials.brass.emissiveIntensity = 0.22 + brassHeat * 0.58;
    } else if (this.visionMode === 'gas') {
      gu.uMarvelMode.value = 0.0;
      const chNorm = clamp01(phys.chamberPsi / CYCLE.chamber_peak_psi);
      const gasNorm = clamp01(phys.gasCavityPsi / (CYCLE.chamber_peak_psi * 0.052));
      if (this._gasChamberMesh) {
        this._gasChamberMesh.material.opacity = chNorm * 0.88;
        this._gasChamberMesh.scale.set(1, 1, 0.4 + (1.0 - chNorm * 0.3) * 2.8);
      }
      if (this._gasTubeStreamMesh) {
        const tubeStartZ = boltFaceZ - 0.62;
        const tubeSpan = gasPortZ - tubeStartZ;
        this._gasTubeStreamMesh.position.set(0, boreY + 0.24, (tubeStartZ + gasPortZ) * 0.5);
        this._gasTubeStreamMesh.scale.set(1, 1, tubeSpan / 2.86);
        this._gasTubeStreamMesh.material.opacity = Math.max(chNorm * 0.35, gasNorm * 0.92);
      }
      if (this._gasPistonCavityMesh) {
        this._gasPistonCavityMesh.material.opacity = gasNorm * 0.92;
        this._gasPistonCavityMesh.scale.set(1.0 + gasNorm * 0.18, 1.0 + gasNorm * 0.18, 0.75 + phys.strokeFrac * 0.65);
      }
      evalStressColor(0.35 + gasNorm * 0.65, this._roleMaterials.gasSys.color);
      this._roleMaterials.gasSys.emissive.copy(this._roleMaterials.gasSys.color);
      this._roleMaterials.gasSys.emissiveIntensity = 0.25 + gasNorm * 0.65;
    }

    // 2) Render 68.0 ms Ballistic Oscilloscope
    if (this.oscVisible) {
      this._renderOscilloscope(phys);
    }

    // 3) Pulse Slicer Laser Sheet
    if (this.slicerActive) {
      this._updateSlicerPlaneTransform();
    }

    // 4) Update Live 3D Blueprint Force Arrows
    if (this.blueprintActive && this.blueprintGroup) {
      const fa = this._forceArrows;
      const chLbf = Math.round((phys.chamberPsi / 55000) * 6200);
      fa.chamber.arrow.setLength(0.28 + (chLbf / 6200) * 1.35, 0.20, 0.12);
      fa.chamber.badge.position.copy(fa.chamber.origin).add(new THREE.Vector3(0, 0.22, 0.55));

      const gasLbf = Math.round((phys.gasCavityPsi / 2850) * 485);
      fa.gas.arrow.setLength(0.25 + (gasLbf / 485) * 1.10, 0.18, 0.11);
      fa.gas.badge.position.copy(fa.gas.origin).add(new THREE.Vector3(0, 0.24, -0.45));

      fa.spring.arrow.setLength(0.35 + phys.strokeFrac * 0.95, 0.18, 0.11);
      fa.spring.badge.position.copy(fa.spring.origin).add(new THREE.Vector3(0, -0.22, 0.45));

      const magForce = isFlatMagBind ? 1.25 : 0.45;
      fa.mag.arrow.setLength(magForce, 0.18, 0.11);
      fa.mag.arrow.setColor(new THREE.Color(isFlatMagBind ? 0xef4444 : 0x4ade80));
      fa.mag.badge.position.copy(fa.mag.origin).add(new THREE.Vector3(-0.38, 0.35, 0));
    }

    // 5) Update 3D CNC Cutter-Path Visibility & Feed Bead Animation
    const inCncMode = (this.ar.mode === 'cnc_cut');
    const showPaths = this.cncPathsVisible || inCncMode;
    if (this.westCncPathGroup) this.westCncPathGroup.visible = showPaths;
    if (this.eastCncPathGroup) this.eastCncPathGroup.visible = this.cncPathsVisible || true; // Always enrich East Cell E1!
    for (const item of this._cncPathPulses) {
      const sc = item.scale;
      const u = (elapsed * 0.42) % 1.0;
      const side = u < 0.5 ? -1 : 1;
      const lu = (u % 0.5) * 2.0;
      const ang = lu * Math.PI * 36.0;
      item.bead.position.set(
        side * 0.088 * sc + Math.cos(ang) * 0.036 * sc,
        0.012 * sc,
        (-0.48 + lu * 0.96) * sc + Math.sin(ang) * 0.026 * sc
      );
    }

    // Pulse Downrange Boresight Gong on Bullet Impact!
    if (this._gongHitGlowMat) {
      const imp = (phys.p >= 0.60 && phys.p <= 0.68) ? Math.sin(((phys.p - 0.60) / 0.08) * Math.PI) : 0;
      this._gongHitGlowMat.color.setHex(imp > 0.1 ? 0x4ade80 : 0xf4c45a);
    }

    // 6) Through-the-Glass 1-8x24 FFP Scope Cam Override!
    if (this.scopeCamActive) {
      const boreY = this.ar.boreY ?? 2.40;
      const boltFaceZ = this.ar.boltFaceZ ?? 7.65;
      const recZ = this.ar.scopeOpticGroup?.position.z || 0;
      const recPitch = this.ar.scopeOpticGroup?.rotation.x || 0;

      // Eye-box right behind hollow LPVO ocular bell (-3.34m from boltFaceZ), looking straight through etched FFP reticle!
      this.camera.near = 0.02;
      this.camera.position.set(0, boreY + 0.96, boltFaceZ - 3.36 + recZ);
      this.camera.up.set(0, 1, 0);
      const fovForZoom = THREE.MathUtils.lerp(28.0, 6.2, (this.scopeZoomMag - 1.0) / 7.0);
      if (Math.abs(this.camera.fov - fovForZoom) > 0.04) {
        this.camera.fov = fovForZoom;
        this.camera.updateProjectionMatrix();
      }
      // Scale FFP reticle slightly with magnification just like a real First-Focal-Plane optic!
      if (this.ar.scopeReticleMesh) {
        const ffpScale = THREE.MathUtils.lerp(0.88, 1.08, (this.scopeZoomMag - 1.0) / 7.0);
        this.ar.scopeReticleMesh.scale.setScalar(ffpScale);
      }
      this.camera.lookAt(0, boreY + 0.90 - recPitch * 8.0, 14.35);
      return true;
    }

    if (this.ar.scopeReticleMesh) {
      this.ar.scopeReticleMesh.scale.setScalar(1.0);
    }
    return false;
  }
}
