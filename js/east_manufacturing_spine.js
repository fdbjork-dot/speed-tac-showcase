// Speed-Tac Clean-Sheet Precision Hall — East Manufacturing Spine (X = +7.5m, Z = -10.5m .. +10.5m)
// 21m Linear Magnetic Pallet Transfer Bed + Cells E1-E4 using real cloned CAD BCG sub-assemblies:
//   E1 (Z = +7.8m): 5-Axis CNC Dual-Relief Milling Center (tilting A/B trunnion, 4-flute TiAlN end-mill, 3D curled swarf, sparks)
//   E2 (Z = +2.6m): 6-Axis Robotic BCG & FCG Pin Insertion Cell (22.5 deg Cam Pin, axial Firing Pin, transverse Cotter Pin, FCG pins)
//   E3 (Z = -2.6m): 6-Axis Robotic Gas-Key Staking & Galvo Fiber-Laser Engraving Cell (BCG + 5.56mm cartridge)
//   E4 (Z = -7.8m): Automated Laser Metrology CMM (sweeping cyan/emerald laser plane, digital caliper, +/-0.0005" readout) + 4-Lane Proof Bank

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

const SPINE_X = 7.5;
const CELL_ZS = { e1: 7.8, e2: 2.6, e3: -2.6, e4: -7.8 };
const BED_Z_MIN = -10.5;
const BED_Z_MAX = 10.5;

const CAD_PART_NAMES = [
  'SM_M4_Bolt_Carrier',
  'SM_M4_Bolt_Carrier_Key',
  'SM_M4_Bolt_Carrier_Retaining_Pin',
  'SM_M4_Firing_Pin',
  'SM_M4_BoltCarrier_Bolt_001',
  'SM_M4_BoltCarrier_Bolt_002',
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

function createReadoutTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = (sweepNorm, activeText = 'DUAL-RELIEF PROFILE | CMM VERIFIED | PASS') => {
    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, 768, 256);

    ctx.strokeStyle = '#18d4b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 752, 240);

    // Header bar
    ctx.fillStyle = '#0d1a26';
    ctx.fillRect(14, 14, 740, 44);
    ctx.fillStyle = '#38d6f5';
    ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPEED-TAC CMM PROFILOMETER · U.S. PAT. 11,204,208 B1', 26, 36);

    // Main tolerance readout
    ctx.fillStyle = '#22e58b';
    ctx.font = '800 30px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(activeText, 26, 102);

    // Pocket profile graph
    ctx.strokeStyle = '#1e3244';
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 134, 716, 92);

    // Twin relief pocket trace
    ctx.strokeStyle = '#38d6f5';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let px = 0; px <= 696; px += 4) {
      const u = px / 696;
      const inPocketA = u > 0.22 && u < 0.44;
      const inPocketB = u > 0.56 && u < 0.78;
      const dip = (inPocketA || inPocketB) ? 44 : 0;
      const micro = Math.sin(u * 90) * 1.4;
      const gx = 36 + px;
      const gy = 158 + dip + micro;
      if (px === 0) ctx.moveTo(gx, gy);
      else ctx.lineTo(gx, gy);
    }
    ctx.stroke();

    // Live scan head cursor
    const scanX = 36 + Math.max(0, Math.min(1, sweepNorm)) * 696;
    ctx.strokeStyle = '#22e58b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(scanX, 138);
    ctx.lineTo(scanX, 222);
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`SCAN PROGRESS: ${Math.round(sweepNorm * 100)}%`, 38, 212);
    ctx.fillStyle = '#f4c45a';
    ctx.fillText('LEFT & RIGHT RELIEF POCKETS VERIFIED', 330, 212);

    tex.needsUpdate = true;
  };

  draw(0.5);
  return { tex, draw };
}

function createEtchCartridgeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c89438';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#2a1604';
  ctx.font = '800 18px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPEED-TAC · 5.56 NATO', 128, 42);
  ctx.font = '700 14px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('62GR · LOT ST-208 · PAT 11,204,208', 128, 84);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class EastManufacturingSpine {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.mats = opts.mats || {};
    this.bcgCadTemplate = opts.bcgCadTemplate || null;

    this.group = new THREE.Group();
    this.group.name = 'EastManufacturingSpine';
    this.scene.add(this.group);

    this.cells = {
      e1: new THREE.Group(),
      e2: new THREE.Group(),
      e3: new THREE.Group(),
      e4: new THREE.Group(),
    };
    this.cells.e1.name = 'EastCell_E1_5AxisCNC';
    this.cells.e2.name = 'EastCell_E2_RoboticsBCG_FCG';
    this.cells.e3.name = 'EastCell_E3_StakingLaser';
    this.cells.e4.name = 'EastCell_E4_LaserCMM_ProofBank';

    this.pallets = [];
    this._swarfActive = true;
    this._laserSweepPos = 0.0;
    this._toleranceReadout = 'TWIN RELIEF PROFILE · VERIFIED';
    this._lastReadoutUpdate = -1;

    this._initMaterials();
    this._analyzeCadTemplate();
    this._buildTransferBed();
    this._buildCellE1();
    this._buildCellE2();
    this._buildCellE3();
    this._buildCellE4();
  }

  _initMaterials() {
    const M = this.mats;
    this.m = {
      obsidian: M.obsidian || new THREE.MeshStandardMaterial({ color: 0x202733, metalness: 0.54, roughness: 0.44 }),
      darkSteel: M.darkSteel || new THREE.MeshStandardMaterial({ color: 0x313b4a, metalness: 0.68, roughness: 0.36 }),
      titanium: M.titanium || new THREE.MeshStandardMaterial({ color: 0xa6b2bf, metalness: 0.80, roughness: 0.26 }),
      polishedSteel: M.polishedSteel || new THREE.MeshStandardMaterial({ color: 0xdce3eb, metalness: 0.84, roughness: 0.20 }),
      dlcSteel: M.dlcSteel || new THREE.MeshStandardMaterial({ color: 0x353e4b, metalness: 0.78, roughness: 0.28 }),
      goldTiN: M.goldTiN || new THREE.MeshStandardMaterial({
        color: 0xf4c45a, emissive: 0xb45309, emissiveIntensity: 0.34, metalness: 0.88, roughness: 0.18,
      }),
      amberLed: new THREE.MeshStandardMaterial({
        color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.8, roughness: 0.25, metalness: 0.2,
      }),
      cyanLaser: new THREE.MeshBasicMaterial({ color: 0x38d6f5 }),
      emeraldLaser: new THREE.MeshBasicMaterial({ color: 0x22e58b }),
      hydraulicRed: new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.55, roughness: 0.34 }),
      granite: new THREE.MeshStandardMaterial({ color: 0x262e3b, metalness: 0.24, roughness: 0.30 }),
      copper: new THREE.MeshStandardMaterial({ color: 0xc66b38, metalness: 0.92, roughness: 0.22 }),
      smokedGlass: new THREE.MeshPhysicalMaterial({
        color: 0x0f172a, roughness: 0.08, metalness: 0.05, envMapIntensity: 0.45, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide,
      }),
      studioLed: new THREE.MeshBasicMaterial({ color: 0x9aa8ba }),
      laserFan: new THREE.MeshBasicMaterial({
        color: 0x22e58b, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }),
      galvoBeam: new THREE.MeshBasicMaterial({
        color: 0xf59e0b, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    };
  }

  _analyzeCadTemplate() {
    this._cadStats = null;
    if (!this.bcgCadTemplate) return;
    this.bcgCadTemplate.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.bcgCadTemplate);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    // Compute center relative to bcgCadTemplate's parent (if detached, world == local)
    const center = box.getCenter(new THREE.Vector3());
    if (this.bcgCadTemplate.parent) {
      this.bcgCadTemplate.parent.worldToLocal(center);
    }
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    this._cadStats = { size, center, maxDim };
  }

  _cloneCadBcg(targetLen = 0.62, { inverted = false, variant = 'speedtac' } = {}) {
    const outer = new THREE.Group();
    outer.name = 'ClonedCAD_BCG';
    const parts = {};

    if (this.bcgCadTemplate && this._cadStats) {
      const { size, center, maxDim } = this._cadStats;
      const inner = new THREE.Group();
      const shiftGrp = new THREE.Group();
      const clonedRoot = this.bcgCadTemplate.clone(true);

      // Determine longest axis so carrier aligns cleanly along local Z
      const scale = targetLen / maxDim;
      clonedRoot.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const nm = obj.name || '';
        const baseMat = nm.includes('Bolt_Cam_Pin') || nm.includes('Retaining_Pin')
          ? this.m.goldTiN
          : nm.includes('BoltCarrier_Bolt') || nm.includes('Extractor_Pin') || nm.includes('Ejector_Spring_Pin')
            ? this.m.darkSteel
            : nm.includes('Bolt_Carrier') && variant === 'speedtac'
              ? this.m.polishedSteel
              : this.m.titanium;
        obj.material = baseMat;

        for (const key of CAD_PART_NAMES) {
          if (nm === key) {
            parts[key] = obj;
          }
        }
      });

      shiftGrp.add(clonedRoot);
      shiftGrp.position.set(-center.x, -center.y, -center.z);
      inner.add(shiftGrp);
      inner.scale.setScalar(scale);

      // If longest axis happened to be X rather than Z, orient along Z
      if (size.x > size.z * 1.3 && size.x >= size.y) {
        inner.rotation.y = Math.PI * 0.5;
      } else if (size.y > size.z * 1.3 && size.y >= size.x) {
        inner.rotation.x = Math.PI * 0.5;
      }
      if (inverted) {
        inner.rotation.z = Math.PI;
      }
      outer.add(inner);
      outer.userData.parts = parts;
      outer.userData.inner = inner;
      outer.userData.scale = scale;
      return outer;
    }

    // Crisp beveled multi-part fallback only when bcgCadTemplate is null (isolated unit tests)
    const shape = new THREE.Shape();
    const r = 0.044;
    shape.absarc(0, 0, r, -Math.PI * 0.35, Math.PI * 1.35, false);
    shape.lineTo(-0.036, -0.052);
    shape.lineTo(-0.018, -0.052);
    shape.lineTo(-0.018, -0.038);
    shape.lineTo(0.018, -0.038);
    shape.lineTo(0.018, -0.052);
    shape.lineTo(0.036, -0.052);
    shape.closePath();

    const carrierGeo = new THREE.ExtrudeGeometry(shape, {
      depth: targetLen * 0.82,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    carrierGeo.translate(0, 0, -targetLen * 0.41);
    const carrier = new THREE.Mesh(carrierGeo, this.m.polishedSteel);
    carrier.name = 'SM_M4_Bolt_Carrier';
    parts.SM_M4_Bolt_Carrier = carrier;

    const key = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, targetLen * 0.28, 12), this.m.titanium);
    key.rotation.x = Math.PI * 0.5;
    key.position.set(0, 0.052, targetLen * 0.08);
    key.name = 'SM_M4_Bolt_Carrier_Key';
    parts.SM_M4_Bolt_Carrier_Key = key;

    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, targetLen * 0.24, 14), this.m.titanium);
    bolt.rotation.x = Math.PI * 0.5;
    bolt.position.set(0, 0, targetLen * 0.44);
    bolt.name = 'SM_M4_Bolt';
    parts.SM_M4_Bolt = bolt;

    const camPin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.055, 10), this.m.goldTiN);
    camPin.position.set(0, 0.028, targetLen * 0.26);
    camPin.name = 'SM_M4_Bolt_Cam_Pin';
    parts.SM_M4_Bolt_Cam_Pin = camPin;

    const firingPin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, targetLen * 0.65, 10), this.m.titanium);
    firingPin.rotation.x = Math.PI * 0.5;
    firingPin.position.set(0, 0, -targetLen * 0.06);
    firingPin.name = 'SM_M4_Firing_Pin';
    parts.SM_M4_Firing_Pin = firingPin;

    const cotter = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.064, 8), this.m.goldTiN);
    cotter.rotation.z = Math.PI * 0.5;
    cotter.position.set(0, 0, -targetLen * 0.16);
    cotter.name = 'SM_M4_Bolt_Carrier_Retaining_Pin';
    parts.SM_M4_Bolt_Carrier_Retaining_Pin = cotter;

    const inner = new THREE.Group();
    inner.add(carrier, key, bolt, camPin, firingPin, cotter);
    if (inverted) inner.rotation.z = Math.PI;
    outer.add(inner);
    outer.userData.parts = parts;
    outer.userData.inner = inner;
    outer.userData.scale = 1.0;
    return outer;
  }

  _build6AxisRobot(baseX, baseY, baseZ, facingYaw = Math.PI * 0.5) {
    const root = new THREE.Group();
    root.position.set(baseX, baseY, baseZ);
    root.rotation.y = facingYaw;

    // Pedestal Base
    const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.18, 20), this.m.obsidian);
    baseFoot.position.y = 0.09;
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 24), this.m.goldTiN);
    baseRing.rotation.x = Math.PI * 0.5;
    baseRing.position.y = 0.18;
    root.add(baseFoot, baseRing);

    // Axis 1: Turret Yaw
    const axis1 = new THREE.Group();
    axis1.position.y = 0.18;
    const turretBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.22, 18), this.m.darkSteel);
    turretBody.position.y = 0.11;
    axis1.add(turretBody);
    for (const sx of [-0.11, 0.11]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.22), this.m.goldTiN);
      cheek.position.set(sx, 0.24, 0);
      axis1.add(cheek);
    }

    // Axis 2: Shoulder Boom Pitch
    const axis2 = new THREE.Group();
    axis2.position.set(0, 0.30, 0);
    const shoulderDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.28, 16), this.m.obsidian);
    shoulderDrum.rotation.z = Math.PI * 0.5;
    axis2.add(shoulderDrum);
    for (const sx of [-0.072, 0.072]) {
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 0.11), this.m.goldTiN);
      spar.position.set(sx, 0.31, 0);
      axis2.add(spar);
    }
    const hydroBal = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.42, 12), this.m.hydraulicRed);
    hydroBal.position.set(0, 0.25, -0.10);
    hydroBal.rotation.x = 0.16;
    axis2.add(hydroBal);

    // Axis 3: Forearm Pitch
    const axis3 = new THREE.Group();
    axis3.position.set(0, 0.62, 0);
    const elbowDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 16), this.m.obsidian);
    elbowDrum.rotation.z = Math.PI * 0.5;
    const forearmTube = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.11, 0.58), this.m.titanium);
    forearmTube.position.set(0, 0, 0.29);
    axis3.add(elbowDrum, forearmTube);

    // Axis 4: Forearm Roll
    const axis4 = new THREE.Group();
    axis4.position.set(0, 0, 0.58);
    const rollCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.14, 16), this.m.hydraulicRed);
    rollCollar.rotation.x = Math.PI * 0.5;
    axis4.add(rollCollar);

    // Axis 5: Wrist Pitch
    const axis5 = new THREE.Group();
    axis5.position.set(0, 0, 0.09);
    const wristBlock = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 0.11), this.m.darkSteel);
    axis5.add(wristBlock);

    // Axis 6: Tool Flange Roll + Parallel 2-Jaw Gripper holding real CAD BCG
    const axis6 = new THREE.Group();
    axis6.position.set(0, 0, 0.08);
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), this.m.polishedSteel);
    flange.rotation.x = Math.PI * 0.5;
    const gripperBase = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.045, 0.055), this.m.obsidian);
    gripperBase.position.z = 0.04;
    const jawL = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.11), this.m.goldTiN);
    jawL.position.set(-0.042, 0, 0.105);
    const jawR = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.11), this.m.goldTiN);
    jawR.position.set(0.042, 0, 0.105);

    const carriedBcg = this._cloneCadBcg(0.36);
    carriedBcg.position.set(0, 0, 0.13);
    carriedBcg.rotation.y = Math.PI * 0.5;

    axis6.add(flange, gripperBase, jawL, jawR, carriedBcg);
    axis5.add(axis6);
    axis4.add(axis5);
    axis3.add(axis4);
    axis2.add(axis3);
    axis1.add(axis2);
    root.add(axis1);

    return { root, axis1, axis2, axis3, axis4, axis5, axis6, jawL, jawR };
  }

  _buildTransferBed() {
    const bedLen = BED_Z_MAX - BED_Z_MIN; // 21.0m
    const bedCenterZ = (BED_Z_MIN + BED_Z_MAX) * 0.5; // 0.0m

    const bedGrp = new THREE.Group();
    bedGrp.name = 'LinearMagneticTransferBed';

    // Main Obsidian Linear Transfer Plinth (X = 7.5, Z = -10.5 .. +10.5, strictly east of clear aisle)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.84, bedLen), this.m.obsidian);
    plinth.position.set(SPINE_X, 0.42, bedCenterZ);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    bedGrp.add(plinth);

    // Twin precision-ground titanium magnetic rails (upper forward track at Y=0.88, lower return at Y=0.38)
    for (const sx of [-0.30, 0.30]) {
      const upperRail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, bedLen), this.m.titanium);
      upperRail.position.set(SPINE_X + sx, 0.87, bedCenterZ);
      bedGrp.add(upperRail);

      const lowerRail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.035, bedLen - 0.6), this.m.darkSteel);
      lowerRail.position.set(SPINE_X + sx, 0.34, bedCenterZ);
      bedGrp.add(lowerRail);
    }

    // Center glowing linear-motor stator track strip
    const statorStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.015, bedLen - 0.2),
      new THREE.MeshStandardMaterial({ color: 0x0f2936, emissive: 0x0ea5e9, emissiveIntensity: 0.65, roughness: 0.3 })
    );
    statorStrip.position.set(SPINE_X, 0.85, bedCenterZ);
    bedGrp.add(statorStrip);

    // Instanced linear-motor magnetic stator coils (42 coils) & titanium rail anchor bolts (84 bolts)
    const coilCount = 42;
    const coilGeo = new THREE.BoxGeometry(0.38, 0.025, 0.18);
    const coilInst = new THREE.InstancedMesh(coilGeo, this.m.copper, coilCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < coilCount; i++) {
      const z = BED_Z_MIN + 0.35 + (i / (coilCount - 1)) * (bedLen - 0.7);
      dummy.position.set(SPINE_X, 0.855, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      coilInst.setMatrixAt(i, dummy.matrix);
    }
    coilInst.instanceMatrix.needsUpdate = true;
    bedGrp.add(coilInst);

    const boltCount = 84;
    const boltGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.025, 6);
    const boltInst = new THREE.InstancedMesh(boltGeo, this.m.polishedSteel, boltCount);
    let bIdx = 0;
    for (let i = 0; i < 42; i++) {
      const z = BED_Z_MIN + 0.35 + (i / 41) * (bedLen - 0.7);
      for (const sx of [-0.39, 0.39]) {
        dummy.position.set(SPINE_X + sx, 0.86, z);
        dummy.updateMatrix();
        boltInst.setMatrixAt(bIdx++, dummy.matrix);
      }
    }
    boltInst.instanceMatrix.needsUpdate = true;
    bedGrp.add(boltInst);

    // End transfer lift gates at Z = ±10.35m
    for (const sz of [BED_Z_MIN + 0.15, BED_Z_MAX - 0.15]) {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.98, 0.24), this.m.darkSteel);
      gate.position.set(SPINE_X, 0.49, sz);
      bedGrp.add(gate);
    }

    // 6 Indexing Magnetic Pallets carrying cloned real CAD BCG assemblies
    const palletCount = 6;
    for (let pi = 0; pi < palletCount; pi++) {
      const pal = new THREE.Group();
      pal.name = `MagneticPallet_${pi}`;

      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.76), this.m.darkSteel);
      plate.castShadow = true;
      const chamferTrim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.016, 0.78), this.m.goldTiN);
      chamferTrim.position.y = -0.018;

      // Twin magnetic V-block nests
      for (const vz of [-0.22, 0.22]) {
        const vBlock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.06), this.m.titanium);
        vBlock.position.set(0, 0.055, vz);
        pal.add(vBlock);
      }
      const ledDot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.12), this.m.cyanLaser);
      ledDot.position.set(-0.27, 0.01, 0);

      const cadBcg = this._cloneCadBcg(0.58);
      cadBcg.position.set(0, 0.115, 0);

      pal.add(plate, chamferTrim, ledDot, cadBcg);
      pal.position.set(SPINE_X, 0.915, 0);
      bedGrp.add(pal);
      this.pallets.push({ group: pal, phase: pi / palletCount, ledDot });
    }

    this.group.add(bedGrp);
  }

  _buildCellOverheadCanopy(cellGroup, lightHex = 0xfff0d8) {
    // Dedicated internal studio work-light so East Spine never goes dark
    const pt = new THREE.PointLight(lightHex, 2.75, 9.5, 1.35);
    pt.position.set(-0.10, 2.48, 0.0);
    cellGroup.add(pt);

    const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 1.85), this.m.obsidian);
    canopyFrame.position.set(0.35, 2.74, 0);
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 1.55), this.m.studioLed);
    ledBar.position.set(0.20, 2.69, 0);
    cellGroup.add(canopyFrame, ledBar);

    // Rear industrial automation gantry backplane (dark anodized crossbars + crisp titanium T-slot contrast ribs)
    for (const sz of [-1.06, 1.06]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.84, 0.11), this.m.obsidian);
      post.position.set(1.06, 1.82, sz);
      cellGroup.add(post);
    }
    for (const ry of [1.14, 1.48, 1.82, 2.18, 2.52]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 2.24), this.m.obsidian);
      rail.position.set(1.09, ry, 0);
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.014, 2.20), this.m.titanium);
      pin.position.set(1.085, ry, 0);
      cellGroup.add(rail, pin);
    }
    for (const cz of [-0.82, -0.42, 0.0, 0.42, 0.82]) {
      const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.72, 10), this.m.darkSteel);
      riser.position.set(1.02, 1.80, cz);
      cellGroup.add(riser);
    }
    const accentTrim = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.028, 2.08), this.m.goldTiN);
    accentTrim.position.set(1.05, 2.00, 0);
    cellGroup.add(accentTrim);
  }

  _buildCellE1() {
    // Cell E1 (X = +7.5m, Z = +7.8m): 5-Axis CNC Dual-Relief Milling Center
    const c = this.cells.e1;
    c.position.set(SPINE_X, 0, CELL_ZS.e1);
    this._buildCellOverheadCanopy(c, 0xfff2dc);

    // Rear & side structural housing (open West viewing face so Preset 5 sees inside!)
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.65, 2.35), this.m.obsidian);
    rearWall.position.set(1.22, 1.325, 0);
    rearWall.castShadow = true;
    const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.18, 2.35), this.m.darkSteel);
    baseDeck.position.set(0.45, 0.92, 0);
    // Recessed rear side pilasters (X_world = +8.25..+8.80) leave entire West -X/-Z/+Z apron open for oblique aisle views
    for (const sz of [-1.10, 1.10]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.54, 2.65, 0.14), this.m.darkSteel);
      col.position.set(1.02, 1.325, sz);
      col.castShadow = true;
      c.add(col);
      // Slim forward titanium corner post (6x6cm) clear of central trunnion sightline
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.65, 0.06), this.m.darkSteel);
      post.position.set(-0.38, 1.74, sz);
      c.add(post);
    }
    c.add(rearWall, baseDeck);

    // Retracted split sliding smoked-glass safety doors on outer flanks (z = ±0.88), leaving 1.32m clear central aperture
    for (const sz of [-0.88, 0.88]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.025, 1.35, 0.44), this.m.smokedGlass);
      wing.position.set(-0.44, 1.72, sz);
      wing.renderOrder = 4;
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.36, 0.03), this.m.titanium);
      mullion.position.set(-0.44, 1.72, sz - Math.sign(sz) * 0.22);
      c.add(wing, mullion);
    }
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 2.35), this.m.darkSteel);
    headerBar.position.set(-0.36, 2.54, 0);
    const statusStrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 1.85), this.m.amberLed);
    statusStrip.position.set(-0.46, 2.48, 0);
    c.add(headerBar, statusStrip);

    // Interior brushed titanium T-slot backwall ribs + 12-pocket ATC tool carousel + CNC status panel
    for (const tz of [-0.72, -0.36, 0.0, 0.36, 0.72]) {
      const vRib = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.58, 0.05), this.m.titanium);
      vRib.position.set(1.06, 1.72, tz);
      c.add(vRib);
    }
    const atcPivot = new THREE.Group();
    atcPivot.name = 'E1_ATC_CarouselPivot';
    atcPivot.position.set(0.84, 1.78, 0.68);
    c.add(atcPivot);
    this._e1AtcPivot = atcPivot;

    const procAtc = new THREE.Group();
    const atcDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 24), this.m.obsidian);
    atcDisc.rotation.z = Math.PI * 0.5;
    procAtc.add(atcDisc);
    for (let ti = 0; ti < 10; ti++) {
      const ang = (ti / 10) * Math.PI * 2;
      const toolBit = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.010, 0.14, 10), this.m.goldTiN);
      toolBit.rotation.z = Math.PI * 0.5;
      toolBit.position.set(-0.08, Math.sin(ang) * 0.19, Math.cos(ang) * 0.19);
      procAtc.add(toolBit);
    }
    atcPivot.add(procAtc);

    new GLTFLoader().load(
      './assets/models/cnc_atc_and_follower_kit.glb?v=20261203d',
      (gltf) => {
        if (!gltf?.scene) return;
        const scAtc = new THREE.Group();
        const keep = [];
        gltf.scene.traverse((node) => {
          if (node.isMesh && node.name.includes('E1_ATC_')) {
            node.castShadow = true;
            node.receiveShadow = true;
            keep.push(node);
          }
        });
        if (keep.length > 0) {
          for (const m of keep) scAtc.add(m);
          procAtc.visible = false;
          atcPivot.add(scAtc);
        }
      },
      undefined,
      () => { /* keep procedural ATC fallback */ }
    );
    const cncCtrl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.48), this.m.darkSteel);
    cncCtrl.position.set(0.84, 1.76, -0.68);
    // Live 5-Axis CNC G-Code & Dual-Relief Pocket Telemetry Monitor
    const cncCanvas = document.createElement('canvas');
    cncCanvas.width = 512;
    cncCanvas.height = 320;
    const cncCtx = cncCanvas.getContext('2d');
    const cncTex = new THREE.CanvasTexture(cncCanvas);
    cncTex.colorSpace = THREE.SRGBColorSpace;
    const drawCncTelemetry = (tVal) => {
      cncCtx.fillStyle = '#070c14';
      cncCtx.fillRect(0, 0, 512, 320);
      cncCtx.strokeStyle = 'rgba(217, 164, 65, 0.55)';
      cncCtx.lineWidth = 3;
      cncCtx.strokeRect(8, 8, 496, 304);

      cncCtx.fillStyle = '#f4c45a';
      cncCtx.font = '800 17px ui-monospace, Menlo, monospace';
      cncCtx.fillText('CELL E1 · 5-AXIS CNC MILL', 22, 36);
      cncCtx.fillStyle = '#4ade80';
      cncCtx.font = '700 14px ui-monospace, Menlo, monospace';
      cncCtx.fillText('● ACTIVE  12,400 RPM', 306, 36);

      cncCtx.fillStyle = 'rgba(56, 214, 245, 0.14)';
      cncCtx.fillRect(20, 50, 472, 2);

      const xPos = (Math.sin(tVal * 3.1) * 0.142).toFixed(4);
      const yPos = (Math.cos(tVal * 2.2) * 0.485).toFixed(4);
      const zDepth = (-0.104 + Math.sin(tVal * 2.6) * 0.0003).toFixed(4);
      cncCtx.fillStyle = '#94a3b8';
      cncCtx.font = '700 15px ui-monospace, Menlo, monospace';
      cncCtx.fillText(`X: ${xPos} in`, 24, 80);
      cncCtx.fillText(`Y: ${yPos} in`, 186, 80);
      cncCtx.fillStyle = '#38d6f5';
      cncCtx.fillText(`Z: ${zDepth} in`, 348, 80);

      // Dual-Relief Pocket Twin Cross-Section Profile Plot
      cncCtx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      cncCtx.fillRect(22, 98, 468, 108);
      cncCtx.strokeStyle = 'rgba(56, 214, 245, 0.35)';
      cncCtx.lineWidth = 1.5;
      cncCtx.strokeRect(22, 98, 468, 108);

      cncCtx.strokeStyle = '#f4c45a';
      cncCtx.lineWidth = 3;
      cncCtx.beginPath();
      cncCtx.moveTo(46, 128);
      cncCtx.lineTo(92, 128);
      cncCtx.quadraticCurveTo(156, 192, 220, 128); // Pocket A
      cncCtx.lineTo(292, 128); // Preserved Center Spine
      cncCtx.quadraticCurveTo(356, 192, 420, 128); // Pocket B
      cncCtx.lineTo(466, 128);
      cncCtx.stroke();

      cncCtx.fillStyle = '#cbd5e1';
      cncCtx.font = '700 12px ui-monospace, Menlo, monospace';
      cncCtx.fillText('POCKET A (-0.104")', 95, 196);
      cncCtx.fillText('CENTER SPINE', 214, 118);
      cncCtx.fillText('POCKET B (-0.104")', 300, 196);

      // Scrolling G-Code footer
      const gLines = [
        'N104 G01 Z-0.1040 F24.0 (BALL-NOSE RELIEF A)',
        'N108 G02 X+0.1480 Y+0.5200 R0.0625',
        'N112 G01 Z-0.1040 F24.0 (BALL-NOSE RELIEF B)',
        'N116 M08 COOLANT / SWARF PURGE OK',
      ];
      const activeLine = Math.floor(tVal * 1.4) % gLines.length;
      for (let gi = 0; gi < 3; gi++) {
        const lineStr = gLines[(activeLine + gi) % gLines.length];
        cncCtx.fillStyle = gi === 0 ? '#4ade80' : '#64748b';
        cncCtx.font = '600 13px ui-monospace, Menlo, monospace';
        cncCtx.fillText(lineStr, 24, 234 + gi * 22);
      }
      cncCtx.fillStyle = '#f4c45a';
      cncCtx.font = '700 12px ui-monospace, Menlo, monospace';
      cncCtx.fillText('U.S. PAT. 11,204,208 B1 · TOL ±0.0005" PASS', 24, 300);
      cncTex.needsUpdate = true;
    };
    drawCncTelemetry(0);
    const cncScreenMat = new THREE.MeshStandardMaterial({
      map: cncTex,
      emissiveMap: cncTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.92,
      roughness: 0.25,
      metalness: 0.1,
    });
    const cncLed = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), cncScreenMat);
    cncLed.rotation.y = -Math.PI * 0.5;
    cncLed.position.set(0.796, 1.76, -0.68);
    this._e1DrawMonitor = drawCncTelemetry;
    this._e1LastMonitorT = -1;
    c.add(cncCtrl, cncLed);

    // Tilting A/B-Axis CNC Trunnion Cradle
    const trunnionYoke = new THREE.Group();
    trunnionYoke.position.set(0.32, 1.24, 0);
    for (const sz of [-0.54, 0.54]) {
      const stanchion = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.12), this.m.darkSteel);
      stanchion.position.set(0, -0.06, sz);
      trunnionYoke.add(stanchion);
    }

    const aAxisPivot = new THREE.Group();
    aAxisPivot.name = 'E1_AAxisTrunnion';
    const cradleBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.96), this.m.titanium);
    cradleBar.position.y = -0.08;
    aAxisPivot.add(cradleBar);

    const bAxisRotary = new THREE.Group();
    bAxisRotary.name = 'E1_BAxisRotary';
    const rotaryPlatter = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.06, 24), this.m.darkSteel);
    rotaryPlatter.position.y = -0.02;
    const fixtureJaws = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.48), this.m.obsidian);
    fixtureJaws.position.y = 0.04;

    // Clamped real CAD BCG inverted so underside rails face UP for upright 5-axis milling!
    const clampedBcg = this._cloneCadBcg(0.66, { inverted: true, variant: 'speedtac' });
    clampedBcg.position.set(0, 0.13, 0);

    // Twin -0.100" relief pocket highlight bands on upturned rails
    const pocketL = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.18), this.m.goldTiN);
    pocketL.position.set(-0.042, 0.185, 0.04);
    const pocketR = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.18), this.m.goldTiN);
    pocketR.position.set(0.042, 0.185, 0.04);

    bAxisRotary.add(rotaryPlatter, fixtureJaws, clampedBcg, pocketL, pocketR);
    aAxisPivot.add(bAxisRotary);
    trunnionYoke.add(aAxisPivot);
    c.add(trunnionYoke);

    // Overhead 5-Axis Spindle Bridge & Spinning 4-Flute TiAlN Carbide End-Mill
    const gantryHead = new THREE.Group();
    gantryHead.position.set(0.32, 1.77, 0);
    const headHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.58, 20), this.m.darkSteel);
    headHousing.position.y = 0.32;
    const collet = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.052, 0.14, 16), this.m.obsidian);
    collet.position.y = -0.02;

    const endMill = new THREE.Group();
    endMill.position.y = -0.22;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 12), this.m.goldTiN);
    endMill.add(core);
    for (let fi = 0; fi < 4; fi++) {
      const pts = [];
      for (let s = 0; s <= 12; s++) {
        const u = s / 12;
        const ang = fi * Math.PI * 0.5 + u * Math.PI * 1.4;
        pts.push(new THREE.Vector3(Math.cos(ang) * 0.024, -0.12 + u * 0.24, Math.sin(ang) * 0.024));
      }
      const flute = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.007, 5, false),
        this.m.goldTiN
      );
      endMill.add(flute);
    }
    gantryHead.add(headHousing, collet, endMill);
    c.add(gantryHead);

    // Instanced Curled 3D Metallic Swarf Chips (72 chips)
    const swarfCount = 72;
    const swarfCurvePts = [];
    for (let s = 0; s <= 10; s++) {
      const u = s / 10;
      const a = u * Math.PI * 2.2;
      swarfCurvePts.push(new THREE.Vector3(Math.cos(a) * 0.014, u * 0.028, Math.sin(a) * 0.014));
    }
    const swarfGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(swarfCurvePts), 10, 0.0045, 5, false);
    const swarfInst = new THREE.InstancedMesh(swarfGeo, this.m.polishedSteel, swarfCount);
    const swarfSeeds = [];
    for (let i = 0; i < swarfCount; i++) {
      const ang = i * 2.39996;
      swarfSeeds.push({
        vx: Math.cos(ang) * (0.28 + (i % 5) * 0.09),
        vy: 0.42 + (i % 4) * 0.14,
        vz: Math.sin(ang) * (0.28 + (i % 6) * 0.08),
        rx: (i % 7) * 0.9,
        ry: (i % 5) * 1.1,
        phase: i / swarfCount,
      });
    }
    c.add(swarfInst);

    // Additive CNC Cutting Sparks (64 sparks)
    const spkCount = 64;
    const spkPos = new Float32Array(spkCount * 3);
    const spkSeeds = [];
    for (let i = 0; i < spkCount; i++) {
      const ang = i * 2.39996 + 0.4;
      spkSeeds.push({
        vx: Math.cos(ang) * (0.55 + (i % 5) * 0.22),
        vy: 0.25 + (i % 4) * 0.24,
        vz: Math.sin(ang) * (0.55 + (i % 3) * 0.24),
        phase: i / spkCount,
      });
    }
    const spkGeo = new THREE.BufferGeometry();
    spkGeo.setAttribute('position', new THREE.BufferAttribute(spkPos, 3));
    const spkPoints = new THREE.Points(
      spkGeo,
      new THREE.PointsMaterial({
        color: 0xffc642,
        size: 0.055,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    c.add(spkPoints);

    this._e1 = { aAxisPivot, bAxisRotary, gantryHead, endMill, swarfInst, swarfSeeds, spkPoints, spkSeeds, pocketL, pocketR };
    this.group.add(c);
  }

  _buildCellE2() {
    // Cell E2 (X = +7.5m, Z = +2.6m): 6-Axis Robotic BCG & FCG Pin Insertion Cell
    const c = this.cells.e2;
    c.position.set(SPINE_X, 0, CELL_ZS.e2);
    this._buildCellOverheadCanopy(c, 0xffeed8);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.90, 2.10), this.m.obsidian);
    bench.position.set(0.55, 0.45, 0);
    bench.castShadow = true;
    const platen = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.08, 1.85), this.m.darkSteel);
    platen.position.set(0.35, 0.94, 0);
    c.add(bench, platen);

    // Fixture 1 (Z = +0.25): Real Cloned CAD BCG with animated Cam Pin (22.5 deg twist), axial Firing Pin, transverse Cotter Pin
    const bcgStand = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.62), this.m.darkSteel);
    bcgStand.position.set(-0.08, 1.05, 0.28);
    c.add(bcgStand);

    const heroBcg = this._cloneCadBcg(0.68, { variant: 'speedtac' });
    heroBcg.position.set(-0.08, 1.24, 0.28);
    c.add(heroBcg);

    // Ensure cell c's world transform (7.5, 0, 2.6) is propagated BEFORE Box3.setFromObject
    c.updateMatrixWorld(true);
    const parts = heroBcg.userData.parts || {};
    const makeCenteredPivot = (obj) => {
      if (!obj) return null;
      obj.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(obj);
      if (box.isEmpty()) return null;
      const worldCenter = box.getCenter(new THREE.Vector3());
      const localCenter = heroBcg.worldToLocal(worldCenter.clone());
      const pivot = new THREE.Group();
      pivot.position.copy(localCenter);
      heroBcg.add(pivot);
      pivot.updateMatrixWorld(true);
      pivot.attach(obj);
      return {
        pivot,
        basePos: pivot.position.clone(),
        baseRot: pivot.rotation.clone(),
      };
    };
    const camPart = makeCenteredPivot(parts.SM_M4_Bolt_Cam_Pin);
    const firingPart = makeCenteredPivot(parts.SM_M4_Firing_Pin);
    const cotterPart = makeCenteredPivot(parts.SM_M4_Bolt_Carrier_Retaining_Pin);
    const boltPart = makeCenteredPivot(parts.SM_M4_Bolt);

    // Precision Overhead Pin-Insertion Gantry
    const pinGantry = new THREE.Group();
    pinGantry.position.set(-0.08, 1.72, 0.28);
    const gantryPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), this.m.obsidian);
    gantryPost.position.set(0.48, -0.35, 0);
    const gantryArm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.14), this.m.titanium);
    gantryArm.position.set(0.22, 0.08, 0);
    const pinDriver = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.015, 0.26, 12), this.m.goldTiN);
    pinDriver.position.set(0, -0.06, 0);
    pinGantry.add(gantryPost, gantryArm, pinDriver);
    c.add(pinGantry);

    // Fixture 2 (Z = -0.52): Cutaway Lower Receiver FCG Pocket + Animated Hammer/Trigger Pins
    const fcgBlock = new THREE.Group();
    fcgBlock.position.set(-0.08, 1.10, -0.52);
    const lowerWallL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.18, 0.42), this.m.darkSteel);
    lowerWallL.position.set(-0.08, 0, 0);
    const lowerWallR = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.18, 0.42), this.m.darkSteel);
    lowerWallR.position.set(0.08, 0, 0);
    const lowerFloor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.42), this.m.obsidian);
    lowerFloor.position.set(0, -0.08, 0);
    const hammerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 12), this.m.goldTiN);
    hammerPin.rotation.z = Math.PI * 0.5;
    hammerPin.position.set(0, 0.02, 0.09);
    const triggerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 12), this.m.goldTiN);
    triggerPin.rotation.z = Math.PI * 0.5;
    triggerPin.position.set(0, -0.03, -0.07);
    fcgBlock.add(lowerWallL, lowerWallR, lowerFloor, hammerPin, triggerPin);
    c.add(fcgBlock);

    // Hierarchical 6-Axis Industrial Robot Arm mounted on East side facing the fixture
    const robot = this._build6AxisRobot(0.88, 0.98, 0.52, -Math.PI * 0.55);
    c.add(robot.root);

    this._e2 = { heroBcg, camPart, firingPart, cotterPart, boltPart, pinDriver, hammerPin, triggerPin, robot };
    this.group.add(c);
  }

  _buildCellE3() {
    // Cell E3 (X = +7.5m, Z = -2.6m): 6-Axis Robotic Gas-Key Staking & Galvo Fiber-Laser Cell
    const c = this.cells.e3;
    c.position.set(SPINE_X, 0, CELL_ZS.e3);
    this._buildCellOverheadCanopy(c, 0xfff0d6);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.90, 2.15), this.m.obsidian);
    bench.position.set(0.55, 0.45, 0);
    bench.castShadow = true;
    const platen = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 1.90), this.m.darkSteel);
    platen.position.set(0.35, 0.94, 0);
    c.add(bench, platen);

    // Sub-Station A (Z = +0.34): Dual-Opposed Hydraulic Gas-Key Staking Press + real CAD BCG
    const stakeGroup = new THREE.Group();
    stakeGroup.position.set(-0.08, 1.18, 0.34);
    const stakeYoke = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.32), this.m.obsidian);
    stakeYoke.position.set(0, -0.14, 0);
    const stakeBcg = this._cloneCadBcg(0.64, { variant: 'speedtac' });
    stakeBcg.position.set(0, 0.02, 0);

    const makeRam = (sign) => {
      const ram = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 14), this.m.hydraulicRed);
      body.rotation.z = sign * Math.PI * 0.5;
      body.position.x = sign * 0.14;
      const die = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 8), this.m.goldTiN);
      die.rotation.z = sign * Math.PI * 0.5;
      die.position.x = -sign * 0.03;
      ram.add(body, die);
      ram.position.set(sign * 0.22, 0.11, 0.04);
      return ram;
    };
    const ramL = makeRam(-1);
    const ramR = makeRam(1);
    stakeGroup.add(stakeYoke, stakeBcg, ramL, ramR);
    c.add(stakeGroup);

    // Sub-Station B (Z = -0.52): Galvo Fiber-Laser Engraving Station (CAD BCG + 5.56mm Cartridge)
    const laserGroup = new THREE.Group();
    laserGroup.position.set(-0.06, 1.02, -0.52);

    const laserBed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.68), this.m.darkSteel);
    const laserBcg = this._cloneCadBcg(0.54, { variant: 'speedtac' });
    laserBcg.position.set(-0.06, 0.13, 0.0);

    // Clamped 5.56mm cartridge specimen for bullet/brass laser etching
    const roundGrp = new THREE.Group();
    roundGrp.position.set(0.16, 0.12, 0.0);
    const etchTex = createEtchCartridgeTexture();
    const caseMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.032, 0.26, 18),
      new THREE.MeshStandardMaterial({ map: etchTex, metalness: 0.88, roughness: 0.24 })
    );
    caseMesh.rotation.x = Math.PI * 0.5;
    const bulletMesh = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.11, 18), this.m.copper);
    bulletMesh.rotation.x = Math.PI * 0.5;
    bulletMesh.position.z = 0.18;
    roundGrp.add(caseMesh, bulletMesh);

    // Overhead Galvo Scan Head + Pulsed Laser Beam
    const galvoArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.14), this.m.obsidian);
    galvoArm.position.set(0.32, 0.36, 0);
    const galvoHead = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.24), this.m.darkSteel);
    galvoHead.position.set(0.08, 0.68, 0);
    const fThetaLens = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 18), this.m.goldTiN);
    fThetaLens.position.set(0.04, 0.59, 0);

    const laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.016, 0.48, 8), this.m.galvoBeam);
    laserBeam.position.set(0.04, 0.35, 0);
    const plasmaSpot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), this.m.amberLed);
    plasmaSpot.position.set(0.04, 0.14, 0);

    laserGroup.add(laserBed, laserBcg, roundGrp, galvoArm, galvoHead, fThetaLens, laserBeam, plasmaSpot);
    c.add(laserGroup);

    // Hierarchical 6-Axis Robot Arm
    const robot = this._build6AxisRobot(0.88, 0.98, -0.34, -Math.PI * 0.45);
    c.add(robot.root);

    this._e3 = { ramL, ramR, laserBeam, plasmaSpot, robot };
    this.group.add(c);
  }

  _buildCellE4() {
    // Cell E4 (X = +7.5m, Z = -7.8m): Automated Laser Metrology CMM & 4-Lane Proof Bank
    const c = this.cells.e4;
    c.position.set(SPINE_X, 0, CELL_ZS.e4);
    this._buildCellOverheadCanopy(c, 0xe8f8ff);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.88, 2.25), this.m.obsidian);
    bench.position.set(0.55, 0.44, 0);
    bench.castShadow = true;
    c.add(bench);

    // Granite CMM Surface Plate (Z = +0.34)
    const granitePlate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 1.05), this.m.granite);
    granitePlate.position.set(0.18, 0.96, 0.34);
    c.add(granitePlate);

    // Inverted real CAD BCG under CMM laser scanner & digital Vernier caliper
    const cmmBcg = this._cloneCadBcg(0.66, { inverted: true, variant: 'speedtac' });
    cmmBcg.position.set(0.08, 1.14, 0.34);
    c.add(cmmBcg);

    // CMM Bridge & Sweeping Cyan/Emerald Structured-Light Laser Profilometer Plane
    const cmmScanRig = new THREE.Group();
    cmmScanRig.position.set(0.08, 1.04, 0.34);
    const bridgeL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.56, 0.075), this.m.titanium);
    bridgeL.position.set(-0.34, 0.28, 0);
    const bridgeR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.56, 0.075), this.m.titanium);
    bridgeR.position.set(0.34, 0.28, 0);
    const bridgeTop = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.065, 0.095), this.m.darkSteel);
    bridgeTop.position.set(0, 0.56, 0);

    // Sweeping optical laser line + translucent additive fan plane
    const laserFan = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.42), this.m.laserFan);
    laserFan.position.set(0, 0.31, 0);
    const laserLine = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.014), this.m.emeraldLaser);
    laserLine.position.set(0, 0.14, 0);

    // Digital Vernier Caliper Jaws
    const caliperBeam = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.032, 0.012), this.m.polishedSteel);
    caliperBeam.position.set(0.08, 0.24, 0.14);
    const fixedJaw = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.012), this.m.polishedSteel);
    fixedJaw.position.set(-0.14, 0.18, 0.14);
    const slideJaw = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.012), this.m.polishedSteel);
    slideJaw.position.set(0.04, 0.18, 0.14);

    cmmScanRig.add(bridgeL, bridgeR, bridgeTop, laserFan, laserLine, caliperBeam, fixedJaw, slideJaw);
    c.add(cmmScanRig);

    // Crisp Canvas-Textured Digital Tolerance Readout Monitor (upper frame above CMM scanner)
    const readout = createReadoutTexture();
    const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 1.28), this.m.obsidian);
    monitorFrame.position.set(0.72, 1.94, 0.24);
    monitorFrame.rotation.y = -0.16;
    const monitorScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.24, 0.40),
      new THREE.MeshBasicMaterial({ map: readout.tex })
    );
    monitorScreen.position.set(-0.035, 0, 0);
    monitorScreen.rotation.y = -Math.PI * 0.5;
    monitorFrame.add(monitorScreen);
    c.add(monitorFrame);

    // 4-Lane Pneumatic BCG Endurance Cycle-Proof Bank (Z = -0.58)
    const bankGrp = new THREE.Group();
    bankGrp.position.set(0.18, 0.94, -0.62);
    const manifold = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.88), this.m.darkSteel);
    manifold.position.set(0.24, 0.12, 0);
    bankGrp.add(manifold);

    const proofLanes = [];
    for (let li = 0; li < 4; li++) {
      const lx = -0.22 + li * 0.175;
      const railGuide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.72), this.m.obsidian);
      railGuide.position.set(lx, 0.24, -0.04);
      const pneuCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.28, 12), this.m.hydraulicRed);
      pneuCyl.rotation.x = Math.PI * 0.5;
      pneuCyl.position.set(lx, 0.30, -0.34);
      const proofBcg = this._cloneCadBcg(0.42, { variant: 'speedtac' });
      proofBcg.position.set(lx, 0.30, 0.04);
      bankGrp.add(railGuide, pneuCyl, proofBcg);
      proofLanes.push({ bcg: proofBcg, baseZ: 0.04, phase: li * 1.15 });
    }
    c.add(bankGrp);

    this._e4 = { cmmScanRig, slideJaw, readout, proofLanes };
    this.group.add(c);
  }

  update(dt, elapsed, showcaseTime = null) {
    const t = typeof showcaseTime === 'number' && Number.isFinite(showcaseTime) ? showcaseTime : elapsed;

    // 1. Update 6 Magnetic Pallets along 21m linear-motor loop (upper feed track -> lower return track)
    const bedSpan = BED_Z_MAX - BED_Z_MIN - 1.4; // 19.6m active stroke
    for (const p of this.pallets) {
      const u = ((t * 0.048 + p.phase) % 1.0 + 1.0) % 1.0;
      if (u < 0.68) {
        // Active manufacturing flow from E1 (+9.8) to E4 (-9.8)
        const f = u / 0.68;
        // Subtle magnetic dwell near each cell center
        const dwell = f + 0.015 * Math.sin(f * Math.PI * 8);
        p.group.visible = true;
        p.group.position.set(SPINE_X, 0.915, (BED_Z_MAX - 0.7) - dwell * bedSpan);
        p.group.rotation.set(0, 0, 0);
      } else if (u < 0.72) {
        // Lowering elevator into enclosed subterranean return tunnel at Z_min
        const f = (u - 0.68) / 0.04;
        p.group.visible = f < 0.65;
        p.group.position.set(SPINE_X, 0.915 - f * 0.72, BED_Z_MIN + 0.7);
      } else if (u < 0.96) {
        // Enclosed subterranean return shuttle (hidden beneath cell plinths so it never pokes through E1 floor!)
        const f = (u - 0.72) / 0.24;
        p.group.visible = false;
        p.group.position.set(SPINE_X, 0.195, (BED_Z_MIN + 0.7) + f * bedSpan);
      } else {
        // Rising elevator at Z_max
        const f = (u - 0.96) / 0.04;
        p.group.visible = f > 0.35;
        p.group.position.set(SPINE_X, 0.195 + f * 0.72, BED_Z_MAX - 0.7);
      }
    }

    // 2. Cell E1: 5-Axis Tilting A/B Trunnion + Spinning End-Mill + 3D Curled Swarf + Sparks
    if (this._e1) {
      const { aAxisPivot, bAxisRotary, gantryHead, endMill, swarfInst, swarfSeeds, spkPoints, spkSeeds } = this._e1;
      aAxisPivot.rotation.x = Math.sin(t * 1.45) * 0.26;
      bAxisRotary.rotation.y = Math.cos(t * 0.95) * 0.38;
      gantryHead.position.x = 0.32 + Math.sin(t * 3.1) * 0.048;
      gantryHead.position.y = 1.775 + Math.sin(t * 2.6) * 0.012;
      gantryHead.position.z = Math.cos(t * 2.2) * 0.095;
      endMill.rotation.y = t * 28.0;
      if (this._e1AtcPivot) {
        this._e1AtcPivot.rotation.x = Math.floor(t * 0.35) * (Math.PI / 6) + Math.min(1, ((t * 0.35) % 1) * 4) * (Math.PI / 6);
      }
      if (this._e1DrawMonitor && Math.abs(t - this._e1LastMonitorT) > 0.125) {
        this._e1LastMonitorT = t;
        this._e1DrawMonitor(t);
      }

      const dummy = new THREE.Object3D();
      const emitX = gantryHead.position.x;
      const emitY = gantryHead.position.y - 0.35;
      const emitZ = gantryHead.position.z;
      for (let i = 0; i < swarfSeeds.length; i++) {
        const s = swarfSeeds[i];
        const age = ((t * 1.35 + s.phase) % 1.0 + 1.0) % 1.0;
        dummy.position.set(
          emitX + s.vx * age,
          emitY + s.vy * age - 1.35 * age * age,
          emitZ + s.vz * age
        );
        dummy.rotation.set(s.rx + t * 9.0, s.ry + t * 6.5, age * 5.0);
        const sc = 0.85 + 0.35 * Math.sin(age * Math.PI);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        swarfInst.setMatrixAt(i, dummy.matrix);
      }
      swarfInst.instanceMatrix.needsUpdate = true;

      const spkAttr = spkPoints.geometry.attributes.position;
      for (let i = 0; i < spkSeeds.length; i++) {
        const s = spkSeeds[i];
        const age = ((t * 2.8 + s.phase) % 1.0 + 1.0) % 1.0;
        spkAttr.setXYZ(
          i,
          emitX + s.vx * age,
          emitY + s.vy * age - 1.6 * age * age,
          emitZ + s.vz * age
        );
      }
      spkAttr.needsUpdate = true;
      this._swarfActive = true;
    }

    // 3. Cell E2: 6-Axis Robot + Cam Pin (22.5 deg twist), Firing Pin & Cotter Pin + FCG Pin Insertion
    if (this._e2) {
      const { camPart, firingPart, cotterPart, boltPart, pinDriver, hammerPin, triggerPin, robot } = this._e2;
      const cyc = (t * 0.55) % 1.0;
      // Smooth insert/extract wave: 0..0.45 seated, 0.45..0.75 extracted, 0.75..1.0 inserting
      const ins = cyc < 0.45 ? 1.0 : cyc < 0.75 ? 1.0 - Math.sin(((cyc - 0.45) / 0.30) * Math.PI * 0.5) : Math.sin(((cyc - 0.75) / 0.25) * Math.PI * 0.5);

      if (camPart) {
        camPart.pivot.position.y = camPart.basePos.y + (1 - ins) * 0.085;
        camPart.pivot.rotation.y = camPart.baseRot.y + (1 - ins) * THREE.MathUtils.degToRad(22.5);
      }
      if (boltPart) {
        boltPart.pivot.rotation.z = boltPart.baseRot.z + (1 - ins) * THREE.MathUtils.degToRad(22.5);
      }
      if (firingPart) {
        firingPart.pivot.position.z = firingPart.basePos.z - (1 - ins) * 0.20;
      }
      if (cotterPart) {
        cotterPart.pivot.position.x = cotterPart.basePos.x + (1 - ins) * 0.14;
      }
      pinDriver.position.y = -0.06 - ins * 0.12;

      // Lower FCG Hammer & Trigger pins pressing laterally into cutaway bores
      hammerPin.position.x = (1 - ins) * 0.14;
      triggerPin.position.x = -(1 - ins) * 0.14;

      // 6-Axis Robot closed-form analytical IK targeting BCG Pin Fixture & FCG Lower Fixture
      const e2Target = new THREE.Vector3();
      if (cyc < 0.40) {
        e2Target.set(7.42, 1.38 - ins * 0.06, 2.88);
      } else if (cyc < 0.58) {
        const u = (cyc - 0.40) / 0.18;
        const s = u * u * (3 - 2 * u);
        e2Target.set(
          7.42,
          THREE.MathUtils.lerp(1.38, 1.24, s) + 0.20 * Math.sin(u * Math.PI),
          THREE.MathUtils.lerp(2.88, 2.08, s)
        );
      } else if (cyc < 0.82) {
        e2Target.set(7.42, 1.24 - (1 - ins) * 0.04, 2.08);
      } else {
        const u = (cyc - 0.82) / 0.18;
        const s = u * u * (3 - 2 * u);
        e2Target.set(
          7.42,
          THREE.MathUtils.lerp(1.24, 1.38, s) + 0.20 * Math.sin(u * Math.PI),
          THREE.MathUtils.lerp(2.08, 2.88, s)
        );
      }
      this._aimRobotAt(robot, -Math.PI * 0.55, new THREE.Vector3(8.38, 0.98, 3.12), e2Target, -0.08);
      if (robot.jawL && robot.jawR) {
        robot.jawL.position.x = -0.042 - (1 - ins) * 0.014;
        robot.jawR.position.x = 0.042 + (1 - ins) * 0.014;
      }
    }

    // 4. Cell E3: Dual-Opposed Hydraulic Gas-Key Staking + Galvo Fiber-Laser Pulse + 6-Axis Robot
    if (this._e3) {
      const { ramL, ramR, laserBeam, plasmaSpot, robot } = this._e3;
      const stakeWave = Math.pow(Math.max(0, Math.sin(t * 2.4)), 4);
      const gap = 0.24 - stakeWave * 0.12;
      ramL.position.x = -gap;
      ramR.position.x = gap;

      // Raster laser scanning across BCG flank & 5.56mm cartridge
      const rx = Math.sin(t * 14.0) * 0.12;
      const rz = Math.cos(t * 5.5) * 0.14;
      laserBeam.position.x = 0.04 + rx * 0.5;
      laserBeam.position.z = rz * 0.5;
      laserBeam.rotation.z = -rx * 0.45;
      laserBeam.rotation.x = rz * 0.45;
      const pulse = 0.65 + 0.35 * Math.sin(t * 28.0);
      laserBeam.scale.set(pulse, 1, pulse);
      plasmaSpot.position.set(0.04 + rx, 0.135, rz);
      plasmaSpot.scale.setScalar(0.75 + 0.55 * pulse);

      const e3Phase = ((t * 2.4 / (Math.PI * 2)) % 1.0 + 1.0) % 1.0;
      const e3Target = new THREE.Vector3();
      if (e3Phase < 0.45) {
        // Position under Galvo Fiber-Laser while hydraulic rams stake
        e3Target.set(7.44, 1.28, -3.12);
      } else if (e3Phase < 0.65) {
        const u = (e3Phase - 0.45) / 0.20;
        const s = u * u * (3 - 2 * u);
        e3Target.set(
          THREE.MathUtils.lerp(7.44, 7.42, s),
          THREE.MathUtils.lerp(1.28, 1.34, s) + 0.22 * Math.sin(u * Math.PI),
          THREE.MathUtils.lerp(-3.12, -2.26, s)
        );
      } else if (e3Phase < 0.80) {
        // Extract staked BCG from hydraulic press while rams are retracted
        e3Target.set(7.42, 1.34, -2.26);
      } else {
        const u = (e3Phase - 0.80) / 0.20;
        const s = u * u * (3 - 2 * u);
        e3Target.set(
          THREE.MathUtils.lerp(7.42, 7.44, s),
          THREE.MathUtils.lerp(1.34, 1.28, s) + 0.22 * Math.sin(u * Math.PI),
          THREE.MathUtils.lerp(-2.26, -3.12, s)
        );
      }
      this._aimRobotAt(robot, -Math.PI * 0.45, new THREE.Vector3(8.38, 0.98, -2.94), e3Target, -0.06);
    }

    // 5. Cell E4: Sweeping Laser CMM Metrology Plane + Digital Caliper + 4-Lane Proof Bank
    if (this._e4) {
      const { cmmScanRig, slideJaw, readout, proofLanes } = this._e4;
      const sweepNorm = 0.5 + 0.5 * Math.sin(t * 1.65);
      const zOff = (sweepNorm - 0.5) * 0.48;
      cmmScanRig.position.z = 0.34 + zOff;
      slideJaw.position.x = 0.01 + 0.045 * Math.sin(t * 2.2);
      this._laserSweepPos = Number(zOff.toFixed(4));

      // Throttle canvas texture redraw to ~20 Hz to preserve 60FPS headroom
      if (this._lastReadoutUpdate < 0 || Math.abs(t - this._lastReadoutUpdate) >= 0.05) {
        this._lastReadoutUpdate = t;
        readout.draw(sweepNorm, this._toleranceReadout);
      }

      for (const lane of proofLanes) {
        const stroke = 0.5 - 0.5 * Math.cos(t * 7.5 + lane.phase);
        lane.bcg.position.z = lane.baseZ - stroke * 0.16;
      }
    }
  }

  _aimRobotAt(robot, yaw0, baseWorld, targetWorld, toolPitch = 0.0) {
    const dx = targetWorld.x - baseWorld.x;
    const dz = targetWorld.z - baseWorld.z;
    const r = Math.max(0.25, Math.hypot(dx, dz));
    const h = targetWorld.y - (baseWorld.y + 0.48); // shoulder at baseY + 0.18 + 0.30
    const L2 = 0.62;
    const L3 = 0.85; // 0.58 forearm + 0.09 wrist + 0.08 flange + 0.10 gripper TCP
    const d = Math.min(L2 + L3 - 0.03, Math.max(Math.abs(L2 - L3) + 0.03, Math.hypot(r, h)));

    let q1 = Math.atan2(dx, dz) - yaw0;
    while (q1 > Math.PI) q1 -= Math.PI * 2;
    while (q1 < -Math.PI) q1 += Math.PI * 2;

    const phi = Math.atan2(r, h);
    const cosG = THREE.MathUtils.clamp((L2 * L2 + d * d - L3 * L3) / (2 * L2 * d), -1, 1);
    const cosD = THREE.MathUtils.clamp((L2 * L2 + L3 * L3 - d * d) / (2 * L2 * L3), -1, 1);
    const q2 = phi - Math.acos(cosG);
    const q3 = Math.PI * 0.5 - Math.acos(cosD);

    robot.axis1.rotation.y = q1;
    robot.axis2.rotation.x = q2;
    robot.axis3.rotation.x = q3;
    robot.axis4.rotation.z = 0;
    robot.axis5.rotation.x = -(q2 + q3) + toolPitch;
    robot.axis6.rotation.z = 0; // keep carried CAD BCG upright, never propeller-spinning
  }

  getTelemetry() {
    return {
      cellCount: 4,
      palletCount: this.pallets.length,
      swarfActive: Boolean(this._swarfActive),
      laserSweepPos: this._laserSweepPos,
      toleranceReadout: this._toleranceReadout,
    };
  }
}

export function buildEastManufacturingSpine(scene, matsOrOpts = {}, bcgCadTemplate = null) {
  const opts = matsOrOpts && ('mats' in matsOrOpts || 'bcgCadTemplate' in matsOrOpts)
    ? matsOrOpts
    : { mats: matsOrOpts || {}, bcgCadTemplate };
  return new EastManufacturingSpine(scene, opts);
}
