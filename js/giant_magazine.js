// Speed-Tac Precision Cutaway 5.56x45mm NATO Magazine & Engraved Ballistic Cartridge Assets
// Origin = bottom centre. Rounds lie along Z with copper projectile nose pointing +Z (toward chamber/feed ramps)
// and annealed brass case head / stamped primer facing -Z (toward bolt face).
import * as THREE from '../vendor/three.module.js';

const R = 0.12;                 // case head radius (24x showcase scale; 18x rigs scale by 0.72)
const LEN = 1.42;               // cartridge overall length
const DX = 0.068;               // half the side-to-side stagger
const DY = Math.sqrt(4 * R * R - 4 * DX * DX);

let _cachedBallisticAssets = null;

function remapAxialUVs(geo, zMin, zMax) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const span = Math.max(1e-5, zMax - zMin);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const v = Math.max(0, Math.min(1, (z - zMin) / span));
    uv.setY(i, v);
  }
  uv.needsUpdate = true;
}

export function cartridgeGeometry() {
  // Profile from case head (0.0) to copper projectile nose tip (1.0):
  // rim, extractor groove, body, shoulder, neck, then copper FMJ jacket, cannelure & secant ogive.
  const P = (z, r) => new THREE.Vector2(r * R, z * LEN);
  const casePts = [
    P(0.0, 0.0), P(0.0, 0.86), P(0.006, 0.97), P(0.022, 1.0), P(0.034, 1.0),
    P(0.040, 0.84), P(0.058, 0.84), P(0.066, 1.0),
    P(0.22, 0.992), P(0.42, 0.972), P(0.60, 0.95), P(0.625, 0.93),
    P(0.675, 0.69), P(0.69, 0.665), P(0.75, 0.665), P(0.775, 0.665), P(0.778, 0.64),
  ];
  const case_ = new THREE.LatheGeometry(casePts, 48);

  const nosePts = [
    P(0.776, 0.0),
    P(0.776, 0.60),
    P(0.812, 0.60),
    P(0.817, 0.542), // Machined concentric cannelure groove
    P(0.824, 0.542),
    P(0.832, 0.598),
    P(0.858, 0.584),
    P(0.888, 0.546),
    P(0.918, 0.482),
    P(0.946, 0.388),
    P(0.972, 0.258),
    P(0.990, 0.118),
    P(0.997, 0.048),
    P(1.000, 0.0),
  ];
  const nose_ = new THREE.LatheGeometry(nosePts, 48);

  // Lathe spins around +Y; rotateX(+PI/2) maps +Y -> +Z so copper projectile nose points +Z (chamber/barrel),
  // and case head/primer sits at -Z (bolt face). Center around Z = 0.
  for (const g of [case_, nose_]) {
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, -LEN / 2);
  }
  remapAxialUVs(case_, -LEN / 2, -LEN / 2 + 0.778 * LEN);
  remapAxialUVs(nose_, -LEN / 2 + 0.776 * LEN, LEN / 2);
  return { case_, nose_ };
}

function makeSpunBrassTextures() {
  const cMap = document.createElement('canvas');
  cMap.width = 1024; cMap.height = 512;
  const g = cMap.getContext('2d');

  // With flipY = true and v=0 at head -> v=1 at neck:
  // canvas y=0 is neck mouth (v=1), canvas y=512 is case head (v=0).
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0.00, '#b88e36'); // satin brass case mouth
  bg.addColorStop(0.08, '#8d6539'); // annealed neck fade
  bg.addColorStop(0.14, '#585073'); // authentic Lake City iridescent annealed blue-violet neck ring
  bg.addColorStop(0.21, '#85582a'); // scorched bronze shoulder transition
  bg.addColorStop(0.30, '#be9135'); // upper case body
  bg.addColorStop(0.68, '#c89d3e'); // satin C260 cartridge brass flank
  bg.addColorStop(1.00, '#aa7c2a'); // extractor groove / head rim
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 512);

  const cBump = document.createElement('canvas');
  cBump.width = 1024; cBump.height = 512;
  const gB = cBump.getContext('2d');
  gB.fillStyle = '#808080';
  gB.fillRect(0, 0, 1024, 512);

  // Circumferential fine lathe turning striations + subtle handling marks
  for (let y = 0; y < 512; y++) {
    const streak = ((Math.sin(y * 1.73 + 0.4) * 43758.5453) % 1 + 1) % 1;
    g.fillStyle = streak > 0.5 ? 'rgba(255,244,210,0.065)' : 'rgba(24,14,4,0.085)';
    g.fillRect(0, y, 1024, 1);

    const bv = Math.round(114 + streak * 28);
    gB.fillStyle = `rgb(${bv},${bv},${bv})`;
    gB.fillRect(0, y, 1024, 1);
  }
  for (let i = 0; i < 64; i++) {
    const u1 = ((Math.sin(i * 19.7 + 1.1) * 31823.4) % 1 + 1) % 1;
    const u2 = ((Math.sin(i * 53.3 + 2.7) * 19231.9) % 1 + 1) % 1;
    const len = 28 + (i % 5) * 24;
    g.fillStyle = 'rgba(28, 18, 8, 0.13)';
    g.fillRect(u1 * 1024, 120 + u2 * 340, 1.5, len);
    gB.fillStyle = 'rgba(72, 72, 72, 0.32)';
    gB.fillRect(u1 * 1024, 120 + u2 * 340, 1.5, len);
  }

  // Etched flank markings rotated axially at u=0.25 (+X, +PI/2) and u=0.75 (-X, -PI/2)
  for (const [cx, rot] of [[256, Math.PI * 0.5], [768, -Math.PI * 0.5]]) {
    for (const [ctx, isBump] of [[g, false], [gB, true]]) {
      ctx.save();
      ctx.translate(cx, 302); // centered vertically on straight brass body (y=140..460)
      ctx.rotate(rot);
      ctx.scale(0.68, 1.95);  // compensate 1024x512 circumferential:axial UV ratio while fitting 320px axial span
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = isBump ? '#242424' : '#1e1003';
      ctx.fillText('SPEED-TAC · U.S. PAT. 11,204,208 B1', 0, -13);
      ctx.font = '800 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = isBump ? '#383838' : 'rgba(255, 236, 186, 0.92)';
      ctx.fillText('5.56x45mm NATO · +0.100" DUAL-RELIEF', 0, 13);
      ctx.restore();
    }
  }

  // Circumferential micrometer witness graduation ticks near extractor rim (clear of rotated text)
  g.fillStyle = 'rgba(42, 26, 8, 0.74)';
  for (let tx = 16; tx < 1024; tx += 16) {
    const th = tx % 64 === 0 ? 14 : 7;
    g.fillRect(tx, 462 - th * 0.5, 2, th);
    gB.fillStyle = 'rgb(58,58,58)';
    gB.fillRect(tx, 462 - th * 0.5, 2, th);
  }

  const mapTex = new THREE.CanvasTexture(cMap);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.wrapS = THREE.RepeatWrapping;
  mapTex.wrapT = THREE.ClampToEdgeWrapping;
  mapTex.anisotropy = 8;

  const bumpTex = new THREE.CanvasTexture(cBump);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.ClampToEdgeWrapping;
  bumpTex.anisotropy = 8;
  return { mapTex, bumpTex };
}

function makeEngravedCopperBulletTextures() {
  const W = 1024;
  const H = 1024;
  const cMap = document.createElement('canvas');
  cMap.width = W; cMap.height = H;
  const g = cMap.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = W; cBump.height = H;
  const gB = cBump.getContext('2d');

  const cRough = document.createElement('canvas');
  cRough.width = W; cRough.height = H;
  const gR = cRough.getContext('2d');

  // Axial copper jacket gradient (y=0 tip -> y=1024 base/cannelure)
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.00, '#df8a54'); // polished gilding-metal copper tip
  bg.addColorStop(0.28, '#cf753f'); // secant ogive copper
  bg.addColorStop(0.58, '#c46632'); // bearing surface copper
  bg.addColorStop(0.80, '#a35124'); // cannelure / neck grip zone
  bg.addColorStop(1.00, '#8d431b');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  gB.fillStyle = '#808080';
  gB.fillRect(0, 0, W, H);

  gR.fillStyle = '#686868'; // satin metallic copper roughness ~0.41 base (avoids specular clipping)
  gR.fillRect(0, 0, W, H);

  // Fine radial copper jacket draw-die striations
  for (let y = 0; y < H; y++) {
    const n = ((Math.sin(y * 2.17 + 0.7) * 43758.5453) % 1 + 1) % 1;
    g.fillStyle = n > 0.5 ? 'rgba(255, 224, 194, 0.06)' : 'rgba(42, 16, 4, 0.07)';
    g.fillRect(0, y, W, 1);
    const bv = Math.round(118 + n * 22);
    gB.fillStyle = `rgb(${bv},${bv},${bv})`;
    gB.fillRect(0, y, W, 1);
  }

  // Concentric cannelure band (y = 788..852) with knurled vertical serrations
  g.fillStyle = '#4e230d';
  g.fillRect(0, 788, W, 64);
  gB.fillStyle = '#202020';
  gB.fillRect(0, 788, W, 64);
  gR.fillStyle = '#9a9a9a';
  gR.fillRect(0, 788, W, 64);
  for (let kx = 0; kx < W; kx += 8) {
    g.fillStyle = kx % 16 === 0 ? 'rgba(232,146,92,0.55)' : 'rgba(24,8,2,0.85)';
    g.fillRect(kx, 792, 4, 56);
    gB.fillStyle = kx % 16 === 0 ? '#b8b8b8' : '#181818';
    gB.fillRect(kx, 792, 4, 56);
  }

  // Upper & lower precision witness rings framing the laser-engraved ballistic band
  for (const ry of [220, 758]) {
    g.fillStyle = 'rgba(46, 18, 6, 0.85)';
    g.fillRect(0, ry, W, 6);
    g.fillStyle = 'rgba(255, 210, 168, 0.48)';
    g.fillRect(0, ry + 6, W, 3);
    gB.fillStyle = '#2c2c2c';
    gB.fillRect(0, ry, W, 6);
    gR.fillStyle = '#787878';
    gR.fillRect(0, ry, W, 6);
  }

  // Ogive ballistic flutes (16 precision micro-flutes radiating along ogive nose y = 85..210)
  for (let fi = 0; fi < 16; fi++) {
    const fx = (fi + 0.5) * (W / 16);
    g.fillStyle = 'rgba(58, 22, 8, 0.52)';
    g.fillRect(fx - 2, 85, 4, 125);
    g.fillStyle = 'rgba(255, 220, 182, 0.32)';
    g.fillRect(fx + 2, 85, 2, 125);
    gB.fillStyle = '#363636';
    gB.fillRect(fx - 2, 85, 4, 125);
    gR.fillStyle = '#383838'; // crisp specular edge inside machined ogive flute without clipping
    gR.fillRect(fx - 2, 85, 4, 125);
  }

  // High-contrast Laser-Engraved Axial Markings on BOTH flanks (-X at u=0.75, +X at u=0.25)
  const drawAxialBulletEngraving = (ctx, fillMain, fillSub, rimCol) => {
    for (const [cx, rot] of [[256, Math.PI * 0.5], [768, -Math.PI * 0.5]]) {
      ctx.save();
      ctx.translate(cx, 505); // centered on v = 0.25..0.76 (y = 245..765), completely clear of tip taper & cannelure
      ctx.rotate(rot);
      ctx.scale(0.92, 0.80); // balanced circumferential:axial aspect on 1024x1024 copper bearing/ogive band
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Specular metallic rim highlight shifted 1.5px toward upper key light
      if (rimCol) {
        ctx.font = '900 44px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = rimCol;
        ctx.fillText('5.56 NATO · 62GR', 0, -24.5);
        ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText('ST-208 · FMJ', 0, 21.5);
      }

      // Primary dark oxidized laser-etch (#1c0902)
      ctx.font = '900 44px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = fillMain;
      ctx.fillText('5.56 NATO · 62GR', 0, -23);

      ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = fillSub;
      ctx.fillText('ST-208 · FMJ', 0, 23);
      ctx.restore();
    }
  };

  drawAxialBulletEngraving(g, '#1c0902', '#260d03', 'rgba(255, 216, 178, 0.92)');
  drawAxialBulletEngraving(gB, '#141414', '#1e1e1e', '#dcdcdc');
  drawAxialBulletEngraving(gR, '#b4b4b4', '#a4a4a4', '#262626');

  const mapTex = new THREE.CanvasTexture(cMap);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.wrapS = THREE.RepeatWrapping;
  mapTex.wrapT = THREE.ClampToEdgeWrapping;
  mapTex.anisotropy = 8;

  const bumpTex = new THREE.CanvasTexture(cBump);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.ClampToEdgeWrapping;
  bumpTex.anisotropy = 8;

  const roughTex = new THREE.CanvasTexture(cRough);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.ClampToEdgeWrapping;
  roughTex.anisotropy = 8;

  return { mapTex, bumpTex, roughTex };
}

function makeHeadstampTextures() {
  const hsCanvas = document.createElement('canvas');
  hsCanvas.width = 512; hsCanvas.height = 512;
  const hctx = hsCanvas.getContext('2d');

  const hsBump = document.createElement('canvas');
  hsBump.width = 512; hsBump.height = 512;
  const bctx = hsBump.getContext('2d');

  hctx.fillStyle = '#c89638';
  hctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, 512, 512);

  for (const [ctx, col, lw] of [[hctx, '#382006', 8], [bctx, '#282828', 8]]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(256, 256, 224, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(256, 256, 94, 0, Math.PI * 2); ctx.stroke();
  }

  for (const [ctx, col] of [[hctx, '#281504'], [bctx, '#1e1e1e']]) {
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 44px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText('SPEED-TAC', 256, 94);
    ctx.font = '900 40px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText('5.56 · ST · 26', 256, 418);
    ctx.font = '800 32px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText('NATO', 84, 256);
    ctx.fillText('208', 428, 256);
  }

  const mapTex = new THREE.CanvasTexture(hsCanvas);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = 8;
  const bumpTex = new THREE.CanvasTexture(hsBump);
  bumpTex.anisotropy = 8;
  return { mapTex, bumpTex };
}

export function createEngravedCartridgeAssets() {
  if (_cachedBallisticAssets) return _cachedBallisticAssets;

  const { case_, nose_ } = cartridgeGeometry();
  const { mapTex: brassMapTex, bumpTex: brassBumpTex } = makeSpunBrassTextures();
  const { mapTex: copperMapTex, bumpTex: copperBumpTex, roughTex: copperRoughTex } = makeEngravedCopperBulletTextures();
  const { mapTex: hsMapTex, bumpTex: hsBumpTex } = makeHeadstampTextures();

  const brassMat = new THREE.MeshStandardMaterial({
    map: brassMapTex,
    color: 0xd0a85e,
    roughness: 0.37,
    metalness: 0.86,
    emissive: 0x3a2304,
    emissiveIntensity: 0.03,
    bumpMap: brassBumpTex,
    bumpScale: 0.014,
    envMapIntensity: 1.22,
  });

  const copperMat = new THREE.MeshStandardMaterial({
    map: copperMapTex,
    color: 0xe4d2c2,
    roughness: 0.90,
    roughnessMap: copperRoughTex,
    metalness: 0.84,
    emissive: 0x2a1004,
    emissiveIntensity: 0.02,
    bumpMap: copperBumpTex,
    bumpScale: 0.026,
    envMapIntensity: 1.04,
  });

  const hsMat = new THREE.MeshStandardMaterial({
    map: hsMapTex,
    bumpMap: hsBumpTex,
    bumpScale: 0.016,
    roughness: 0.36,
    metalness: 0.86,
    envMapIntensity: 1.25,
  });

  const nickelMat = new THREE.MeshStandardMaterial({ color: 0xc2c8d0, roughness: 0.32, metalness: 0.92, envMapIntensity: 1.30 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.45, metalness: 0.72 });

  const primerGeo = new THREE.CylinderGeometry(R * 0.36, R * 0.36, 0.006, 24);
  primerGeo.rotateX(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(R * 0.36, 0.004, 8, 28);
  const hsDiscGeo = new THREE.CircleGeometry(R * 0.95, 32);

  _cachedBallisticAssets = {
    R,
    LEN,
    DX,
    DY,
    caseGeo: case_,
    noseGeo: nose_,
    primerGeo,
    ringGeo,
    hsDiscGeo,
    brassMat,
    copperMat,
    hsMat,
    nickelMat,
    ringMat,
    brassMapTex,
    brassBumpTex,
    copperMapTex,
    copperBumpTex,
    createCartridgeMesh() {
      const g = new THREE.Group();
      const cMesh = new THREE.Mesh(case_, brassMat);
      cMesh.name = 'Cartridge_BrassCase';
      const nMesh = new THREE.Mesh(nose_, copperMat);
      nMesh.name = 'Cartridge_EngravedCopperBullet';
      g.add(cMesh, nMesh);

      // Case head / stamped headstamp + primer face -Z (toward bolt face)
      const hsDisc = new THREE.Mesh(hsDiscGeo, hsMat);
      hsDisc.rotation.y = Math.PI;
      hsDisc.position.z = -LEN / 2 - 0.001;
      g.add(hsDisc);

      const pr = new THREE.Mesh(primerGeo, nickelMat);
      pr.position.z = -LEN / 2 - 0.003;
      g.add(pr);

      const rg = new THREE.Mesh(ringGeo, ringMat);
      rg.position.z = -LEN / 2 - 0.005;
      g.add(rg);
      return g;
    },
  };
  return _cachedBallisticAssets;
}

export function buildGiantMagazine() {
  const mag = new THREE.Group();
  const M = (o) => new THREE.MeshStandardMaterial(o);
  const assets = createEngravedCartridgeAssets();

  const frame = M({ color: 0x222427, roughness: 0.48, metalness: 0.62, envMapIntensity: 1.25 });
  const frameDark = M({ color: 0x16181a, roughness: 0.54, metalness: 0.58, envMapIntensity: 1.1 });
  // Optical smoked-clear polycarbonate cutaway panels
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xdadce0, roughness: 0.06, metalness: 0.04, clearcoat: 1.0,
    transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
  });
  const follower = M({ color: 0xe65c1c, roughness: 0.56, metalness: 0.04, emissive: 0x5c1f06, emissiveIntensity: 0.08 });
  const springM = M({ color: 0xc4c9cf, roughness: 0.22, metalness: 0.96, envMapIntensity: 1.75 });
  const leverTip = M({ color: 0x8f7440, roughness: 0.46, metalness: 0.52 });

  const Wd = 0.46, Hh = 0.6, Ln = 1.66, T = 0.022;
  const box = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    mag.add(m);
    return m;
  };

  // Floor plate, front wall (+Z projectile end), corner rails, top and bottom edge rails
  box(Wd + 0.06, 0.04, Ln + 0.06, 0, 0.02, 0, frameDark);
  box(Wd, Hh, T, 0, 0.04 + Hh / 2, Ln / 2 - T / 2, frame); // solid wall at +Z nose end; rear (-Z case-head end) is glass
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.035, Hh, 0.035, sx * (Wd / 2 - 0.0175), 0.04 + Hh / 2, sz * (Ln / 2 - 0.0175), frame);
  for (const sx of [-1, 1]) {
    box(0.03, 0.03, Ln, sx * (Wd / 2 - 0.015), 0.055, 0, frame);
    box(0.03, 0.03, Ln, sx * (Wd / 2 - 0.015), 0.04 + Hh - 0.015, 0, frame);
  }
  // Stamped external ribs
  for (const sx of [-1, 1]) for (const z of [-0.42, 0.0, 0.42]) box(0.012, Hh - 0.06, 0.03, sx * (Wd / 2 + 0.001), 0.04 + Hh / 2, z, frame);
  // Optical glass sides and rear (-Z headstamp window)
  for (const sx of [-1, 1]) box(0.008, Hh - 0.03, Ln - 0.07, sx * (Wd / 2 - 0.004), 0.04 + Hh / 2, 0, glass).renderOrder = 3;
  box(Wd - 0.07, Hh - 0.03, 0.008, 0, 0.04 + Hh / 2, -Ln / 2 + 0.004, glass).renderOrder = 3;

  // Feed lips curling over top round at rear (-Z) end, open at +Z nose end so rounds tip up toward M4 feed ramps
  for (const sx of [-1, 1]) {
    box(0.07, 0.018, Ln * 0.62, sx * (Wd / 2 - 0.04), 0.04 + Hh + 0.05, -0.24, frame);
    box(0.022, 0.075, Ln * 0.62, sx * (Wd / 2 - 0.011), 0.04 + Hh + 0.02, -0.24, frame);
  }

  // Staggered 5.56 NATO cartridges with engraved copper bullets pointing +Z and headstamp facing -Z
  const rounds = [];
  const topY = 0.04 + Hh + 0.045;
  for (let i = 0; i < 3; i++) {
    const g = assets.createCartridgeMesh();
    g.position.set((i % 2 === 0 ? 1 : -1) * DX, topY - i * DY, -0.02);
    mag.add(g);
    rounds.push(g);
  }
  const lowY = topY - 2 * DY - R;

  // Anti-tilt follower + helical magazine spring
  const fol = box(Wd - 0.09, 0.03, Ln - 0.12, 0, lowY - 0.03, 0, follower);
  fol.rotation.z = 0.16;
  box(Wd - 0.2, 0.05, 0.3, 0, lowY - 0.07, -0.2, follower);
  const turns = 3.2, sh = lowY - 0.13;
  class Coil extends THREE.Curve {
    getPoint(t, o = new THREE.Vector3()) {
      const a = t * Math.PI * 2 * turns;
      return o.set(Math.cos(a) * (Wd / 2 - 0.09), 0.05 + t * Math.max(0.05, sh), Math.sin(a) * (Ln / 2 - 0.2));
    }
  }
  mag.add(new THREE.Mesh(new THREE.TubeGeometry(new Coil(), 120, 0.014, 8, false), springM));

  // Seating actuator lever
  box(0.5, 0.03, 0.05, 0.47, 0.06, -0.92, frameDark);
  box(0.05, 0.03, 0.14, 0.24, 0.06, -0.87, frameDark);
  const handle = box(0.2, 0.04, 0.06, 0.66, 0.06, -0.98, leverTip);

  // Subtle warm interior fill lights so brass & copper engravings pop through glass
  const glow = new THREE.PointLight(0xffd28c, 0.48, 1.4, 1.6);
  glow.position.set(0, 0.04 + Hh * 0.55, 0.45);
  mag.add(glow);
  const glow2 = new THREE.PointLight(0xffd28c, 0.34, 1.4, 1.6);
  glow2.position.set(0, 0.04 + Hh * 0.55, -0.45);
  mag.add(glow2);

  mag.userData = { rounds, topY, R, brass: assets.brassMat, copper: assets.copperMat };
  return { mag, handle, rounds };
}
