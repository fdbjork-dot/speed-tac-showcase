// =============================================================================
// SPEED-TAC V4 · BAY 02 PHYSICAL 5S ARMORY STATIONS & GIANT X-RAY VISE DIRECTOR
// =============================================================================
// 4 physical UFC 4-179-02 / 5S charcoal-and-gold foam stations inside Bay 02:
//   1. hardware_wall : Left Wall (+X) Hardware Shadow-Board (Barrels, BCGs,
//                      Triggers, Muzzle Devices, Buffers)
//   2. xray_vise     : Center Giant Superman X-Ray Vise (1-click Ghost Shell
//                      Receiver + Fire Straight Out the Open Blast Door)
//   3. optic_case    : Right (-X) Pelican Optic Foam Case (TA31 4x32 ACOG with
//                      red fiber-optic rib, M68 CCO, 1-6x24 LPVO, Iron Sights)
//   4. ready_bench   : Blast-Door Ready Bench (4 Mags + 55/62/77gr Ammo Cans +
//                      Shot-Group Corkboard right inside the blast door)
// Clicking any station smoothly glides the camera perpendicular to the tray.
// =============================================================================

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

const V4_GLB_BASE = './assets/models/v4_hardware/';

export const BAY02_STATIONS = {
  hardware_wall: {
    id: 'hardware_wall',
    label: 'Left Wall Hardware Shadow-Board',
    shortLabel: 'Hardware 5S Wall',
    subtitle: 'Barrels · Speed-Tac BCG · Triggers · Buffers',
    benchCategory: 'carrier',
    worldPos: new THREE.Vector3(6.4, 2.0, 6.2),
    camPos: new THREE.Vector3(2.45, 2.32, 6.2),
    lookAt: new THREE.Vector3(6.4, 2.02, 6.2),
    accentHex: 0xc89d4c,
  },
  xray_vise: {
    id: 'xray_vise',
    label: 'Giant Superman X-Ray Vise',
    shortLabel: 'X-Ray Proving Vise',
    subtitle: '1-Click Ghost Shell X-Ray & Fire Out Blast Door',
    benchCategory: 'carrier',
    worldPos: new THREE.Vector3(0.0, 2.35, 8.95),
    camPos: new THREE.Vector3(-14.45, 3.48, 9.05),
    lookAt: new THREE.Vector3(0.0, 2.22, 9.05),
    accentHex: 0xd4a857,
  },
  optic_case: {
    id: 'optic_case',
    label: 'Right Optic Foam Case',
    shortLabel: 'Optic 5S Case',
    subtitle: 'TA31 4x32 ACOG · M68 CCO · 1-6x24 LPVO · Irons',
    benchCategory: 'optic',
    worldPos: new THREE.Vector3(-8.8, 1.32, -2.6),
    camPos: new THREE.Vector3(-5.65, 2.26, -2.6),
    lookAt: new THREE.Vector3(-8.8, 1.32, -2.6),
    accentHex: 0xb8893e,
  },
  ready_bench: {
    id: 'ready_bench',
    label: 'Blast-Door Ready Bench',
    shortLabel: 'Mags & Ammo Bench',
    subtitle: '30-Rd Mags · 55/62/77gr Ammo Cans · Corkboard',
    benchCategory: 'magazine',
    worldPos: new THREE.Vector3(3.35, 1.26, 15.10),
    camPos: new THREE.Vector3(4.55, 1.88, 11.75),
    lookAt: new THREE.Vector3(2.95, 1.72, 15.10),
    accentHex: 0xc49748,
  },
};

export const BAY02_STATION_ORDER = ['hardware_wall', 'xray_vise', 'optic_case', 'ready_bench'];

export class ArmoryStations3D {
  constructor({ scene, world = null } = {}) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'Bay02_5S_ArmoryStations';

    this.stationMeshes = new Map(); // stationId -> Group
    this.pickables = []; // clickable meshes tagged with userData.stationId
    this.activeStationId = null;

    // Smooth camera-to-station inspection glide state
    this._glide = null;
    this._pulseElapsed = 0;
    this._highlightRings = new Map();
    this._acogFiberMat = null;
    this._acogGlbFiberMat = null;
    this._loadedGlbs = new Set();
    this._gltfLoader = new GLTFLoader();

    // Shared 5S charcoal & gold materials
    this._mats = {
      steelDark: new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.44, metalness: 0.72 }),
      foamCharcoal: new THREE.MeshStandardMaterial({ color: 0x14171f, roughness: 0.94, metalness: 0.04 }),
      foamGold: new THREE.MeshStandardMaterial({ color: 0xd4a12a, roughness: 0.65, metalness: 0.25 }),
      gunmetal: new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.36, metalness: 0.84 }),
      titanium: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.90 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xd8a632, roughness: 0.26, metalness: 0.88 }),
      odGreen: new THREE.MeshStandardMaterial({ color: 0x3b4a30, roughness: 0.56, metalness: 0.38 }),
      polymerTan: new THREE.MeshStandardMaterial({ color: 0x8a7554, roughness: 0.78, metalness: 0.08 }),
      pelicanShell: new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.68, metalness: 0.16 }),
      cork: new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.92, metalness: 0.02 }),
      acogFiberRed: new THREE.MeshStandardMaterial({
        color: 0xff2a1a,
        emissive: 0xff2410,
        emissiveIntensity: 1.9,
        roughness: 0.15,
        metalness: 0.05,
      }),
    };
    this._acogFiberMat = this._mats.acogFiberRed;

    this._buildHardwareWallStation();
    this._buildXRayViseStationBeacon();
    this._buildOpticFoamCaseStation();
    this._buildBlastDoorReadyBenchStation();
    this._mountStationPopover();
  }

  _makeHeaderPlacard(title, subtitle, accentCss = '#d4a857') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d');
    // Quiet-professional matte anodized dark-bronze shop plaque
    g.fillStyle = '#181512';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = accentCss;
    g.lineWidth = 3;
    g.strokeRect(8, 8, 496, 112);
    g.strokeStyle = 'rgba(212, 168, 87, 0.34)';
    g.lineWidth = 1.5;
    g.strokeRect(14, 14, 484, 100);
    g.fillStyle = '#e7dfd2';
    g.font = '800 25px ui-monospace, Menlo, monospace';
    g.textAlign = 'center';
    g.fillText(title, 256, 53);
    g.fillStyle = '#b6aca0';
    g.font = '600 17px ui-sans-serif, system-ui, sans-serif';
    g.fillText(subtitle, 256, 90);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plaqueGrp = new THREE.Group();
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 0.47, 0.024),
      new THREE.MeshStandardMaterial({ color: 0x262018, roughness: 0.55, metalness: 0.58 })
    );
    backing.position.z = -0.013;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.74, 0.43),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.55,
        metalness: 0.38,
        emissive: new THREE.Color(0x281e10),
        emissiveMap: tex,
        emissiveIntensity: 0.14,
        side: THREE.DoubleSide,
      })
    );
    plaqueGrp.add(backing, face);
    return plaqueGrp;
  }

  _tagPickable(obj, stationId) {
    obj.traverse((n) => {
      if (n.isMesh) {
        n.userData.stationId = stationId;
        this.pickables.push(n);
      }
    });
  }

  _loadStationGlb({ url, key, stationId, parent, fallbackObj, position, rotation, scale = 1.0, onLoaded = null }) {
    if (!this._gltfLoader || !parent) return;
    try {
      this._gltfLoader.load(
        url,
        (gltf) => {
          if (!gltf?.scene) return;
          const model = gltf.scene;
          model.name = `BlenderGLB_${key}`;
          model.position.set(position[0], position[1], position[2]);
          model.rotation.set(rotation[0], rotation[1], rotation[2]);
          model.scale.setScalar(scale);
          model.traverse((n) => {
            if (!n.isMesh) return;
            n.castShadow = true;
            n.receiveShadow = true;
          });
          if (fallbackObj) fallbackObj.visible = false;
          parent.add(model);
          this._tagPickable(model, stationId);
          this._loadedGlbs.add(key);
          if (typeof onLoaded === 'function') onLoaded(model);
        },
        undefined,
        () => {
          // Graceful fallback: keep procedural silhouette visible
        }
      );
    } catch {
      // Graceful fallback
    }
  }

  _makeFloorRing(radius, hex = 0xb8893e) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.028, radius, 48),
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.55,
        metalness: 0.58,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.012;
    return ring;
  }

  // Station 1: Left Wall (+X) 5S Hardware Shadow-Board
  _buildHardwareWallStation() {
    const def = BAY02_STATIONS.hardware_wall;
    const grp = new THREE.Group();
    grp.name = 'Station_HardwareWall_5S';
    grp.position.set(def.worldPos.x, 0, def.worldPos.z);
    grp.rotation.y = -Math.PI * 0.5; // Face center vise (-X)

    // Heavy steel shadow-board cabinet + charcoal/gold 5S foam backing
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.45, 0.24), this._mats.steelDark);
    cabinet.position.set(0, 1.85, -0.14);
    grp.add(cabinet);

    const foamGoldBack = new THREE.Mesh(new THREE.BoxGeometry(3.16, 2.08, 0.04), this._mats.foamGold);
    foamGoldBack.position.set(0, 1.82, -0.02);
    grp.add(foamGoldBack);

    const foamCharcoal = new THREE.Mesh(new THREE.BoxGeometry(3.08, 1.98, 0.05), this._mats.foamCharcoal);
    foamCharcoal.position.set(0, 1.82, 0.01);
    grp.add(foamCharcoal);

    // Mounted 5S Hardware Silhouettes: 2 Barrels, 2 BCGs (Speed-Tac & Flat), 3 Triggers, 2 Muzzle Devices, 3 Buffers
    const fallbackMuzzles = [];
    for (let i = 0; i < 2; i++) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.35, 14), this._mats.gunmetal);
      barrel.rotation.z = Math.PI * 0.5;
      barrel.position.set(-0.65, 2.42 - i * 0.24, 0.075);
      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.16, 12), i === 0 ? this._mats.titanium : this._mats.gunmetal);
      muzzle.rotation.z = Math.PI * 0.5;
      muzzle.position.set(0.08, 2.42 - i * 0.24, 0.075);
      fallbackMuzzles.push(muzzle);
      grp.add(barrel, muzzle);
    }

    // Upgrade muzzle slots with Blender 5.3 PBR GLBs (graceful procedural fallback if unavailable)
    this._loadStationGlb({
      url: `${V4_GLB_BASE}brake_3chamber.glb`,
      key: 'brake_3chamber',
      stationId: def.id,
      parent: grp,
      fallbackObj: fallbackMuzzles[0],
      position: [0.13, 2.42, 0.08],
      rotation: [0, Math.PI * 0.5, 0],
      scale: 3.2,
    });
    this._loadStationGlb({
      url: `${V4_GLB_BASE}suppressor_qd556.glb`,
      key: 'suppressor_qd556',
      stationId: def.id,
      parent: grp,
      fallbackObj: fallbackMuzzles[1],
      position: [0.24, 2.18, 0.095],
      rotation: [0, Math.PI * 0.5, 0],
      scale: 2.6,
    });

    // Dual BCG comparison tray (Gold-highlighted Speed-Tac Dual-Relief vs Standard Flat)
    const stBcg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.52, 16), this._mats.titanium);
    stBcg.rotation.z = Math.PI * 0.5;
    stBcg.position.set(0.86, 2.40, 0.08);
    const stGoldHalo = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.02), this._mats.foamGold);
    stGoldHalo.position.set(0.86, 2.40, 0.04);

    const flatBcg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.52, 16), this._mats.gunmetal);
    flatBcg.rotation.z = Math.PI * 0.5;
    flatBcg.position.set(0.86, 2.12, 0.08);
    grp.add(stBcg, stGoldHalo, flatBcg);

    // 3 Drop-in / Two-stage Triggers
    for (let t = 0; t < 3; t++) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), t === 2 ? this._mats.foamGold : this._mats.gunmetal);
      housing.position.set(-1.05 + t * 0.42, 1.48, 0.075);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.03), this._mats.titanium);
      shoe.position.set(-1.05 + t * 0.42, 1.35, 0.08);
      grp.add(housing, shoe);
    }

    // 4 Carbine / H1 / H2 / H3 Buffers
    for (let b = 0; b < 4; b++) {
      const buf = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 12), this._mats.titanium);
      buf.position.set(0.32 + b * 0.24, 1.48, 0.075);
      const bumper = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.05, 12), this._mats.foamGold);
      bumper.position.set(0.32 + b * 0.24, 1.35, 0.075);
      grp.add(buf, bumper);
    }

    // Base work ledge (deepened to 0.86m) + Mitutoyo 0.104" Digital Calipers, Pin-Gauge Block, Torque Driver & Shop Rag
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(3.46, 0.12, 0.86), this._mats.steelDark);
    ledge.position.set(0, 0.78, 0.28);
    grp.add(ledge);

    const kitKeyLight = new THREE.PointLight(0xfff4dc, 1.35, 3.2, 1.4);
    kitKeyLight.position.set(-0.62, 1.48, 0.62);
    grp.add(kitKeyLight);

    this._loadStationGlb({
      url: `${V4_GLB_BASE}machinist_kit.glb`,
      key: 'machinist_kit',
      stationId: def.id,
      parent: grp,
      fallbackObj: null,
      position: [-0.62, 0.842, 0.44],
      rotation: [0, Math.PI, 0],
      scale: 2.15,
    });

    const sign = this._makeHeaderPlacard('STATION 1 · 5S HARDWARE WALL', 'Barrels · Speed-Tac BCG · Triggers · Buffers', '#c89d4c');
    sign.position.set(0, 3.28, 0.02);
    grp.add(sign);

    const ring = this._makeFloorRing(1.55, def.accentHex);
    ring.position.set(0, 0.018, 0.55);
    grp.add(ring);
    this._highlightRings.set(def.id, ring);

    this._tagPickable(grp, def.id);
    this.stationMeshes.set(def.id, grp);
    this.group.add(grp);
  }

  // Station 2: Center Giant Superman X-Ray Vise Floor Beacon & Placard
  _buildXRayViseStationBeacon() {
    const def = BAY02_STATIONS.xray_vise;
    const grp = new THREE.Group();
    grp.name = 'Station_GiantXRayVise_5S';
    grp.position.set(def.worldPos.x, 0, def.worldPos.z);

    const ring = this._makeFloorRing(2.85, def.accentHex);
    grp.add(ring);
    this._highlightRings.set(def.id, ring);

    // Subtle low-profile floor lectern clear of the hero side-profile sightline
    const lectern = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.34), this._mats.steelDark);
    lectern.position.set(1.95, 0.39, -3.45);
    lectern.rotation.y = -0.52;
    const sign = this._makeHeaderPlacard('STATION 2 · GIANT X-RAY VISE', 'Click: Ghost Shell X-Ray & Fire Out Door', '#d4a857');
    sign.scale.setScalar(0.54);
    sign.position.set(1.95, 0.88, -3.45);
    sign.rotation.y = -0.52;
    sign.rotation.x = -0.38;
    grp.add(lectern, sign);

    this._tagPickable(grp, def.id);
    this.stationMeshes.set(def.id, grp);
    this.group.add(grp);
  }

  // Station 3: Right (-X) Pelican Optic Foam Case (TA31 4x32 ACOG, M68 CCO, LPVO, Irons)
  _buildOpticFoamCaseStation() {
    const def = BAY02_STATIONS.optic_case;
    const grp = new THREE.Group();
    grp.name = 'Station_OpticFoamCase_5S';
    grp.position.set(def.worldPos.x, 0, def.worldPos.z);
    grp.rotation.y = Math.PI * 0.5; // Face center vise (+X)

    // Heavy steel armorers table
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 1.12), this._mats.steelDark);
    top.position.set(0, 0.92, 0);
    grp.add(top);
    for (const [lx, lz] of [[-1.04, -0.44], [1.04, -0.44], [-1.04, 0.44], [1.04, 0.44]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), this._mats.steelDark);
      leg.position.set(lx, 0.46, lz);
      grp.add(leg);
    }

    // Open Pelican-style hard case with 5S charcoal + gold contrast foam
    const caseBase = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 0.84), this._mats.pelicanShell);
    caseBase.position.set(0, 1.04, 0.04);
    const caseLid = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.76, 0.10), this._mats.pelicanShell);
    caseLid.position.set(0, 1.46, -0.38);
    caseLid.rotation.x = -0.18;
    const foamGold = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.03, 0.74), this._mats.foamGold);
    foamGold.position.set(0, 1.12, 0.04);
    const foamTop = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.04, 0.70), this._mats.foamCharcoal);
    foamTop.position.set(0, 1.14, 0.04);
    grp.add(caseBase, caseLid, foamGold, foamTop);

    // 1. Sculpted TA31 4x32 ACOG with glowing red fiber-optic top light-collector rib!
    const acogGrp = new THREE.Group();
    acogGrp.name = 'StationOptic_TA31_ACOG';
    acogGrp.position.set(-0.62, 1.24, 0.05);
    const acogBody = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.054, 0.34, 16), this._mats.gunmetal);
    acogBody.rotation.z = Math.PI * 0.5;
    const acogObj = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.11, 16), this._mats.gunmetal);
    acogObj.rotation.z = Math.PI * 0.5;
    acogObj.position.x = 0.19;
    const acogFiber = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 10), this._acogFiberMat);
    acogFiber.rotation.z = Math.PI * 0.5;
    acogFiber.position.set(0.02, 0.076, 0);
    const acogMount = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.048, 0.068), this._mats.steelDark);
    acogMount.position.set(-0.02, -0.068, 0);
    acogGrp.add(acogBody, acogObj, acogFiber, acogMount);
    grp.add(acogGrp);

    // Upgrade ACOG slot with Blender 5.3 TA31 4x32 ACOG GLB (origin at bottom-center of rail clamp)
    this._loadStationGlb({
      url: `${V4_GLB_BASE}acog_ta31.glb`,
      key: 'acog_ta31',
      stationId: def.id,
      parent: grp,
      fallbackObj: acogGrp,
      position: [-0.62, 1.16, 0.05],
      rotation: [0, Math.PI * 0.5, 0],
      scale: 2.8,
      onLoaded: (model) => {
        model.traverse((n) => {
          if (!n.isMesh) return;
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          for (const mat of mats) {
            if (mat && mat.name === 'ACOG_FiberOpticRed') {
              this._acogGlbFiberMat = mat;
            }
          }
        });
      },
    });

    // 2. Sculpted M68 CCO (Aimpoint CompM4s tube + QRP2 knob + flip caps)
    const ccoGrp = new THREE.Group();
    ccoGrp.name = 'StationOptic_M68_CCO';
    ccoGrp.position.set(-0.10, 1.24, 0.05);
    const ccoTube = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.28, 16), this._mats.gunmetal);
    ccoTube.rotation.z = Math.PI * 0.5;
    const ccoBat = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.10, 12), this._mats.steelDark);
    ccoBat.rotation.z = Math.PI * 0.5;
    ccoBat.position.set(-0.04, -0.045, 0.048);
    const ccoQrp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.062, 0.066), this._mats.steelDark);
    ccoQrp.position.set(0, -0.066, 0);
    ccoGrp.add(ccoTube, ccoBat, ccoQrp);
    grp.add(ccoGrp);

    // Upgrade M68 CCO slot with Blender 5.3 M68 CCO GLB (origin at bottom-center of rail clamp)
    this._loadStationGlb({
      url: `${V4_GLB_BASE}cco_m68.glb`,
      key: 'cco_m68',
      stationId: def.id,
      parent: grp,
      fallbackObj: ccoGrp,
      position: [-0.10, 1.16, 0.05],
      rotation: [0, Math.PI * 0.5, 0],
      scale: 2.4,
    });

    // 3. Sculpted 1-6x24 LPVO in cantilever mount (upgraded via Blender 5.3 lpvo_1_6x24.glb!)
    const lpvoGrp = new THREE.Group();
    lpvoGrp.name = 'StationOptic_LPVO_1_6x24';
    lpvoGrp.position.set(0.48, 1.25, 0.05);
    const lpvoTube = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.52, 16), this._mats.gunmetal);
    lpvoTube.rotation.z = Math.PI * 0.5;
    const lpvoBell = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.046, 0.14, 16), this._mats.gunmetal);
    lpvoBell.rotation.z = Math.PI * 0.5;
    lpvoBell.position.x = -0.24;
    const lpvoTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.05, 12), this._mats.gunmetal);
    lpvoTurret.position.set(0.0, 0.055, 0);
    lpvoGrp.add(lpvoTube, lpvoBell, lpvoTurret);
    grp.add(lpvoGrp);

    this._loadStationGlb({
      url: `${V4_GLB_BASE}lpvo_1_6x24.glb`,
      key: 'lpvo_1_6x24',
      stationId: def.id,
      parent: grp,
      fallbackObj: lpvoGrp,
      position: [0.48, 1.16, 0.05],
      rotation: [0, Math.PI * 0.5, 0],
      scale: 2.45,
    });

    this._loadStationGlb({
      url: `${V4_GLB_BASE}machinist_kit.glb`,
      key: 'machinist_kit',
      stationId: def.id,
      parent: grp,
      fallbackObj: null,
      position: [0.92, 0.962, 0.36],
      rotation: [0, -0.34, 0],
      scale: 1.45,
    });

    const sign = this._makeHeaderPlacard('STATION 3 · OPTIC 5S FOAM CASE', 'TA31 4x32 ACOG · M68 CCO · 1-6x24 LPVO', '#b8893e');
    sign.position.set(0, 2.28, -0.34);
    grp.add(sign);

    const ring = this._makeFloorRing(1.42, def.accentHex);
    grp.add(ring);
    this._highlightRings.set(def.id, ring);

    this._tagPickable(grp, def.id);
    this.stationMeshes.set(def.id, grp);
    this.group.add(grp);
  }

  // Station 4: Blast-Door Ready Bench (Mags, 55/62/77gr Ammo Cans & Shot-Group Corkboard)
  _buildBlastDoorReadyBenchStation() {
    const def = BAY02_STATIONS.ready_bench;
    const grp = new THREE.Group();
    grp.name = 'Station_BlastDoorReadyBench_5S';
    grp.position.set(def.worldPos.x, 0, def.worldPos.z);
    grp.rotation.y = Math.PI - 0.42; // Angled so camera looks across Corkboard straight through open blast door into desert sky!

    const top = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.08, 0.96), this._mats.steelDark);
    top.position.set(0, 0.90, 0);
    grp.add(top);
    for (const [lx, lz] of [[-0.92, -0.38], [0.92, -0.38], [-0.92, 0.38], [0.92, 0.38]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.90, 0.07), this._mats.steelDark);
      leg.position.set(lx, 0.45, lz);
      grp.add(leg);
    }

    // 4 Magazines lined up in 5S tray (28-Rd USGI, 30-Rd USGI, 30-Rd PMAG, 30-Rd Lancer)
    const magColors = [0x475569, 0x64748b, 0x1e293b, 0x785a3a];
    for (let m = 0; m < 4; m++) {
      const magMat = new THREE.MeshStandardMaterial({ color: magColors[m], roughness: 0.62, metalness: m < 2 ? 0.65 : 0.14 });
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.26, 0.14), magMat);
      mag.position.set(-0.74 + m * 0.22, 1.07, 0.12);
      mag.rotation.x = 0.12;
      const topBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8), this._mats.brass);
      topBrass.rotation.x = Math.PI * 0.5;
      topBrass.position.set(-0.74 + m * 0.22, 1.21, 0.12);
      grp.add(mag, topBrass);
    }

    // 3 M2A1 OD-Green Ammo Cans (55gr M193, 62gr M855, 77gr OTM)
    for (let a = 0; a < 3; a++) {
      const can = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.38), this._mats.odGreen);
      can.position.set(0.22 + a * 0.30, 1.07, 0.02);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.04, 0.40), this._mats.odGreen);
      lid.position.set(0.22 + a * 0.30, 1.21, 0.02);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.03, 0.12), this._mats.foamGold);
      stripe.position.set(0.22 + a * 0.30, 1.12, 0.14);
      grp.add(can, lid, stripe);
    }

    // Shot-Group Corkboard mounted above the Ready Bench (live dynamic CanvasTexture!)
    const corkFrame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.92, 0.06), this._mats.steelDark);
    corkFrame.position.set(0, 1.92, -0.36);
    const corkFace = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.82, 0.04), this._mats.cork);
    corkFace.position.set(0, 1.92, -0.34);
    grp.add(corkFrame, corkFace);

    this._corkCanvas = document.createElement('canvas');
    this._corkCanvas.width = 1024;
    this._corkCanvas.height = 512;
    this._corkTex = new THREE.CanvasTexture(this._corkCanvas);
    this._corkTex.colorSpace = THREE.SRGBColorSpace;
    this._corkTex.anisotropy = 4;
    this._corkMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 0.78),
      new THREE.MeshBasicMaterial({ map: this._corkTex })
    );
    this._corkMesh.name = 'ReadyBench_LiveShotGroupCorkboard';
    this._corkMesh.position.set(0, 1.92, -0.316);
    grp.add(this._corkMesh);
    this._lastCorkboardSummary = null;
    this.updateShotGroupCorkboard(null);

    const sign = this._makeHeaderPlacard('STATION 4 · READY-LINE BENCH', '30-Rd Mags · 55/62/77gr Ammo · Corkboard', '#c49748');
    sign.position.set(0, 2.52, -0.34);
    grp.add(sign);

    const ring = this._makeFloorRing(1.36, def.accentHex);
    grp.add(ring);
    this._highlightRings.set(def.id, ring);

    this._tagPickable(grp, def.id);
    this.stationMeshes.set(def.id, grp);
    this.group.add(grp);
  }

  updateShotGroupCorkboard(summary = null) {
    if (!this._corkCanvas || !this._corkTex) return null;
    const g = this._corkCanvas.getContext('2d');
    const W = this._corkCanvas.width;
    const H = this._corkCanvas.height;

    // 1. Corkboard base with subtle grain
    g.fillStyle = '#9a7149';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 180; i++) {
      const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 78.233) * 19341.213) % 1 + 1) % 1;
      g.fillStyle = i % 2 === 0 ? 'rgba(65,42,20,0.22)' : 'rgba(220,185,140,0.16)';
      g.fillRect(rx * W, ry * H, 10 + (i % 9) * 3, 4 + (i % 5) * 2);
    }

    // Top masking-tape header strip
    g.fillStyle = '#0f172a';
    g.fillRect(26, 18, W - 52, 46);
    g.strokeStyle = '#f4c45a';
    g.lineWidth = 3;
    g.strokeRect(26, 18, W - 52, 46);
    g.fillStyle = '#f4c45a';
    g.font = '900 24px ui-monospace, Menlo, monospace';
    g.textAlign = 'center';
    g.fillText('MARICOPA BAY 02 · LIVE RANGE DOPE & SHOT-GROUP LOG', W * 0.5, 49);

    const shots = Array.isArray(summary?.shots) ? summary.shots : [];
    const totalShots = Number.isFinite(summary?.totalShots) ? summary.totalShots : shots.length;
    const totalHits = Number.isFinite(summary?.totalHits)
      ? summary.totalHits
      : shots.filter((s) => s.hit).length;
    const bestDistYd = Number.isFinite(summary?.bestDistYd) ? summary.bestDistYd : 0;
    const opticLabel = summary?.opticLabel || 'TA31 4x32 ACOG';
    const postureLabel = summary?.postureLabel || 'Stand 1.62m';
    const muzzleLabel = summary?.muzzleLabel || '3-Chamber Brake';
    const ammoLabel = summary?.ammoLabel || '55gr M193';
    const groupMoa = Number.isFinite(summary?.groupMoa) ? summary.groupMoa : null;

    // 2. Left Pinned Target Card (MOA Bullseye + Plotted Impact Dots)
    const tx = 44;
    const ty = 86;
    const tw = 446;
    const th = 398;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.38)';
    g.shadowBlur = 14;
    g.shadowOffsetY = 6;
    g.fillStyle = '#f8fafc';
    g.fillRect(tx, ty, tw, th);
    g.restore();

    g.strokeStyle = '#cbd5e1';
    g.lineWidth = 2;
    g.strokeRect(tx, ty, tw, th);

    // Target grid & concentric MOA rings
    const cx = tx + tw * 0.5;
    const cy = ty + th * 0.52;
    g.strokeStyle = 'rgba(148,163,184,0.32)';
    g.lineWidth = 1;
    for (let gx = tx + 23; gx < tx + tw; gx += 28) {
      g.beginPath(); g.moveTo(gx, ty + 34); g.lineTo(gx, ty + th - 16); g.stroke();
    }
    for (let gy = ty + 34; gy < ty + th - 10; gy += 28) {
      g.beginPath(); g.moveTo(tx + 14, gy); g.lineTo(tx + tw - 14, gy); g.stroke();
    }

    const pxPerMoa = 24; // +-6 MOA fits cleanly inside bullseye card
    for (const [rMoa, stroke, fill] of [
      [5.5, '#64748b', null],
      [3.5, '#334155', null],
      [2.0, '#0f172a', 'rgba(15,23,42,0.08)'],
      [1.0, '#dc2626', 'rgba(220,38,38,0.14)'],
    ]) {
      g.beginPath();
      g.arc(cx, cy, rMoa * pxPerMoa, 0, Math.PI * 2);
      if (fill) { g.fillStyle = fill; g.fill(); }
      g.strokeStyle = stroke;
      g.lineWidth = 2;
      g.stroke();
    }
    // Crosshair lines
    g.strokeStyle = 'rgba(15,23,42,0.45)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(cx - 145, cy); g.lineTo(cx + 145, cy);
    g.moveTo(cx, cy - 145); g.lineTo(cx, cy + 145);
    g.stroke();

    // Card header
    g.fillStyle = '#0f172a';
    g.font = '800 18px ui-monospace, Menlo, monospace';
    g.textAlign = 'left';
    g.fillText(totalShots > 0 ? `SHOT PLOT (${shots.length} RECENT)` : '100 YD ZERO CARD', tx + 16, ty + 24);
    g.fillStyle = '#475569';
    g.font = '700 14px ui-monospace, Menlo, monospace';
    g.textAlign = 'right';
    g.fillText('1 GRID ≈ 1 MOA', tx + tw - 16, ty + 24);

    // Plot shot impact dots!
    if (shots.length > 0) {
      shots.slice(-18).forEach((s, idx, arr) => {
        const dx = THREE.MathUtils.clamp(Number(s.dxMoa) || 0, -6.2, 6.2);
        const dy = THREE.MathUtils.clamp(Number(s.dyMoa) || 0, -5.8, 5.8);
        const px = cx + dx * pxPerMoa;
        const py = cy - dy * pxPerMoa;
        const isLatest = idx === arr.length - 1;
        g.beginPath();
        g.arc(px, py, isLatest ? 9.5 : 7, 0, Math.PI * 2);
        g.fillStyle = s.hit ? '#16a34a' : '#dc2626';
        g.fill();
        g.lineWidth = isLatest ? 3 : 2;
        g.strokeStyle = isLatest ? '#facc15' : '#0f172a';
        g.stroke();
      });
    } else {
      g.fillStyle = 'rgba(15,23,42,0.72)';
      g.font = '700 17px ui-sans-serif, system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('STEP OUTSIDE TO FIRE LIVE ROUNDS', cx, ty + th - 20);
    }

    // Red pushpin on top-center of target card
    g.beginPath(); g.arc(cx, ty + 12, 9, 0, Math.PI * 2);
    g.fillStyle = '#ef4444'; g.fill();
    g.strokeStyle = '#7f1d1d'; g.lineWidth = 2; g.stroke();

    // 3. Right Pinned Telemetry DOPE Card
    const rx = 524;
    const ry = 86;
    const rw = 456;
    const rh = 398;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.38)';
    g.shadowBlur = 14;
    g.shadowOffsetY = 6;
    g.fillStyle = '#0f172a';
    g.fillRect(rx, ry, rw, rh);
    g.restore();

    g.strokeStyle = '#c89d4c';
    g.lineWidth = 3;
    g.strokeRect(rx, ry, rw, rh);

    g.fillStyle = '#f4c45a';
    g.font = '900 22px ui-monospace, Menlo, monospace';
    g.textAlign = 'left';
    g.fillText(totalShots > 0 ? 'LATEST RANGE TELEMETRY' : 'RANGE STANDBY · READY', rx + 24, ry + 42);

    const pct = totalShots > 0 ? Math.round((totalHits / totalShots) * 100) : 0;
    const rows = [
      ['HITS / SHOTS', totalShots > 0 ? `${totalHits} / ${totalShots} (${pct}%)` : '0 / 0 (--%)', totalHits > 0 ? '#4ade80' : '#94a3b8'],
      ['BEST DIST', bestDistYd > 0 ? `${bestDistYd} YD STEEL` : 'NO HITS YET', '#fef08a'],
      ['GROUP SIZE', groupMoa !== null ? `${groupMoa.toFixed(2)} MOA` : '-- MOA', '#38d6f5'],
      ['OPTIC', String(opticLabel).toUpperCase(), '#f8fafc'],
      ['MUZZLE', String(muzzleLabel).toUpperCase(), '#f8fafc'],
      ['POSTURE', String(postureLabel).toUpperCase(), '#f8fafc'],
      ['AMMO LOAD', String(ammoLabel).toUpperCase(), '#cbd5e1'],
    ];

    let rowY = ry + 92;
    for (const [label, val, color] of rows) {
      g.fillStyle = '#94a3b8';
      g.font = '700 17px ui-monospace, Menlo, monospace';
      g.textAlign = 'left';
      g.fillText(label, rx + 24, rowY);

      g.fillStyle = color;
      g.font = '800 20px ui-monospace, Menlo, monospace';
      g.textAlign = 'right';
      g.fillText(val, rx + rw - 24, rowY);

      g.strokeStyle = 'rgba(148,163,184,0.18)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(rx + 24, rowY + 12);
      g.lineTo(rx + rw - 24, rowY + 12);
      g.stroke();
      rowY += 43;
    }

    // Gold pushpin on top-center of DOPE card
    g.beginPath(); g.arc(rx + rw * 0.5, ry + 12, 9, 0, Math.PI * 2);
    g.fillStyle = '#facc15'; g.fill();
    g.strokeStyle = '#854d0e'; g.lineWidth = 2; g.stroke();

    this._corkTex.needsUpdate = true;
    this._lastCorkboardSummary = {
      totalShots,
      totalHits,
      bestDistYd,
      groupMoa,
      opticLabel,
      muzzleLabel,
      postureLabel,
      ammoLabel,
      plottedCount: shots.length,
    };
    return this._lastCorkboardSummary;
  }

  _mountStationPopover() {
    if (typeof document === 'undefined' || document.getElementById('bay02-station-popover')) return;
    const style = document.createElement('style');
    style.textContent = `
      #bay02-station-popover {
        position: fixed;
        bottom: 84px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 64;
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: center;
        padding: 10px 14px;
        border-radius: 14px;
        background: rgba(11, 15, 24, 0.92);
        border: 1px solid rgba(244, 196, 90, 0.45);
        backdrop-filter: blur(12px);
        box-shadow: 0 12px 34px rgba(0, 0, 0, 0.55);
        font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
        color: #f8fafc;
        max-width: calc(100vw - 24px);
      }
      #bay02-station-popover.hidden,
      body.range-mode-active #bay02-station-popover,
      body.daily-run-active #bay02-station-popover,
      body.sh-marketplace-open #bay02-station-popover,
      body:has(#range-results-modal:not(.hidden)) #bay02-station-popover,
      body:has(#armory-market-drawer.open) #bay02-station-popover {
        display: none !important;
      }
      body.b02-station-open #spatial-range-radio,
      body:has(#bay02-station-popover:not(.hidden)) #spatial-range-radio {
        display: none !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }
      .b02-holiday-banner {
        width: 100%;
        padding: 6px 12px;
        border-radius: 8px;
        background: linear-gradient(90deg, rgba(180, 128, 34, 0.28), rgba(120, 82, 18, 0.22));
        border: 1px solid rgba(244, 196, 90, 0.55);
        color: #fef08a;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.04em;
        text-align: center;
      }
      .b02-st-cta-link {
        min-height: 46px;
        padding: 0 15px;
        border-radius: 10px;
        border: 1px solid rgba(244, 196, 90, 0.85);
        background: linear-gradient(180deg, rgba(212, 160, 48, 0.42), rgba(146, 98, 18, 0.48));
        color: #fef9c3;
        font-size: 12px;
        font-weight: 800;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .b02-st-meta { display: flex; flex-direction: column; margin-right: 6px; }
      .b02-st-title { font-size: 13px; font-weight: 800; color: #fef08a; letter-spacing: 0.02em; }
      .b02-st-sub { font-size: 11px; color: #94a3b8; }
      .b02-st-btn {
        min-height: 46px;
        padding: 0 14px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(30, 41, 59, 0.9);
        color: #f8fafc;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .b02-st-btn.primary { border-color: rgba(56, 214, 245, 0.72); background: rgba(14, 116, 144, 0.42); color: #e0f2fe; }
      .b02-st-btn.gold { border-color: rgba(244, 196, 90, 0.75); background: rgba(180, 125, 22, 0.34); color: #fef08a; }
    `;
    document.head.appendChild(style);

    const pop = document.createElement('div');
    pop.id = 'bay02-station-popover';
    pop.className = 'hidden';
    pop.setAttribute('role', 'region');
    pop.setAttribute('aria-label', 'Bay 02 Station Inspector');
    for (const ev of ['pointerdown', 'pointerup', 'click']) {
      pop.addEventListener(ev, (e) => e.stopPropagation());
    }
    document.body.appendChild(pop);
    this._popoverEl = pop;
  }

  hidePopover() {
    this.activeStationId = null;
    this._popoverEl?.classList.add('hidden');
    if (typeof document !== 'undefined') {
      document.body.classList.remove('b02-station-open');
    }
  }

  _renderPopoverForStation(stationId, hooks = {}) {
    const pop = this._popoverEl;
    const def = BAY02_STATIONS[stationId];
    if (!pop || !def) return;

    const ar = this.world?.arCycle3D;
    const xrayOn = Boolean(ar?.xray);
    const eq = typeof hooks.getEquipState === 'function' ? hooks.getEquipState() : {};

    if (stationId === 'xray_vise') {
      pop.innerHTML = `
        <div class="b02-st-meta">
          <span class="b02-st-title">${def.label}</span>
          <span class="b02-st-sub">${def.subtitle}</span>
        </div>
        <button type="button" class="b02-st-btn primary" id="b02-act-xray">${xrayOn ? 'Ghost Shell: ON' : '1-Click Ghost Shell X-Ray'}</button>
        <button type="button" class="b02-st-btn gold" id="b02-act-fire-door">Fire Out Blast Door (Slow-Mo)</button>
        <button type="button" class="b02-st-btn" id="b02-act-close">Done</button>
      `;
      pop.querySelector('#b02-act-xray')?.addEventListener('click', () => {
        const next = !(this.world?.arCycle3D?.xray);
        if (typeof hooks.onToggleXRay === 'function') hooks.onToggleXRay(next);
        else this.world?.arCycle3D?.setXRay?.(next);
        this._renderPopoverForStation('xray_vise', hooks);
      });
      pop.querySelector('#b02-act-fire-door')?.addEventListener('click', () => {
        if (typeof hooks.onFireOutDoor === 'function') hooks.onFireOutDoor();
        else this.world?.arCycle3D?.fireSingleShotOutBlastDoor?.({ slowMo: true });
      });
      pop.querySelector('#b02-act-close')?.addEventListener('click', () => this.hidePopover());
    } else if (stationId === 'optic_case') {
      const curOptic = eq.optic || 'optic_prism4x';
      pop.innerHTML = `
        <div class="b02-st-meta">
          <span class="b02-st-title">${def.label}</span>
          <span class="b02-st-sub">1-Click Equip onto Rifle</span>
        </div>
        <button type="button" class="b02-st-btn ${curOptic === 'optic_prism4x' ? 'gold' : ''}" data-b02-optic="optic_prism4x">TA31 4x32 ACOG</button>
        <button type="button" class="b02-st-btn ${curOptic === 'optic_reddot' ? 'gold' : ''}" data-b02-optic="optic_reddot">M68 CCO (1x)</button>
        <button type="button" class="b02-st-btn ${curOptic === 'optic_lpvo' ? 'gold' : ''}" data-b02-optic="optic_lpvo">1-6x24 LPVO</button>
        <button type="button" class="b02-st-btn ${curOptic === 'optic_irons' ? 'gold' : ''}" data-b02-optic="optic_irons">Iron Sights</button>
        <button type="button" class="b02-st-btn primary" id="b02-act-open-bench">Full Optic Bench</button>
        <button type="button" class="b02-st-btn" id="b02-act-close">Done</button>
      `;
      pop.querySelectorAll('[data-b02-optic]').forEach((btn) => {
        btn.addEventListener('click', () => {
          hooks.onEquipOptic?.(btn.dataset.b02Optic);
          this._renderPopoverForStation('optic_case', hooks);
        });
      });
      pop.querySelector('#b02-act-open-bench')?.addEventListener('click', () => {
        this.hidePopover();
        hooks.onOpenBenchCategory?.(def.benchCategory);
      });
      pop.querySelector('#b02-act-close')?.addEventListener('click', () => this.hidePopover());
    } else if (stationId === 'hardware_wall') {
      const curCarrier = eq.carrier || 'carrier_speedtac';
      const curMuzzle = eq.suppressor ? 'supp_qd_556' : (eq.muzzleDevice || 'muzzle_brake_3chamber');
      pop.innerHTML = `
        <div class="b02-st-meta">
          <span class="b02-st-title">${def.label}</span>
          <span class="b02-st-sub">1-Click Carrier &amp; Muzzle Swap</span>
        </div>
        <button type="button" class="b02-st-btn ${curCarrier === 'carrier_speedtac' ? 'gold' : ''}" data-b02-carrier="carrier_speedtac">Speed-Tac ST3 BCG</button>
        <button type="button" class="b02-st-btn ${curCarrier === 'carrier_standard' ? 'gold' : ''}" data-b02-carrier="carrier_standard">Standard Flat BCG</button>
        <button type="button" class="b02-st-btn ${curMuzzle === 'muzzle_brake_3chamber' ? 'primary' : ''}" data-b02-muzzle="muzzle_brake_3chamber">3-Chamber Brake</button>
        <button type="button" class="b02-st-btn ${curMuzzle === 'muzzle_a2_flash_hider' ? 'primary' : ''}" data-b02-muzzle="muzzle_a2_flash_hider">A2 Flash Hider</button>
        <button type="button" class="b02-st-btn ${curMuzzle === 'supp_qd_556' ? 'primary' : ''}" data-b02-muzzle="supp_qd_556">QD 5.56 Suppressor</button>
        <button type="button" class="b02-st-btn" id="b02-act-close">Done</button>
      `;
      pop.querySelectorAll('[data-b02-carrier]').forEach((btn) => {
        btn.addEventListener('click', () => {
          hooks.onEquipCarrier?.(btn.dataset.b02Carrier);
          this._renderPopoverForStation('hardware_wall', hooks);
        });
      });
      pop.querySelectorAll('[data-b02-muzzle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          hooks.onEquipMuzzle?.(btn.dataset.b02Muzzle);
          this._renderPopoverForStation('hardware_wall', hooks);
        });
      });
      pop.querySelector('#b02-act-close')?.addEventListener('click', () => this.hidePopover());
    } else if (stationId === 'ready_bench') {
      const curMag = eq.magazine || 'mag_pmag_30';
      const curAmmo = eq.ammoId || 'm193_55';
      pop.innerHTML = `
        <div class="b02-holiday-banner">HOLIDAY EVENT (DEC 7 - DEC 25) · FREE U.S. SHIPPING APPLIED AUTOMATICALLY AT SPEED-TAC.COM</div>
        <div class="b02-st-meta">
          <span class="b02-st-title">${def.label}</span>
          <span class="b02-st-sub">1-Click Magazine &amp; Ammo Load · Stripped carrier only · Fit depends on your magazine.</span>
        </div>
        <button type="button" class="b02-st-btn ${curMag === 'mag_pmag_30' ? 'gold' : ''}" data-b02-mag="mag_pmag_30">30-Rd Polymer</button>
        <button type="button" class="b02-st-btn ${curMag === 'mag_usgi_28' ? 'gold' : ''}" data-b02-mag="mag_usgi_28">28-Rd Downloaded</button>
        <button type="button" class="b02-st-btn ${curAmmo === 'm193_55' ? 'primary' : ''}" data-b02-ammo="m193_55">55gr M193</button>
        <button type="button" class="b02-st-btn ${curAmmo === 'm855_62' ? 'primary' : ''}" data-b02-ammo="m855_62">62gr M855</button>
        <button type="button" class="b02-st-btn ${curAmmo === 'otm_77' ? 'primary' : ''}" data-b02-ammo="otm_77">77gr OTM</button>
        <a class="b02-st-cta-link" href="https://speed-tac.com/?utm_source=speedtac_3d_range&amp;utm_medium=referral&amp;utm_campaign=dec7_holiday_free_shipping" target="_blank" rel="noopener noreferrer">Order Proven ST2 / ST3 Carrier · Free U.S. Shipping</a>
        <button type="button" class="b02-st-btn" id="b02-act-close">Done</button>
      `;
      pop.querySelectorAll('[data-b02-mag]').forEach((btn) => {
        btn.addEventListener('click', () => {
          hooks.onEquipMag?.(btn.dataset.b02Mag);
          this._renderPopoverForStation('ready_bench', hooks);
        });
      });
      pop.querySelectorAll('[data-b02-ammo]').forEach((btn) => {
        btn.addEventListener('click', () => {
          hooks.onEquipAmmo?.(btn.dataset.b02Ammo);
          this._renderPopoverForStation('ready_bench', hooks);
        });
      });
      pop.querySelector('#b02-act-close')?.addEventListener('click', () => this.hidePopover());
    } else {
      pop.innerHTML = `
        <div class="b02-st-meta">
          <span class="b02-st-title">${def.label}</span>
          <span class="b02-st-sub">${def.subtitle}</span>
        </div>
        <button type="button" class="b02-st-btn gold" id="b02-act-open-bench">Inspect &amp; Equip Parts</button>
        <button type="button" class="b02-st-btn primary" id="b02-act-vise">Back to X-Ray Vise</button>
        <button type="button" class="b02-st-btn" id="b02-act-close">Done</button>
      `;
      pop.querySelector('#b02-act-open-bench')?.addEventListener('click', () => {
        this.hidePopover();
        hooks.onOpenBenchCategory?.(def.benchCategory);
      });
      pop.querySelector('#b02-act-vise')?.addEventListener('click', () => {
        this.focusStation('xray_vise', hooks.camera, hooks);
      });
      pop.querySelector('#b02-act-close')?.addEventListener('click', () => this.hidePopover());
    }
    pop.classList.remove('hidden');
    if (typeof document !== 'undefined') {
      document.body.classList.add('b02-station-open');
    }
  }

  /**
   * Smoothly glides the camera perpendicular to the requested physical 5S station.
   */
  focusStation(stationId, camera, hooks = {}) {
    const def = BAY02_STATIONS[stationId];
    if (!def || !camera) return null;
    this.activeStationId = stationId;

    this._glide = {
      stationId,
      fromPos: camera.position.clone(),
      toPos: def.camPos.clone(),
      fromLook: hooks.currentLookAt ? hooks.currentLookAt.clone() : def.lookAt.clone(),
      toLook: def.lookAt.clone(),
      elapsed: 0,
      durSec: 0.50,
      onDone: hooks.onArrive || null,
    };

    if (!hooks.silentPopover) {
      this._renderPopoverForStation(stationId, { ...hooks, camera });
    }
    return def;
  }

  raycastStation(raycaster) {
    if (!raycaster || !this.pickables.length) return null;
    const hits = raycaster.intersectObjects(this.pickables, false);
    if (!hits.length) return null;
    const sid = hits[0].object?.userData?.stationId || null;
    return sid ? { stationId: sid, def: BAY02_STATIONS[sid], distance: hits[0].distance } : null;
  }

  getStationList() {
    return BAY02_STATION_ORDER.map((id) => ({
      id,
      label: BAY02_STATIONS[id].label,
      shortLabel: BAY02_STATIONS[id].shortLabel,
      benchCategory: BAY02_STATIONS[id].benchCategory,
    }));
  }

  update(dt, camera = null, sunFactor = 1.0) {
    const sdt = Math.min(0.05, dt || 0.016);
    this._pulseElapsed += sdt;

    // Quiet-professional matte bronze floor rings (zero neon TRON pulsing)
    for (const [id, ring] of this._highlightRings.entries()) {
      const isAct = id === this.activeStationId;
      ring.material.opacity = isAct ? 0.44 : 0.20;
    }

    // Sunlight-reactive TA31 ACOG fiber-optic light collector on Station 3 (procedural + Blender GLB)
    const fiberIntensity = 1.15 + Math.max(0.15, sunFactor) * 1.35;
    if (this._acogFiberMat) {
      this._acogFiberMat.emissiveIntensity = fiberIntensity;
    }
    if (this._acogGlbFiberMat) {
      this._acogGlbFiberMat.emissiveIntensity = fiberIntensity;
    }

    // Smooth deterministic dt-stepped camera-to-station glide with overhead parabolic arc over center rifle
    if (this._glide && camera) {
      this._glide.elapsed += sdt;
      const u = THREE.MathUtils.clamp(this._glide.elapsed / Math.max(0.05, this._glide.durSec), 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);
      camera.position.lerpVectors(this._glide.fromPos, this._glide.toPos, ease);
      const crossX = (this._glide.fromPos.x * this._glide.toPos.x) < 0;
      const arc = 4.0 * ease * (1.0 - ease);
      camera.position.y += arc * (crossX ? 1.65 : 0.28);
      if (crossX) camera.position.z += arc * 3.0;
      const curLook = new THREE.Vector3().lerpVectors(this._glide.fromLook, this._glide.toLook, ease);
      camera.lookAt(curLook);
      if (u >= 1.0) {
        const done = this._glide.onDone;
        this._glide = null;
        done?.(curLook);
      }
      return true;
    }
    return false;
  }
}
