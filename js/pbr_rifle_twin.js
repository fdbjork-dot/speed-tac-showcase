// Speed-Tac Modular M4A1 / AR-15 PBR Digital Twin & First-Person Rig (js/pbr_rifle_twin.js)
// Loads assets/models/m4a1_pbr_modular_v3.glb (PsyTi 'No_logo' M4A1 + Scrubbed Windowed 30-Rd Mag
// with 14 visible 5.56x45mm brass rounds + Undecimated 16,602-vert Speed-Tac Dual-Relief Carrier CAD)
// and exposes window.SpeedTacPbrRifle = { loadKit, createFirstPersonRig, applyBuildToRig, triggerShotImpulse }.

import * as DEFAULT_THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import {
  evaluateBuildStats,
  referenceCycle,
  CARRIER_FINISHES,
  BARREL_LININGS,
  CYCLE,
} from './engine/index.js';

const PBR_GLB_URL = './assets/models/m4a1_pbr_modular_v3.glb?v=20261205v3';
const OPTIC_BENCH_GLB_URL = './assets/models/ar15_bench_parts_kit.glb?v=20261204b';
const OPTIC_LPVO_GLB_URL = './assets/models/ar15_lpvo_and_mlok_kit.glb?v=20261203m';
const V4_HARDWARE_GLB_URLS = {
  acog_ta31: './assets/models/v4_hardware/acog_ta31.glb?v=20261206v4',
  cco_m68: './assets/models/v4_hardware/cco_m68.glb?v=20261206v4',
  lpvo_1_6x24: './assets/models/v4_hardware/lpvo_1_6x24.glb?v=20261206v4',
  brake_3chamber: './assets/models/v4_hardware/brake_3chamber.glb?v=20261206v4',
  suppressor_qd556: './assets/models/v4_hardware/suppressor_qd556.glb?v=20261206v4',
};

let _kitPromise = null;
let _kitCache = null;
let _v4HardwarePromise = null;
let _v4HardwareCache = null;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function upgradePbrTextures(root) {
  let texSet = new Set();
  let meshCount = 0;
  let triCount = 0;
  root.traverse((node) => {
    if (!node.isMesh) return;
    meshCount++;
    const geo = node.geometry;
    if (geo) {
      triCount += geo.index ? (geo.index.count / 3) : ((geo.attributes?.position?.count || 0) / 3);
    }
    node.castShadow = true;
    node.receiveShadow = true;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const m of mats) {
      if (!m) continue;
      m.envMapIntensity = m.transparent ? 1.45 : 1.35;
      for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
        const tx = m[slot];
        if (tx) {
          tx.anisotropy = 8;
          texSet.add(tx.uuid);
        }
      }
      if (m.name && m.name.includes('Windowed_Mag_Glass')) {
        m.transparent = true;
        m.opacity = 0.34;
        m.roughness = 0.09;
        m.metalness = 0.05;
        m.depthWrite = false;
        m.renderOrder = 4;
      }
    }
  });
  return {
    meshCount,
    triCount: Math.round(triCount),
    textureCount: texSet.size,
  };
}

function cloneSubtreeWithClonedMaterials(srcNode, cloneFinishMats = false) {
  if (!srcNode) return null;
  const cloned = srcNode.clone(true);
  const finishMats = [];
  const matMap = new Map();
  cloned.traverse((n) => {
    if (!n.isMesh || !n.material) return;
    n.castShadow = !n.material.transparent;
    n.receiveShadow = !n.material.transparent;
    if (cloneFinishMats) {
      if (!matMap.has(n.material)) {
        matMap.set(n.material, n.material.clone());
      }
      n.material = matMap.get(n.material);
      finishMats.push(n.material);
    }
  });
  cloned.userData.clonedMaterials = finishMats;
  return cloned;
}

export function loadV4HardwareGlbs(opts = {}) {
  if (_v4HardwareCache && !opts.forceReload) {
    return Promise.resolve(_v4HardwareCache);
  }
  if (_v4HardwarePromise && !opts.forceReload) {
    return _v4HardwarePromise;
  }
  const loader = new GLTFLoader();
  const loadOne = (url) => new Promise((resolve) => {
    loader.load(
      url,
      (g) => {
        if (g?.scene) upgradePbrTextures(g.scene);
        resolve(g?.scene || null);
      },
      undefined,
      () => resolve(null)
    );
  });
  _v4HardwarePromise = Promise.all([
    loadOne(V4_HARDWARE_GLB_URLS.acog_ta31),
    loadOne(V4_HARDWARE_GLB_URLS.cco_m68),
    loadOne(V4_HARDWARE_GLB_URLS.lpvo_1_6x24),
    loadOne(V4_HARDWARE_GLB_URLS.brake_3chamber),
    loadOne(V4_HARDWARE_GLB_URLS.suppressor_qd556),
  ]).then(([acog_ta31, cco_m68, lpvo_1_6x24, brake_3chamber, suppressor_qd556]) => {
    _v4HardwareCache = {
      acog_ta31,
      cco_m68,
      lpvo_1_6x24,
      brake_3chamber,
      suppressor_qd556,
    };
    return _v4HardwareCache;
  });
  return _v4HardwarePromise;
}

export function loadKit(opts = {}) {
  if (_kitCache && !opts.forceReload) {
    return Promise.resolve(_kitCache);
  }
  if (_kitPromise && !opts.forceReload) {
    return _kitPromise;
  }

  const loader = new GLTFLoader();
  const loadOptional = (url) => new Promise((resolve) => {
    loader.load(url, (g) => resolve(g?.scene || null), undefined, () => resolve(null));
  });

  _kitPromise = Promise.all([
    new Promise((resolve, reject) => {
      loader.load(
        opts.url || PBR_GLB_URL,
        (gltf) => resolve(gltf),
        undefined,
        (err) => reject(err)
      );
    }),
    loadOptional(OPTIC_BENCH_GLB_URL),
    loadOptional(OPTIC_LPVO_GLB_URL),
    loadV4HardwareGlbs(opts),
  ]).then(([gltf, benchOpticScene, lpvoScene, v4Hardware]) => {
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const telemetry = upgradePbrTextures(scene);

    const nodes = {};
    const groupNames = [
      'Upper_Receiver',
      'Lower_Receiver',
      'Firing_Mechanism_Group',
      'Carrier_Group',
      'Charging_Handle',
      'Buffer_Tube',
      'Stock_M4SS',
      'Pistol_Grip_A2',
      'Barrel_145_M4',
      'Barrel_160_HBAR',
      'Barrel_103_Light',
      'Flash_Hider_A2',
      'Gas_Block_MK12',
      'Gas_Block_Sight',
      'Handguard_KAC_RIS',
      'Handguard_Carbine',
      'Iron_Sight_A2_Front',
      'Iron_Sight_A2_Rear',
      'Rearsight_Carry_Handle',
      'Magazine_Stanag',
      'Magazine_Windowed_30',
      'Ammo_556_Round',
      'Ammo_556_SpentCase',
    ];
    for (const nm of groupNames) {
      nodes[nm] = scene.getObjectByName(nm) || null;
    }

    // Extract 18:1 sculpted optics and scale to 1:1 metric (1 / 18) for Picatinny rail mounting
    const optics1x = {
      reddot: null,
      prism4x: null,
      lpvo: null,
    };
    if (benchOpticScene) {
      const rd = benchOpticScene.getObjectByName('opticRedDotGroup');
      if (rd) {
        optics1x.reddot = rd.clone(true);
        optics1x.reddot.scale.setScalar(1 / 18);
      }
      const pr = benchOpticScene.getObjectByName('opticPrismGroup');
      if (pr) {
        optics1x.prism4x = pr.clone(true);
        optics1x.prism4x.scale.setScalar(1 / 18);
      }
    }
    if (lpvoScene) {
      const lpvoGrp = new DEFAULT_THREE.Group();
      lpvoGrp.name = 'PBR_LPVO_1_6x24';
      lpvoScene.traverse((n) => {
        if (n.isMesh && !(n.name || '').startsWith('Handguard_')) {
          lpvoGrp.add(n.clone());
        }
      });
      lpvoGrp.scale.setScalar(1 / 18);
      optics1x.lpvo = lpvoGrp;
    }

    _kitCache = {
      gltf,
      scene,
      nodes,
      optics1x,
      v4Hardware: v4Hardware || _v4HardwareCache || {},
      telemetry,
      loadedAt: performance.now(),
    };
    return _kitCache;
  });

  return _kitPromise;
}

function normalizeFinishKey(rawFinish) {
  const f = String(rawFinish || 'np3').toLowerCase();
  if (f === 'st2' || f.includes('nitride')) return 'nitride';
  if (f.includes('phosphate') || f === 'milspec') return 'phosphate';
  if (f.includes('dlc')) return 'dlc';
  return 'np3';
}

function _ensureV4HardwareNodesOnRig(rig) {
  if (!rig || !rig.opticMount || !rig.barrelGroup) return false;
  const hw = _v4HardwareCache || _kitCache?.v4Hardware || null;
  if (!hw) return false;

  const parentMask = typeof rig.layers?.mask === 'number' ? rig.layers.mask : null;
  const hideLenses = Boolean(rig.userData?.hideOpticLenses || (parentMask !== null && parentMask !== 1));

  const mountCloned = (src, name, parent, pos, isOptic = false) => {
    if (!src) return null;
    const node = cloneSubtreeWithClonedMaterials(src, false);
    if (!node) return null;
    node.name = name;
    node.position.set(pos[0], pos[1], pos[2]);
    node.visible = false;
    node.traverse((child) => {
      if (parentMask !== null && child.layers) child.layers.mask = parentMask;
      if (isOptic && hideLenses && child.isMesh) {
        const nm = (child.name || '').toLowerCase();
        if (nm.includes('lens') || nm.includes('reticle')) child.visible = false;
      }
    });
    parent.add(node);
    return node;
  };

  if (!rig.userData.v4AcogNode && hw.acog_ta31) {
    rig.userData.v4AcogNode = mountCloned(hw.acog_ta31, 'V4_Mounted_ACOG_TA31', rig.opticMount, [0, 0.0265, -0.072], true);
  }
  if (!rig.userData.v4CcoNode && hw.cco_m68) {
    rig.userData.v4CcoNode = mountCloned(hw.cco_m68, 'V4_Mounted_CCO_M68', rig.opticMount, [0, 0.0265, -0.055], true);
  }
  if (!rig.userData.v4LpvoNode && hw.lpvo_1_6x24) {
    rig.userData.v4LpvoNode = mountCloned(hw.lpvo_1_6x24, 'V4_Mounted_LPVO_1_6x24', rig.opticMount, [0, 0.0265, -0.062], true);
  }
  if (!rig.userData.v4BrakeNode && hw.brake_3chamber) {
    rig.userData.v4BrakeNode = mountCloned(hw.brake_3chamber, 'V4_Mounted_Brake_3Chamber', rig.barrelGroup, [0, 0, 0.388], false);
  }
  if (!rig.userData.v4SuppressorNode && hw.suppressor_qd556) {
    rig.userData.v4SuppressorNode = mountCloned(hw.suppressor_qd556, 'V4_Mounted_Suppressor_QD556', rig.barrelGroup, [0, 0, 0.435], false);
  }
  return Boolean(rig.userData.v4AcogNode || rig.userData.v4CcoNode || rig.userData.v4BrakeNode || rig.userData.v4SuppressorNode);
}

export function syncV4HardwareOnRifle(rig, buildInput = {}) {
  if (!rig) return null;
  const merged = {
    ...(rig.userData?.activeBuild || {}),
    ...(buildInput || {}),
  };

  // Trigger async load if V4 GLBs aren't cached yet, then re-sync automatically once ready
  if (!_v4HardwareCache) {
    loadV4HardwareGlbs().then(() => {
      if (rig && rig.userData) syncV4HardwareOnRifle(rig, rig.userData.activeBuild || merged);
    }).catch(() => {});
  }
  _ensureV4HardwareNodesOnRig(rig);

  const barrelId = String(merged.barrel || 'barrel_standard').toLowerCase();
  const isHeavy16 = barrelId.includes('heavy') || barrelId.includes('16');
  const muzzleAdvanceZ = isHeavy16 ? 0.0366 : 0.0;

  // 1. Optic V4 GLB Swap (ACOG TA31 / M68 CCO -> sculpted Blender GLBs; LPVO / Irons -> stock nodes)
  const opticId = String(merged.optic || 'optic_lpvo').toLowerCase();
  const isIrons = opticId.includes('iron');
  const isCco = opticId.includes('cco') || opticId.includes('reddot') || opticId.includes('red_dot');
  const isAcog = opticId.includes('acog') || opticId.includes('prism');
  const isLpvo = !isIrons && !isCco && !isAcog;

  const hasV4Acog = Boolean(rig.userData.v4AcogNode);
  const hasV4Cco = Boolean(rig.userData.v4CcoNode);
  const hasV4Lpvo = Boolean(rig.userData.v4LpvoNode);

  if (rig.userData.v4AcogNode) rig.userData.v4AcogNode.visible = isAcog;
  if (rig.userData.v4CcoNode) rig.userData.v4CcoNode.visible = isCco;
  if (rig.userData.v4LpvoNode) rig.userData.v4LpvoNode.visible = isLpvo;

  if (rig.userData.opticPrismNode) rig.userData.opticPrismNode.visible = isAcog && !hasV4Acog;
  if (rig.userData.opticRedDotNode) rig.userData.opticRedDotNode.visible = isCco && !hasV4Cco;
  if (rig.userData.opticLpvoNode) rig.userData.opticLpvoNode.visible = isLpvo && !hasV4Lpvo;

  // 2. Muzzle Device / Suppressor V4 GLB Swap (Brake / QD Suppressor -> sculpted Blender GLBs; A2 -> stock Flash_Hider_A2)
  const rawSupp = String(merged.suppressor || merged.v4SuppressorId || '').toLowerCase();
  const rawMuzzle = String(merged.muzzleDevice || merged.v4MuzzleDeviceId || merged.muzzle || '').toLowerCase();
  const useSuppressor = rawSupp.includes('supp') || rawMuzzle.includes('supp');
  const useBrake = !useSuppressor && (rawMuzzle.includes('brake') || rawMuzzle.includes('3chamber'));

  const hasV4Supp = Boolean(rig.userData.v4SuppressorNode);
  const hasV4Brake = Boolean(rig.userData.v4BrakeNode);

  if (rig.userData.v4BrakeNode) {
    rig.userData.v4BrakeNode.position.set(0, 0, 0.388 + muzzleAdvanceZ);
    rig.userData.v4BrakeNode.visible = useBrake;
  }
  if (rig.userData.v4SuppressorNode) {
    rig.userData.v4SuppressorNode.position.set(0, 0, 0.435 + muzzleAdvanceZ);
    rig.userData.v4SuppressorNode.visible = useSuppressor;
  }
  if (rig.userData.flashHider) {
    rig.userData.flashHider.position.z = muzzleAdvanceZ;
    rig.userData.flashHider.visible = !(useSuppressor && hasV4Supp) && !(useBrake && hasV4Brake);
  }
  if (rig.muzzleTip) {
    const tipZ = (useSuppressor && hasV4Supp) ? 0.516 : ((useBrake && hasV4Brake) ? 0.422 : 0.398);
    rig.muzzleTip.position.set(0, 0, tipZ + muzzleAdvanceZ);
  }

  const state = {
    optic: isAcog ? 'acog_ta31' : (isCco ? 'cco_m68' : (isIrons ? 'irons' : 'lpvo')),
    muzzle: useSuppressor ? 'suppressor_qd556' : (useBrake ? 'brake_3chamber' : 'flash_hider_a2'),
    v4AcogVisible: Boolean(rig.userData.v4AcogNode?.visible),
    v4CcoVisible: Boolean(rig.userData.v4CcoNode?.visible),
    v4BrakeVisible: Boolean(rig.userData.v4BrakeNode?.visible),
    v4SuppressorVisible: Boolean(rig.userData.v4SuppressorNode?.visible),
  };
  rig.userData.v4HardwareState = state;
  return state;
}

export function applyBuildToRig(rig, buildInput = {}) {
  if (!rig) return null;
  const THREE = rig.userData.THREE || DEFAULT_THREE;
  const mergedBuild = {
    ...(rig.userData.activeBuild || {}),
    ...(buildInput || {}),
  };
  // Normalize aliases (finish -> carrierFinish, mag -> magazine)
  if (buildInput.finish && !buildInput.carrierFinish) {
    mergedBuild.carrierFinish = buildInput.finish;
  }
  if (buildInput.mag && !buildInput.magazine) {
    const m = String(buildInput.mag);
    mergedBuild.magazine = m.startsWith('mag_') ? m : `mag_${m}`;
  }

  let evalStats = null;
  try {
    evalStats = evaluateBuildStats(mergedBuild);
  } catch (_) {
    evalStats = evaluateBuildStats();
  }
  const b = evalStats?.build || mergedBuild;
  // Preserve V4 muzzle/suppressor selection across build evaluations
  const resolvedBuild = {
    ...b,
    muzzleDevice: mergedBuild.muzzleDevice ?? mergedBuild.v4MuzzleDeviceId ?? b.muzzleDevice,
    suppressor: mergedBuild.suppressor !== undefined ? mergedBuild.suppressor : (mergedBuild.v4SuppressorId ?? b.suppressor ?? null),
  };
  rig.userData.activeBuild = resolvedBuild;
  rig.userData.activeStats = evalStats;

  // 1. Carrier Variant (Speed-Tac Dual-Relief vs Standard Flat / Lightweight) & Finish PBR
  const carrierId = String(b.carrier || mergedBuild.carrier || 'carrier_speedtac').toLowerCase();
  const isSpeedTac = carrierId.includes('speedtac') || carrierId === 'relief_geometry';
  const finishKey = normalizeFinishKey(b.carrierFinish || mergedBuild.finish || 'np3');
  const finishCfg = CARRIER_FINISHES[finishKey]?.pbr || CARRIER_FINISHES.np3.pbr;

  if (rig.carrierGroup) {
    const reliefNode = rig.carrierGroup.getObjectByName('SpeedTac_DualRelief_Pockets');
    if (reliefNode) reliefNode.visible = isSpeedTac;

    const carrierMats = rig.userData.carrierFinishMats || [];
    for (const mat of carrierMats) {
      if (!mat) continue;
      if (mat.color) mat.color.setHex(finishCfg.color);
      mat.roughness = finishCfg.roughness;
      mat.metalness = finishCfg.metalness;
      mat.envMapIntensity = finishCfg.env;
      mat.needsUpdate = true;
    }
  }

  // 2. Barrel Profile & Length (14.5" Light, 14.5" Standard M4, 16" Heavy HBAR) + Lining Finish
  const barrelId = String(b.barrel || mergedBuild.barrel || 'barrel_standard').toLowerCase();
  const isHeavy16 = barrelId.includes('heavy') || barrelId.includes('16');
  const isLight = barrelId.includes('light');
  const muzzleAdvanceZ = isHeavy16 ? 0.0366 : 0.0;

  if (rig.userData.barrel145) {
    rig.userData.barrel145.visible = !isHeavy16;
    const radScale = isLight ? 0.86 : 1.0;
    rig.userData.barrel145.scale.set(radScale, radScale, 1.0);
  }
  if (rig.userData.barrel160) {
    rig.userData.barrel160.visible = isHeavy16;
  }
  if (rig.userData.barrel103) {
    rig.userData.barrel103.visible = false;
  }
  if (rig.userData.flashHider) {
    rig.userData.flashHider.position.z = muzzleAdvanceZ;
  }
  if (rig.muzzleTip) {
    rig.muzzleTip.position.set(0, 0, 0.398 + muzzleAdvanceZ);
  }

  const liningKey = String(b.barrelLining || 'nitrided').toLowerCase();
  const liningCfg = BARREL_LININGS[liningKey] || BARREL_LININGS.nitrided;
  for (const bm of (rig.userData.barrelFinishMats || [])) {
    if (!bm) continue;
    if (bm.color && liningKey === 'stainless') {
      bm.color.setHex(0xd6dee8);
    } else if (bm.color) {
      bm.color.setHex(0xffffff);
    }
    bm.roughness = clamp(liningCfg.rough, 0.20, 0.65);
    bm.metalness = clamp(liningCfg.metal, 0.65, 0.95);
    bm.needsUpdate = true;
  }

  // 3. Handguard Selection (KAC RIS Quad-Rail vs Classic M4 Carbine Clamshell)
  const explicitHg = String(mergedBuild.handguard || '').toLowerCase();
  let useCarbineHg = false;
  if (explicitHg.includes('carbine') || explicitHg.includes('rib') || explicitHg.includes('clamshell')) {
    useCarbineHg = true;
  } else if (explicitHg.includes('kac') || explicitHg.includes('quad') || explicitHg.includes('ris')) {
    useCarbineHg = false;
  } else {
    // Smart build-driven visual variety when handguard is unspecified
    const opticIdCheck = String(b.optic || mergedBuild.optic || 'optic_lpvo').toLowerCase();
    useCarbineHg = isLight || (opticIdCheck.includes('iron') && !isSpeedTac);
  }
  if (rig.handguardKac) rig.handguardKac.visible = !useCarbineHg;
  if (rig.handguardCarbine) rig.handguardCarbine.visible = useCarbineHg;

  // 4. Optic, Carry Handle, Rear A2 Sight & Gas Block Sight vs Low-Profile MK12
  const opticId = String(b.optic || mergedBuild.optic || 'optic_lpvo').toLowerCase();
  const isIrons = opticId.includes('iron');
  const isRedDot = opticId.includes('cco') || opticId.includes('reddot') || opticId.includes('red_dot');
  const isPrism = opticId.includes('acog') || opticId.includes('prism');
  const isLpvo = !isIrons && !isRedDot && !isPrism;

  const useCarryHandle = isIrons && mergedBuild.sightStyle !== 'buis';
  if (rig.carryHandle) rig.carryHandle.visible = useCarryHandle;
  if (rig.ironRear) rig.ironRear.visible = isIrons && !useCarryHandle;
  if (rig.userData.ironFront) rig.userData.ironFront.visible = false;

  // Use A2 Front Sight Gas Block on Irons or Red Dot lower-1/3 cowitness; low-profile MK12 on magnified glass!
  const useFsbSight = isIrons || (isRedDot && useCarbineHg);
  if (rig.userData.gasBlockSight) rig.userData.gasBlockSight.visible = useFsbSight;
  if (rig.userData.gasBlockMk12) rig.userData.gasBlockMk12.visible = !useFsbSight;

  if (rig.userData.opticRedDotNode) rig.userData.opticRedDotNode.visible = isRedDot;
  if (rig.userData.opticPrismNode) rig.userData.opticPrismNode.visible = isPrism;
  if (rig.userData.opticLpvoNode) rig.userData.opticLpvoNode.visible = isLpvo;

  // Mount / swap sculpted Blender V4 optics (ACOG TA31, M68 CCO) & muzzle devices (3-Chamber Brake, QD 5.56 Suppressor)
  syncV4HardwareOnRifle(rig, resolvedBuild);

  // 5. Magazine Selection (Windowed 30-Rd Polymer w/ 14 visible 5.56 brass rounds vs STANAG 30-Rd Metal)
  const magId = String(b.magazine || mergedBuild.mag || 'mag_pmag_30').toLowerCase();
  const useStanag = magId.includes('usgi') || magId.includes('stanag');
  if (rig.userData.magWindowedNode) rig.userData.magWindowedNode.visible = !useStanag;
  if (rig.userData.magStanagNode) rig.userData.magStanagNode.visible = useStanag;

  // 6. Trigger visual micro-tint (Cassette / Match Two-Stage vs Mil-Spec)
  const trigId = String(b.trigger || mergedBuild.trigger || 'trig_milspec').toLowerCase();
  if (rig.userData.triggerShoeMesh?.material) {
    const tm = rig.userData.triggerShoeMesh.material;
    if (trigId.includes('cassette')) {
      tm.color?.setHex(0xeab308);
    } else if (trigId.includes('twostage')) {
      tm.color?.setHex(0xcbd5e1);
    } else {
      tm.color?.setHex(0xffffff);
    }
  }

  return evalStats;
}

function populateRigFromKit(rig, kit) {
  if (!rig || !kit || rig.userData.kitPopulated) return;
  const THREE = rig.userData.THREE || DEFAULT_THREE;
  rig.userData.kitPopulated = true;

  // Remove temporary placeholder meshes if any
  if (rig.userData.placeholderGroup) {
    rig.weaponPivot.remove(rig.userData.placeholderGroup);
    rig.userData.placeholderGroup = null;
  }

  const { nodes, optics1x } = kit;

  // Upper & Dust Cover
  const upperClone = cloneSubtreeWithClonedMaterials(nodes.Upper_Receiver, false);
  if (upperClone) {
    const portCover = upperClone.getObjectByName('Upper_Receiver_PortCover');
    if (portCover) {
      // Open dust cover downward on right (-X) flank so reciprocating Speed-Tac carrier shines!
      portCover.rotation.z = 0.0;
      rig.userData.portCoverMesh = portCover;
    }
    rig.upperGroup.add(upperClone);
  }

  // Lower & FCG & Grip & Buffer Tube & Stock
  const lowerClone = cloneSubtreeWithClonedMaterials(nodes.Lower_Receiver, false);
  if (lowerClone) rig.lowerGroup.add(lowerClone);

  const fcgClone = cloneSubtreeWithClonedMaterials(nodes.Firing_Mechanism_Group, true);
  if (fcgClone) {
    rig.userData.triggerShoeMesh = fcgClone.getObjectByName('Lower_Trigger_Shoe') || null;
    rig.lowerGroup.add(fcgClone);
  }

  const gripClone = cloneSubtreeWithClonedMaterials(nodes.Pistol_Grip_A2, false);
  if (gripClone) rig.lowerGroup.add(gripClone);

  const bufTubeClone = cloneSubtreeWithClonedMaterials(nodes.Buffer_Tube, false);
  if (bufTubeClone) rig.lowerGroup.add(bufTubeClone);

  const stockClone = cloneSubtreeWithClonedMaterials(nodes.Stock_M4SS, false);
  if (stockClone) rig.lowerGroup.add(stockClone);

  // Undecimated 16,602-Vert Bolt Carrier Group (clone materials so finish swaps per-rig cleanly!)
  const bcgClone = cloneSubtreeWithClonedMaterials(nodes.Carrier_Group, true);
  if (bcgClone) {
    const finishMats = [];
    bcgClone.traverse((n) => {
      if (!n.isMesh || !n.material) return;
      if (n.name === 'SM_M4_Bolt_Carrier' || n.name === 'SM_M4_Bolt_Carrier_Key' || n.name === 'SpeedTac_CenterGuideRib') {
        if (!finishMats.includes(n.material)) finishMats.push(n.material);
      }
    });
    rig.userData.carrierFinishMats = finishMats;
    rig.carrierGroup.add(bcgClone);
  }

  // Charging Handle
  const chClone = cloneSubtreeWithClonedMaterials(nodes.Charging_Handle, false);
  if (chClone) rig.chargingHandle.add(chClone);

  // Barrels, Flash Hider, Gas Blocks
  const barrelMats = [];
  const b145 = cloneSubtreeWithClonedMaterials(nodes.Barrel_145_M4, true);
  const b160 = cloneSubtreeWithClonedMaterials(nodes.Barrel_160_HBAR, true);
  const b103 = cloneSubtreeWithClonedMaterials(nodes.Barrel_103_Light, true);
  for (const bNode of [b145, b160, b103]) {
    if (!bNode) continue;
    bNode.traverse((n) => {
      if (n.isMesh && n.material && !barrelMats.includes(n.material)) barrelMats.push(n.material);
    });
    rig.barrelGroup.add(bNode);
  }
  rig.userData.barrel145 = b145;
  rig.userData.barrel160 = b160;
  rig.userData.barrel103 = b103;
  rig.userData.barrelFinishMats = barrelMats;

  const fhClone = cloneSubtreeWithClonedMaterials(nodes.Flash_Hider_A2, false);
  if (fhClone) {
    rig.barrelGroup.add(fhClone);
    rig.userData.flashHider = fhClone;
  }

  const gbMk12 = cloneSubtreeWithClonedMaterials(nodes.Gas_Block_MK12, false);
  const gbSight = cloneSubtreeWithClonedMaterials(nodes.Gas_Block_Sight, false);
  if (gbMk12) rig.barrelGroup.add(gbMk12);
  if (gbSight) rig.barrelGroup.add(gbSight);
  rig.userData.gasBlockMk12 = gbMk12;
  rig.userData.gasBlockSight = gbSight;

  // Handguards (KAC RIS Quad-Rail & Classic M4 Carbine Ribbed)
  const hgKac = cloneSubtreeWithClonedMaterials(nodes.Handguard_KAC_RIS, false);
  if (hgKac) rig.handguardKac.add(hgKac);

  const hgCarb = cloneSubtreeWithClonedMaterials(nodes.Handguard_Carbine, false);
  if (hgCarb) rig.handguardCarbine.add(hgCarb);

  // Iron Sights & Detachable Carry Handle
  const ironRearClone = cloneSubtreeWithClonedMaterials(nodes.Iron_Sight_A2_Rear, false);
  if (ironRearClone) rig.ironRear.add(ironRearClone);

  const ironFrontClone = cloneSubtreeWithClonedMaterials(nodes.Iron_Sight_A2_Front, false);
  if (ironFrontClone) {
    ironFrontClone.visible = false;
    rig.barrelGroup.add(ironFrontClone);
    rig.userData.ironFront = ironFrontClone;
  }

  const carryClone = cloneSubtreeWithClonedMaterials(nodes.Rearsight_Carry_Handle, false);
  if (carryClone) rig.carryHandle.add(carryClone);

  // 3D Optics on Picatinny Rail
  if (optics1x.reddot) {
    const rd = optics1x.reddot.clone(true);
    rig.opticMount.add(rd);
    rig.userData.opticRedDotNode = rd;
  }
  if (optics1x.prism4x) {
    const pr = optics1x.prism4x.clone(true);
    rig.opticMount.add(pr);
    rig.userData.opticPrismNode = pr;
  }
  if (optics1x.lpvo) {
    const lp = optics1x.lpvo.clone(true);
    rig.opticMount.add(lp);
    rig.userData.opticLpvoNode = lp;
  }

  // Magazines (Windowed 30-Rd w/ 14 Brass Rounds + STANAG 30-Rd Metal)
  const winMag = cloneSubtreeWithClonedMaterials(nodes.Magazine_Windowed_30, false);
  if (winMag) {
    rig.magGroup.add(winMag);
    rig.userData.magWindowedNode = winMag;
  }
  const stanagMag = cloneSubtreeWithClonedMaterials(nodes.Magazine_Stanag, false);
  if (stanagMag) {
    rig.magGroup.add(stanagMag);
    rig.userData.magStanagNode = stanagMag;
  }

  // Pre-build 12-casing 3D 5.56x45mm Spent Brass Pool for zero-GC shot ejection!
  const casingPool = [];
  const spentTemplate = nodes.Ammo_556_SpentCase;
  for (let i = 0; i < 12; i++) {
    let casing;
    if (spentTemplate) {
      casing = cloneSubtreeWithClonedMaterials(spentTemplate, false);
    } else {
      casing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0047, 0.0048, 0.045, 12),
        new THREE.MeshStandardMaterial({ color: 0xd4a84f, metalness: 0.88, roughness: 0.24 })
      );
      casing.rotation.x = Math.PI * 0.5;
    }
    casing.visible = false;
    casing.userData = {
      active: false,
      age: 0,
      maxAge: 0.95,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
    };
    rig.ejectedCasingsGroup.add(casing);
    casingPool.push(casing);
  }
  rig.userData.casingPool = casingPool;
  rig.userData.casingCursor = 0;

  // Inherit caller layer mask (e.g., Layer 2 in LiveRange dual-pass rendering) across async-loaded PBR children
  const parentMask = rig.layers?.mask;
  if (typeof parentMask === 'number') {
    rig.traverse((child) => {
      if (child.layers) child.layers.mask = parentMask;
    });
  }

  applyBuildToRig(rig, rig.userData.activeBuild || {});
}

export function createFirstPersonRig(options = {}) {
  const THREE = options.THREE || DEFAULT_THREE;
  const forwardAxis = options.forwardAxis || '-Z';

  const rig = new THREE.Group();
  rig.name = 'SpeedTac_PBR_FirstPersonRig';
  rig.userData.THREE = THREE;
  rig.userData.forwardAxis = forwardAxis;
  rig.userData.activeBuild = options.build || {};
  rig.userData.shotState = {
    recoilTime: 99,
    active: false,
    strokeMax: 0.086,
    cycleDuration: 0.068,
    recoilAmpZ: 0.022,
    climbAmpX: 0.026,
    bufferThump: 1.0,
  };
  rig.userData._lastManualStepMs = 0;
  rig.userData._rafRunning = false;

  if (options.position) {
    rig.position.copy(options.position);
  } else if (forwardAxis === '-Z') {
    // Natural right-handed shouldered / peripheral ADS view in camera space
    rig.position.set(0.088, -0.086, -0.24);
  }
  if (Number.isFinite(options.scale)) {
    rig.scale.setScalar(options.scale);
  }

  // Recoil & Buffer-Thump Pivot (keeps caller's rig.position/rotation untouched!)
  const recoilPivot = new THREE.Group();
  recoilPivot.name = 'recoilPivot';
  rig.add(recoilPivot);
  rig.recoilPivot = recoilPivot;

  // Weapon Orientation Pivot (+Z native GLB muzzle -> rotated PI around Y when forwardAxis === '-Z')
  const weaponPivot = new THREE.Group();
  weaponPivot.name = 'weaponPivot';
  if (forwardAxis === '-Z') {
    weaponPivot.rotation.y = Math.PI;
  } else if (forwardAxis === '+X') {
    weaponPivot.rotation.y = -Math.PI * 0.5;
  } else if (forwardAxis === '-X') {
    weaponPivot.rotation.y = Math.PI * 0.5;
  }
  recoilPivot.add(weaponPivot);
  rig.weaponPivot = weaponPivot;

  // Required Named Sub-Nodes (created synchronously so callers can reference immediately!)
  const mkSub = (name, pos = null) => {
    const g = new THREE.Group();
    g.name = name;
    if (pos) g.position.set(pos[0], pos[1], pos[2]);
    weaponPivot.add(g);
    return g;
  };

  rig.upperGroup = mkSub('upperGroup');
  rig.lowerGroup = mkSub('lowerGroup');
  rig.barrelGroup = mkSub('barrelGroup');
  rig.carrierGroup = mkSub('carrierGroup');
  rig.chargingHandle = mkSub('chargingHandle');
  rig.ejectionPort = mkSub('ejectionPort', [-0.019, 0.002, -0.046]);
  rig.muzzleTip = mkSub('muzzleTip', [0, 0, 0.398]);
  rig.opticMount = mkSub('opticMount', [0, 0, 0]);
  rig.magGroup = mkSub('magGroup');
  rig.handguardKac = mkSub('handguardKac');
  rig.handguardCarbine = mkSub('handguardCarbine');
  rig.ironRear = mkSub('ironRear');
  rig.carryHandle = mkSub('carryHandle');

  // Ejected casings live in rig local space (independent of weapon recoil jitter after launch!)
  rig.ejectedCasingsGroup = new THREE.Group();
  rig.ejectedCasingsGroup.name = 'ejectedCasingsGroup';
  rig.add(rig.ejectedCasingsGroup);

  // Lightweight synchronous metallic placeholder while GLB streams on cold boot
  if (!_kitCache) {
    const ph = new THREE.Group();
    ph.name = 'PBR_ColdBootPlaceholder';
    const phMat = new THREE.MeshStandardMaterial({ color: 0x262d38, metalness: 0.78, roughness: 0.38 });
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.056, 0.195), phMat);
    rec.position.set(0, 0.002, -0.088);
    const bbl = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.010, 0.38, 14), phMat);
    bbl.rotation.x = Math.PI * 0.5;
    bbl.position.set(0, 0, 0.19);
    ph.add(rec, bbl);
    weaponPivot.add(ph);
    rig.userData.placeholderGroup = ph;
  }

  // Step kinematics & brass casing physics
  rig.step = (dt) => {
    rig.userData._lastManualStepMs = performance.now();
    return _stepRigKinematics(rig, dt);
  };
  rig.update = rig.step;

  if (_kitCache) {
    populateRigFromKit(rig, _kitCache);
  } else {
    loadKit().then((kit) => {
      populateRigFromKit(rig, kit);
    }).catch((err) => {
      console.warn('[SpeedTacPbrRifle] Failed to load PBR kit:', err);
    });
  }

  applyBuildToRig(rig, options.build || {});
  return rig;
}

function _stepRigKinematics(rig, rawDt) {
  const dt = clamp(Number(rawDt) || 0.016, 0.001, 0.05);
  const st = rig.userData.shotState;
  let anyActive = false;

  // 1. Recoil Kick, Muzzle Climb, Carrier Reciprocation & Buffer Bottom-Out Thump
  if (st && st.active) {
    st.recoilTime += dt;
    const t = st.recoilTime;
    const cycDur = st.cycleDuration || 0.068;

    // Carrier reciprocation (0 -> cycDur): slams rearward to strokeMax, springs back into battery
    if (t <= cycDur * 1.15) {
      anyActive = true;
      const u = clamp(t / cycDur, 0, 1);
      const strokeShape = u < 0.44
        ? Math.sin((u / 0.44) * Math.PI * 0.5)
        : Math.cos(((u - 0.44) / 0.56) * Math.PI * 0.5);
      if (rig.carrierGroup) {
        rig.carrierGroup.position.z = -strokeShape * st.strokeMax;
      }
    } else if (rig.carrierGroup) {
      rig.carrierGroup.position.z = 0;
    }

    // Physical shoulder kick + buffer bottom-out secondary thump + damped return (0 -> 0.28s)
    if (t <= 0.30) {
      anyActive = true;
      const kickEnv = Math.exp(-t * 18.0) * Math.sin(Math.min(1, t * 42.0) * Math.PI * 0.5);
      const thumpT = t - cycDur * 0.46;
      const bufferWave = thumpT > 0
        ? Math.exp(-thumpT * 26.0) * Math.sin(thumpT * 95.0) * 0.006 * st.bufferThump
        : 0;

      const signZ = rig.userData.forwardAxis === '-Z' ? 1 : -1;
      const signClimb = rig.userData.forwardAxis === '-Z' ? 1 : -1;
      rig.recoilPivot.position.z = signZ * (kickEnv * st.recoilAmpZ + Math.abs(bufferWave));
      rig.recoilPivot.position.y = kickEnv * 0.0045;
      rig.recoilPivot.rotation.x = signClimb * (kickEnv * st.climbAmpX + bufferWave * 0.45);
      rig.recoilPivot.rotation.z = kickEnv * 0.012;
    } else {
      rig.recoilPivot.position.set(0, 0, 0);
      rig.recoilPivot.rotation.set(0, 0, 0);
      st.active = false;
    }
  }

  // 2. 3D Spinning 5.56x45mm Brass Casing Ejection Pool
  const pool = rig.userData.casingPool || [];
  for (const c of pool) {
    const ud = c.userData;
    if (!ud.active) continue;
    ud.age += dt;
    if (ud.age >= ud.maxAge) {
      ud.active = false;
      c.visible = false;
      continue;
    }
    anyActive = true;
    ud.vel.y -= 9.81 * dt;
    c.position.addScaledVector(ud.vel, dt);
    c.rotation.x += ud.spin.x * dt;
    c.rotation.y += ud.spin.y * dt;
    c.rotation.z += ud.spin.z * dt;
  }

  return anyActive;
}

function _ensureAutoStepLoop(rig) {
  if (rig.userData._rafRunning || typeof requestAnimationFrame !== 'function') return;
  rig.userData._rafRunning = true;
  let lastNow = performance.now();

  const tick = (now) => {
    const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
    lastNow = now;
    // Skip stepping if host loop already called rig.step/update within the last 28ms
    const hostSteppedRecently = (now - (rig.userData._lastManualStepMs || 0)) < 28;
    const stillActive = hostSteppedRecently
      ? Boolean(rig.userData.shotState?.active || (rig.userData.casingPool || []).some((c) => c.userData.active))
      : _stepRigKinematics(rig, dt);

    if (stillActive) {
      requestAnimationFrame(tick);
    } else {
      rig.userData._rafRunning = false;
    }
  };
  requestAnimationFrame(tick);
}

export function triggerShotImpulse(rig, cycleStatsInput = {}) {
  if (!rig) return;
  const refCyc = referenceCycle();
  const cyc = cycleStatsInput?.cycle || cycleStatsInput || rig.userData.activeStats?.cycle || {};
  const fullStats = cycleStatsInput?.recoil !== undefined ? cycleStatsInput : rig.userData.activeStats;

  const shortStroke = Boolean(cyc.shortStroke);
  const strokeCap = cyc?.display?.strokeFracMax ?? 1.0;
  const cycleMs = cyc?.cycleTimeMs ?? refCyc.cycleMs ?? 68.0;
  const impactRatio = shortStroke
    ? 0.25
    : ((cyc?.bufferImpactMps ?? refCyc.vImpact) / Math.max(0.1, refCyc.vImpact));
  const recoilMod = clamp(Number(fullStats?.recoil ?? 1.0), 0.55, 1.65);

  const st = rig.userData.shotState;
  st.recoilTime = 0;
  st.active = true;
  st.strokeMax = 0.086 * clamp(strokeCap, 0.25, 1.0);
  st.cycleDuration = clamp(cycleMs / 1000, 0.045, 0.115);
  st.recoilAmpZ = 0.021 * recoilMod;
  st.climbAmpX = 0.025 * recoilMod;
  st.bufferThump = clamp(impactRatio, 0.2, 1.8);

  // Open dust cover on first shot if closed
  if (rig.userData.portCoverMesh) {
    rig.userData.portCoverMesh.rotation.y = 0;
  }

  // Launch spinning 3D 5.56x45mm brass casing along exact engine ejectionClock (1:00..5:00)
  const pool = rig.userData.casingPool;
  if (pool && pool.length > 0) {
    const idx = rig.userData.casingCursor % pool.length;
    rig.userData.casingCursor = idx + 1;
    const casing = pool[idx];
    const ud = casing.userData;

    // Port position in rig local space
    rig.weaponPivot.updateMatrixWorld(true);
    const portLocalInRig = rig.ejectionPort.position.clone();
    portLocalInRig.applyEuler(rig.weaponPivot.rotation);
    portLocalInRig.add(rig.recoilPivot.position);

    const clockHours = shortStroke ? 5.0 : (cyc?.ejectionClock ?? CYCLE.clock_at_ref ?? 3.5);
    const theta = (clockHours / 12.0) * Math.PI * 2.0;
    // In native GLB space (+Z muzzle, -X shooter right): 12:00 = +Z, 3:00 = -X
    const THREE = rig.userData.THREE || DEFAULT_THREE;
    const launchSpeed = shortStroke
      ? 0.95
      : clamp(2.65 * ((cyc?.launchVelocityMps ?? refCyc.v0) / Math.max(0.1, refCyc.v0)), 1.3, 4.8);
    const dirNative = new THREE.Vector3(
      -Math.sin(theta) * launchSpeed,
      shortStroke ? 0.55 : (1.15 + 0.22 * launchSpeed),
      Math.cos(theta) * launchSpeed
    );
    dirNative.applyEuler(rig.weaponPivot.rotation);

    casing.position.copy(portLocalInRig);
    casing.rotation.set(Math.random() * 0.5, rig.weaponPivot.rotation.y, Math.random() * 0.5);
    casing.visible = true;
    ud.active = true;
    ud.age = 0;
    ud.maxAge = 0.95;
    ud.vel.copy(dirNative);
    ud.spin.set(
      (shortStroke ? 6 : 22) + Math.random() * 8,
      (shortStroke ? -5 : -17) - Math.random() * 6,
      (shortStroke ? 8 : 28) + Math.random() * 10
    );
  }

  _ensureAutoStepLoop(rig);
}

export const SpeedTacPbrRifle = {
  loadKit,
  loadV4HardwareGlbs,
  createFirstPersonRig,
  applyBuildToRig,
  syncV4HardwareOnRifle,
  triggerShotImpulse,
};

if (typeof window !== 'undefined') {
  window.SpeedTacPbrRifle = SpeedTacPbrRifle;
}

export default SpeedTacPbrRifle;
