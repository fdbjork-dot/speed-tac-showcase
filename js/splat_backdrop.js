// WebGL2 / WebGPU-Compatible Instanced 3D Gaussian Splatting Backdrop Engine
// Supports standard 32-byte `.splat` (SuperSplat / antimatter15 / Postshot / Spark)
// and binary/ASCII `.ply` 3D Gaussian Splat files, plus `?splat=<url>` runtime loading.

import * as THREE from '../vendor/three.module.js';

const SH_C0 = 0.28209479177387814;
const DEFAULT_SPLAT_URL = './assets/splats/sonoran_foothills.splat';

const TIME_OF_DAY_SPLAT_GRADING = {
  midday: {
    tint: [1.02, 1.00, 0.98],
    haze: [0.86, 0.83, 0.77],
    hazeMix: 0.08,
    opacity: 0.64,
  },
  dusk: {
    tint: [1.14, 0.89, 0.68],
    haze: [0.89, 0.75, 0.57],
    hazeMix: 0.14,
    opacity: 0.64,
  },
  dawn: {
    tint: [1.04, 0.87, 0.82],
    haze: [0.85, 0.71, 0.62],
    hazeMix: 0.16,
    opacity: 0.62,
  },
  overcast: {
    tint: [0.88, 0.90, 0.93],
    haze: [0.78, 0.78, 0.76],
    hazeMix: 0.20,
    opacity: 0.60,
  },
};

const SPLAT_VERTEX_SHADER = /* glsl */ `
  attribute vec2 aQuad;
  attribute vec3 aCenter;
  attribute vec3 aScale;
  attribute vec4 aQuat;
  attribute vec4 aColor;

  uniform vec2 uViewport;
  uniform float uMaxPixelRadius;
  uniform float uScaleMultiplier;
  uniform float uMaxWorldY;
  uniform vec3 uTint;
  uniform vec3 uHazeColor;
  uniform float uHazeMix;
  uniform float uGlobalOpacity;

  varying vec2 vQuad;
  varying vec4 vColor;

  mat3 quatToMat3(vec4 q) {
    // q = (qx, qy, qz, qw)
    float x = q.x, y = q.y, z = q.z, w = q.w;
    float x2 = x + x, y2 = y + y, z2 = z + z;
    float xx = x * x2, xy = x * y2, xz = x * z2;
    float yy = y * y2, yz = y * z2, zz = z * z2;
    float wx = w * x2, wy = w * y2, wz = w * z2;
    return mat3(
      1.0 - (yy + zz), xy + wz, xz - wy,
      xy - wz, 1.0 - (xx + zz), yz + wx,
      xz + wy, yz - wx, 1.0 - (xx + yy)
    );
  }

  void main() {
    vec4 worldPos = modelMatrix * vec4(aCenter, 1.0);
    float crestFade = smoothstep(uMaxWorldY, uMaxWorldY - 4.2, worldPos.y);
    vec4 viewPos = viewMatrix * worldPos;

    // Cull splats behind camera, inside the 0..146m shooting range corridor, or above sky/ridge crest
    bool insideRangeCorridor = (worldPos.z > -18.0 && worldPos.z < 146.0 && abs(worldPos.x) < 34.0);
    if (viewPos.z > -0.6 || insideRangeCorridor || aColor.a * crestFade < 0.012) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vQuad = vec2(0.0);
      vColor = vec4(0.0);
      return;
    }

    vec4 clipCenter = projectionMatrix * viewPos;
    float ndcX = clipCenter.x / max(0.0001, clipCenter.w);
    float ndcY = clipCenter.y / max(0.0001, clipCenter.w);
    if (abs(ndcX) > 1.42 || abs(ndcY) > 1.42) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vQuad = vec2(0.0);
      vColor = vec4(0.0);
      return;
    }

    // Build 3D covariance Sigma_3D = M * M^T where M = R(q) * diag(scale)
    mat3 R = quatToMat3(aQuat);
    vec3 s = max(vec3(0.015), aScale * uScaleMultiplier);
    mat3 M = mat3(R[0] * s.x, R[1] * s.y, R[2] * s.z);
    mat3 Sigma3D = M * transpose(M);

    // EWA perspective projection Jacobian J in pixel coordinates
    float fx = 0.5 * uViewport.x * projectionMatrix[0][0];
    float fy = 0.5 * uViewport.y * projectionMatrix[1][1];
    float tz = -viewPos.z;
    float invTz = 1.0 / tz;
    float invTz2 = invTz * invTz;

    // Clamp off-axis tangent to prevent extreme periphery Jacobian blowup
    float limX = 1.32 * (0.5 * uViewport.x) / max(1.0, fx);
    float limY = 1.32 * (0.5 * uViewport.y) / max(1.0, fy);
    float tx = clamp(viewPos.x * invTz, -limX, limX) * tz;
    float ty = clamp(viewPos.y * invTz, -limY, limY) * tz;

    // Note GLSL column-major constructor:
    // Row 0: (fx/tz,     0,   fx*tx/tz^2)  [since viewPos.z = -tz, d(x/-z)/dz = x/z^2]
    // Row 1: (  0,     fy/tz, fy*ty/tz^2)
    mat3 J = mat3(
      fx * invTz, 0.0, 0.0,
      0.0, fy * invTz, 0.0,
      fx * tx * invTz2, fy * ty * invTz2, 0.0
    );

    mat3 W = mat3(viewMatrix * modelMatrix);
    mat3 T = J * W;
    mat3 cov2D = T * Sigma3D * transpose(T);

    // Low-pass anti-aliasing filter (+0.3 px^2) per Zwicker / Kerbl 3DGS
    float a = cov2D[0][0] + 0.30;
    float b = cov2D[0][1];
    float c = cov2D[1][1] + 0.30;

    float mid = 0.5 * (a + c);
    float halfDiff = 0.5 * (a - c);
    float disc = sqrt(max(0.0004, halfDiff * halfDiff + b * b));
    float lambda1 = mid + disc;
    float lambda2 = max(0.08, mid - disc);

    vec2 axis1;
    if (abs(b) > 1e-4) {
      axis1 = normalize(vec2(b, lambda1 - a));
    } else {
      axis1 = (a >= c) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    }
    vec2 axis2 = vec2(-axis1.y, axis1.x);

    // Tight 2.15-sigma quad footprint maximizes crisp rock detail while cutting transparent overdraw 25x
    float r1 = min(uMaxPixelRadius, 2.15 * sqrt(lambda1));
    float r2 = min(uMaxPixelRadius, 2.15 * sqrt(lambda2));

    vec2 pixelOffset = axis1 * (aQuad.x * r1) + axis2 * (aQuad.y * r2);
    vec2 ndcOffset = (pixelOffset * 2.0) / max(vec2(1.0), uViewport);

    gl_Position = vec4(
      clipCenter.xy + ndcOffset * clipCenter.w,
      clipCenter.z,
      clipCenter.w
    );

    // Subtle aerial perspective by range distance
    float distFactor = smoothstep(85.0, 265.0, tz) * uHazeMix;
    // Convert sRGB vertex byte color to linear for Three.js OutputPass tone-mapping pipeline
    vec3 linRgb = pow(max(vec3(0.0), aColor.rgb), vec3(2.2));
    vec3 linHaze = pow(max(vec3(0.0), uHazeColor), vec3(2.2));
    vec3 graded = mix(linRgb * uTint, linHaze, distFactor);

    vQuad = aQuad;
    vColor = vec4(graded, clamp(aColor.a * uGlobalOpacity * crestFade, 0.0, 1.0));
  }
`;

const SPLAT_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vQuad;
  varying vec4 vColor;

  void main() {
    // vQuad spans [-1..1] corresponding to 2.15 sigma -> 0.5 * 2.15^2 = 2.31125
    float r2 = dot(vQuad, vQuad);
    if (r2 > 1.0) discard;

    float alpha = vColor.a * exp(-2.31125 * r2);
    if (alpha < 0.015) discard;

    gl_FragColor = vec4(vColor.rgb, alpha);
  }
`;

export function parseSplatBinary(arrayBuffer) {
  const byteLen = arrayBuffer?.byteLength || 0;
  const count = Math.floor(byteLen / 32);
  if (count <= 0) {
    return { count: 0, packedFloats: new Float32Array(0), packedRgba: new Uint32Array(0) };
  }

  const dv = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  const packedFloats = new Float32Array(count * 10);
  const packedRgbaBytes = new Uint8Array(count * 4);

  for (let i = 0; i < count; i++) {
    const bOff = i * 32;
    const fOff = i * 10;
    const cOff = i * 4;

    const x = dv.getFloat32(bOff + 0, true);
    const y = dv.getFloat32(bOff + 4, true);
    const z = dv.getFloat32(bOff + 8, true);

    const sx = Math.max(0.01, Math.min(48.0, Math.abs(dv.getFloat32(bOff + 12, true)) || 0.2));
    const sy = Math.max(0.01, Math.min(48.0, Math.abs(dv.getFloat32(bOff + 16, true)) || 0.2));
    const sz = Math.max(0.01, Math.min(48.0, Math.abs(dv.getFloat32(bOff + 20, true)) || 0.2));

    packedRgbaBytes[cOff + 0] = bytes[bOff + 24];
    packedRgbaBytes[cOff + 1] = bytes[bOff + 25];
    packedRgbaBytes[cOff + 2] = bytes[bOff + 26];
    packedRgbaBytes[cOff + 3] = bytes[bOff + 27];

    // Standard `.splat` stores rotation quaternion as (qw, qx, qy, qz) in bytes 28..31
    let qw = (bytes[bOff + 28] - 128.0) / 128.0;
    let qx = (bytes[bOff + 29] - 128.0) / 128.0;
    let qy = (bytes[bOff + 30] - 128.0) / 128.0;
    let qz = (bytes[bOff + 31] - 128.0) / 128.0;
    const qLen = Math.hypot(qx, qy, qz, qw) || 1.0;
    qx /= qLen;
    qy /= qLen;
    qz /= qLen;
    qw /= qLen;

    packedFloats[fOff + 0] = Number.isFinite(x) ? x : 0;
    packedFloats[fOff + 1] = Number.isFinite(y) ? y : 0;
    packedFloats[fOff + 2] = Number.isFinite(z) ? z : 0;
    packedFloats[fOff + 3] = sx;
    packedFloats[fOff + 4] = sy;
    packedFloats[fOff + 5] = sz;
    packedFloats[fOff + 6] = qx;
    packedFloats[fOff + 7] = qy;
    packedFloats[fOff + 8] = qz;
    packedFloats[fOff + 9] = qw;
  }

  return {
    count,
    packedFloats,
    packedRgba: new Uint32Array(packedRgbaBytes.buffer),
  };
}

export function parsePlyGaussianSplats(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  // Decode ASCII header up to "end_header\n"
  let headerEnd = -1;
  const maxHeaderScan = Math.min(bytes.length, 16384);
  let headerStr = '';
  for (let i = 0; i < maxHeaderScan; i++) {
    headerStr += String.fromCharCode(bytes[i]);
    if (headerStr.endsWith('end_header\n')) {
      headerEnd = i + 1;
      break;
    }
    if (headerStr.endsWith('end_header\r\n')) {
      headerEnd = i + 1;
      break;
    }
  }
  if (headerEnd < 0) {
    throw new Error('Invalid PLY header: missing end_header');
  }

  const lines = headerStr.split(/\r?\n/);
  let format = 'binary_little_endian';
  let vertexCount = 0;
  let inVertexElement = false;
  const props = [];
  const typeSize = {
    float: 4, float32: 4,
    double: 8, float64: 8,
    int: 4, int32: 4, uint: 4, uint32: 4,
    short: 2, int16: 2, ushort: 2, uint16: 2,
    char: 1, int8: 1, uchar: 1, uint8: 1,
  };

  let stride = 0;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('comment')) continue;
    const parts = line.split(/\s+/);
    if (parts[0] === 'format') {
      format = parts[1];
    } else if (parts[0] === 'element') {
      inVertexElement = parts[1] === 'vertex';
      if (inVertexElement) vertexCount = parseInt(parts[2], 10) || 0;
    } else if (parts[0] === 'property' && inVertexElement && parts[1] !== 'list') {
      const pType = parts[1];
      const pName = parts[2];
      const sz = typeSize[pType] || 4;
      props.push({ name: pName, type: pType, offset: stride, size: sz });
      stride += sz;
    }
  }

  if (vertexCount <= 0) {
    return { count: 0, packedFloats: new Float32Array(0), packedRgba: new Uint32Array(0) };
  }

  const propMap = new Map(props.map((p) => [p.name, p]));
  const packedFloats = new Float32Array(vertexCount * 10);
  const packedRgbaBytes = new Uint8Array(vertexCount * 4);

  if (format === 'ascii') {
    const bodyText = new TextDecoder().decode(bytes.subarray(headerEnd));
    const rows = bodyText.trim().split(/\r?\n/);
    const idxOf = (nm) => props.findIndex((p) => p.name === nm);
    const ix = idxOf('x'), iy = idxOf('y'), iz = idxOf('z');
    const is0 = idxOf('scale_0'), is1 = idxOf('scale_1'), is2 = idxOf('scale_2');
    const ir0 = idxOf('rot_0'), ir1 = idxOf('rot_1'), ir2 = idxOf('rot_2'), ir3 = idxOf('rot_3');
    const idc0 = idxOf('f_dc_0'), idc1 = idxOf('f_dc_1'), idc2 = idxOf('f_dc_2');
    const iRed = idxOf('red'), iGreen = idxOf('green'), iBlue = idxOf('blue');
    const iOp = idxOf('opacity');

    const n = Math.min(vertexCount, rows.length);
    for (let i = 0; i < n; i++) {
      const cols = rows[i].trim().split(/\s+/).map(Number);
      const fOff = i * 10;
      const cOff = i * 4;
      packedFloats[fOff + 0] = cols[ix] || 0;
      packedFloats[fOff + 1] = cols[iy] || 0;
      packedFloats[fOff + 2] = cols[iz] || 0;
      packedFloats[fOff + 3] = is0 >= 0 ? Math.min(48, Math.exp(cols[is0])) : 0.25;
      packedFloats[fOff + 4] = is1 >= 0 ? Math.min(48, Math.exp(cols[is1])) : 0.25;
      packedFloats[fOff + 5] = is2 >= 0 ? Math.min(48, Math.exp(cols[is2])) : 0.25;

      let qw = ir0 >= 0 ? cols[ir0] : 1;
      let qx = ir1 >= 0 ? cols[ir1] : 0;
      let qy = ir2 >= 0 ? cols[ir2] : 0;
      let qz = ir3 >= 0 ? cols[ir3] : 0;
      const ql = Math.hypot(qx, qy, qz, qw) || 1;
      packedFloats[fOff + 6] = qx / ql;
      packedFloats[fOff + 7] = qy / ql;
      packedFloats[fOff + 8] = qz / ql;
      packedFloats[fOff + 9] = qw / ql;

      const r = idc0 >= 0 ? THREE.MathUtils.clamp(0.5 + SH_C0 * cols[idc0], 0, 1) * 255 : (cols[iRed] ?? 200);
      const g = idc1 >= 0 ? THREE.MathUtils.clamp(0.5 + SH_C0 * cols[idc1], 0, 1) * 255 : (cols[iGreen] ?? 180);
      const b = idc2 >= 0 ? THREE.MathUtils.clamp(0.5 + SH_C0 * cols[idc2], 0, 1) * 255 : (cols[iBlue] ?? 150);
      const a = iOp >= 0 ? (1.0 / (1.0 + Math.exp(-cols[iOp]))) * 255 : 235;
      packedRgbaBytes[cOff + 0] = Math.round(r);
      packedRgbaBytes[cOff + 1] = Math.round(g);
      packedRgbaBytes[cOff + 2] = Math.round(b);
      packedRgbaBytes[cOff + 3] = Math.round(a);
    }
    return { count: n, packedFloats, packedRgba: new Uint32Array(packedRgbaBytes.buffer) };
  }

  const little = format !== 'binary_big_endian';
  const dv = new DataView(arrayBuffer, headerEnd);
  const readVal = (base, p) => {
    if (!p) return NaN;
    const off = base + p.offset;
    switch (p.type) {
      case 'float':
      case 'float32':
        return dv.getFloat32(off, little);
      case 'double':
      case 'float64':
        return dv.getFloat64(off, little);
      case 'uchar':
      case 'uint8':
        return dv.getUint8(off);
      case 'char':
      case 'int8':
        return dv.getInt8(off);
      case 'ushort':
      case 'uint16':
        return dv.getUint16(off, little);
      case 'short':
      case 'int16':
        return dv.getInt16(off, little);
      case 'uint':
      case 'uint32':
        return dv.getUint32(off, little);
      default:
        return dv.getInt32(off, little);
    }
  };

  const px = propMap.get('x'), py = propMap.get('y'), pz = propMap.get('z');
  const ps0 = propMap.get('scale_0'), ps1 = propMap.get('scale_1'), ps2 = propMap.get('scale_2');
  const pr0 = propMap.get('rot_0'), pr1 = propMap.get('rot_1'), pr2 = propMap.get('rot_2'), pr3 = propMap.get('rot_3');
  const pdc0 = propMap.get('f_dc_0'), pdc1 = propMap.get('f_dc_1'), pdc2 = propMap.get('f_dc_2');
  const pred = propMap.get('red'), pgreen = propMap.get('green'), pblue = propMap.get('blue');
  const pop = propMap.get('opacity');

  const maxAvail = Math.min(vertexCount, Math.floor((arrayBuffer.byteLength - headerEnd) / Math.max(1, stride)));
  for (let i = 0; i < maxAvail; i++) {
    const base = i * stride;
    const fOff = i * 10;
    const cOff = i * 4;

    packedFloats[fOff + 0] = readVal(base, px) || 0;
    packedFloats[fOff + 1] = readVal(base, py) || 0;
    packedFloats[fOff + 2] = readVal(base, pz) || 0;

    const s0 = ps0 ? Math.exp(THREE.MathUtils.clamp(readVal(base, ps0), -8, 3.8)) : 0.25;
    const s1 = ps1 ? Math.exp(THREE.MathUtils.clamp(readVal(base, ps1), -8, 3.8)) : 0.25;
    const s2 = ps2 ? Math.exp(THREE.MathUtils.clamp(readVal(base, ps2), -8, 3.8)) : 0.25;
    packedFloats[fOff + 3] = s0;
    packedFloats[fOff + 4] = s1;
    packedFloats[fOff + 5] = s2;

    let qw = pr0 ? readVal(base, pr0) : 1.0;
    let qx = pr1 ? readVal(base, pr1) : 0.0;
    let qy = pr2 ? readVal(base, pr2) : 0.0;
    let qz = pr3 ? readVal(base, pr3) : 0.0;
    const ql = Math.hypot(qx, qy, qz, qw) || 1.0;
    packedFloats[fOff + 6] = qx / ql;
    packedFloats[fOff + 7] = qy / ql;
    packedFloats[fOff + 8] = qz / ql;
    packedFloats[fOff + 9] = qw / ql;

    let r = 200, g = 175, b = 145;
    if (pdc0 && pdc1 && pdc2) {
      r = THREE.MathUtils.clamp(0.5 + SH_C0 * readVal(base, pdc0), 0, 1) * 255;
      g = THREE.MathUtils.clamp(0.5 + SH_C0 * readVal(base, pdc1), 0, 1) * 255;
      b = THREE.MathUtils.clamp(0.5 + SH_C0 * readVal(base, pdc2), 0, 1) * 255;
    } else if (pred && pgreen && pblue) {
      r = readVal(base, pred);
      g = readVal(base, pgreen);
      b = readVal(base, pblue);
      if (pred.type === 'float' || pred.type === 'float32') {
        r *= 255; g *= 255; b *= 255;
      }
    }
    const alpha = pop ? (1.0 / (1.0 + Math.exp(-THREE.MathUtils.clamp(readVal(base, pop), -12, 12)))) * 255 : 235;
    packedRgbaBytes[cOff + 0] = Math.round(THREE.MathUtils.clamp(r, 0, 255));
    packedRgbaBytes[cOff + 1] = Math.round(THREE.MathUtils.clamp(g, 0, 255));
    packedRgbaBytes[cOff + 2] = Math.round(THREE.MathUtils.clamp(b, 0, 255));
    packedRgbaBytes[cOff + 3] = Math.round(THREE.MathUtils.clamp(alpha, 0, 255));
  }

  return {
    count: maxAvail,
    packedFloats: maxAvail === vertexCount ? packedFloats : packedFloats.subarray(0, maxAvail * 10),
    packedRgba: new Uint32Array(packedRgbaBytes.buffer, 0, maxAvail),
  };
}

export class GaussianSplatBackdrop {
  constructor(renderer, options = {}) {
    this.renderer = renderer;
    this.group = new THREE.Group();
    this.group.name = 'SonoranDesert_GaussianSplatBackdrop';

    this.mesh = null;
    this.geometry = null;
    this.material = null;

    this.splatCount = 0;
    this.loaded = false;
    this.sourceUrl = '';
    this.sourceFormat = 'none';
    this.lightPreset = options.lightPreset || 'midday';

    // Raw unsorted CPU buffers for fast 16-bit counting depth sort
    this._rawFloats = null;
    this._rawRgba = null;
    this._sortedFloats = null;
    this._sortedRgba = null;
    this._interleavedFloatBuffer = null;
    this._colorAttr = null;
    this._depthKeys = null;
    this._bucketCounts = new Uint32Array(65536);
    this._bucketOffsets = new Uint32Array(65536);

    this._lastSortPos = new THREE.Vector3(1e9, 1e9, 1e9);
    this._lastSortDir = new THREE.Vector3(0, 0, 1);
    this._tmpDir = new THREE.Vector3();
    this._tmpDrawBuf = new THREE.Vector2(1440, 900);
    this._invModelMat = new THREE.Matrix4();
    this._localCamPos = new THREE.Vector3();
    this._localCamDir = new THREE.Vector3();

    this._initMaterial();
  }

  _initMaterial() {
    let isSoftwareGl = false;
    try {
      const gl = this.renderer?.getContext?.();
      const dbgExt = gl?.getExtension?.('WEBGL_debug_renderer_info');
      const rName = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || '') : '';
      isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rName);
    } catch (_) {}
    this._isSoftwareGl = isSoftwareGl;

    const grade = TIME_OF_DAY_SPLAT_GRADING[this.lightPreset] || TIME_OF_DAY_SPLAT_GRADING.midday;
    this.material = new THREE.ShaderMaterial({
      name: 'GaussianSplatEwaMaterial',
      uniforms: {
        uViewport: { value: new THREE.Vector2(1440, 900) },
        uMaxPixelRadius: { value: isSoftwareGl ? 18.0 : 24.0 },
        uScaleMultiplier: { value: isSoftwareGl ? 0.96 : 1.04 },
        uMaxWorldY: { value: 6.4 },
        uTint: { value: new THREE.Color(...grade.tint) },
        uHazeColor: { value: new THREE.Color(...grade.haze) },
        uHazeMix: { value: grade.hazeMix },
        uGlobalOpacity: { value: grade.opacity },
      },
      vertexShader: SPLAT_VERTEX_SHADER,
      fragmentShader: SPLAT_FRAGMENT_SHADER,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    });
  }

  resolveInitialUrl() {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const customSplat = params.get('splat');
      if (customSplat && customSplat.trim().length > 0) {
        return customSplat.trim();
      }
    }
    return DEFAULT_SPLAT_URL;
  }

  async loadDefaultOrQuerySplat() {
    const url = this.resolveInitialUrl();
    const isCustom = url !== DEFAULT_SPLAT_URL;
    try {
      return await this.loadFromUrl(url, { isCustomScene: isCustom });
    } catch (err) {
      if (isCustom) {
        console.warn('[GaussianSplatBackdrop] Custom ?splat= failed, falling back to Sonoran Foothills:', err);
        return this.loadFromUrl(DEFAULT_SPLAT_URL, { isCustomScene: false });
      }
      console.warn('[GaussianSplatBackdrop] Splat load warning:', err);
      return false;
    }
  }

  async loadFromUrl(url, opts = {}) {
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} loading ${url}`);
    }
    const buf = await resp.arrayBuffer();
    const cleanUrl = url.split('?')[0].toLowerCase();
    const fmtHint = cleanUrl.endsWith('.ply') ? 'ply' : 'splat';
    return this.loadFromBuffer(buf, fmtHint, { ...opts, sourceUrl: url });
  }

  loadFromBuffer(arrayBuffer, formatHint = 'auto', opts = {}) {
    const headBytes = new Uint8Array(arrayBuffer, 0, Math.min(4, arrayBuffer.byteLength));
    const isPly = (
      formatHint === 'ply' ||
      (headBytes.length >= 3 && headBytes[0] === 0x70 && headBytes[1] === 0x6c && headBytes[2] === 0x79)
    );

    const parsed = isPly ? parsePlyGaussianSplats(arrayBuffer) : parseSplatBinary(arrayBuffer);
    if (!parsed || parsed.count <= 0) {
      return false;
    }

    this.splatCount = parsed.count;
    this.sourceUrl = opts.sourceUrl || 'memory://splat';
    this.sourceFormat = isPly ? 'ply' : 'splat';
    this.loaded = true;
    if (this.material?.uniforms?.uMaxWorldY) {
      this.material.uniforms.uMaxWorldY.value = opts.isCustomScene ? 9999.0 : 5.2;
    }

    this._rawFloats = parsed.packedFloats;
    this._rawRgba = parsed.packedRgba;
    this._sortedFloats = new Float32Array(parsed.packedFloats);
    this._sortedRgba = new Uint32Array(parsed.packedRgba);
    this._depthKeys = new Uint16Array(parsed.count);

    this._rebuildInstancedMesh(opts);
    this._lastSortPos.set(1e9, 1e9, 1e9);
    return true;
  }

  _rebuildInstancedMesh(opts = {}) {
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.geometry?.dispose();
      this.mesh = null;
    }

    const instGeo = new THREE.InstancedBufferGeometry();
    const quadVerts = new Float32Array([
      -1, -1, 0,
       1, -1, 0,
       1,  1, 0,
      -1,  1, 0,
    ]);
    const quad2D = new Float32Array([
      -1, -1,
       1, -1,
       1,  1,
      -1,  1,
    ]);
    instGeo.setAttribute('position', new THREE.BufferAttribute(quadVerts, 3));
    instGeo.setAttribute('aQuad', new THREE.BufferAttribute(quad2D, 2));
    instGeo.setIndex([0, 1, 2, 0, 2, 3]);

    const ib = new THREE.InstancedInterleavedBuffer(this._sortedFloats, 10, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    instGeo.setAttribute('aCenter', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    instGeo.setAttribute('aScale', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    instGeo.setAttribute('aQuat', new THREE.InterleavedBufferAttribute(ib, 4, 6));

    const colBytes = new Uint8Array(this._sortedRgba.buffer, this._sortedRgba.byteOffset, this.splatCount * 4);
    const colAttr = new THREE.InstancedBufferAttribute(colBytes, 4, true, 1);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    instGeo.setAttribute('aColor', colAttr);

    instGeo.instanceCount = this._isSoftwareGl ? Math.min(this.splatCount, 4000) : this.splatCount;
    instGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 10, 20), 420);

    const mesh = new THREE.Mesh(instGeo, this.material);
    mesh.name = 'SonoranFoothills_GaussianSplats';
    mesh.frustumCulled = false;
    mesh.renderOrder = -1; // Renders cleanly over sky/zenith dome and behind foreground PBR range props
    mesh.userData.splatCount = this.splatCount;
    mesh.userData.splatFormat = this.sourceFormat;

    if (opts.position) mesh.position.set(...opts.position);
    if (opts.scale) mesh.scale.setScalar(opts.scale);

    this.geometry = instGeo;
    this._interleavedFloatBuffer = ib;
    this._colorAttr = colAttr;
    this.mesh = mesh;
    this.group.add(mesh);
    this.group.userData.splatCount = this.splatCount;
  }

  setLightPreset(presetId) {
    const key = String(presetId || 'midday').toLowerCase();
    const grade = TIME_OF_DAY_SPLAT_GRADING[key] || TIME_OF_DAY_SPLAT_GRADING.midday;
    this.lightPreset = key;
    if (this.material?.uniforms) {
      this.material.uniforms.uTint.value.setRGB(grade.tint[0], grade.tint[1], grade.tint[2]);
      this.material.uniforms.uHazeColor.value.setRGB(grade.haze[0], grade.haze[1], grade.haze[2]);
      this.material.uniforms.uHazeMix.value = grade.hazeMix;
      this.material.uniforms.uGlobalOpacity.value = grade.opacity;
    }
  }

  _sortBackToFront(camera) {
    const n = this.splatCount;
    if (!this.loaded || n <= 1 || !this.mesh || !camera) return;

    this.mesh.updateMatrixWorld();
    this._invModelMat.copy(this.mesh.matrixWorld).invert();
    this._localCamPos.copy(camera.position).applyMatrix4(this._invModelMat);
    camera.getWorldDirection(this._tmpDir);
    this._localCamDir.copy(this._tmpDir).transformDirection(this._invModelMat).normalize();

    const cx = this._localCamPos.x;
    const cy = this._localCamPos.y;
    const cz = this._localCamPos.z;
    const dx = this._localCamDir.x;
    const dy = this._localCamDir.y;
    const dz = this._localCamDir.z;

    const rawF = this._rawFloats;
    const rawC = this._rawRgba;
    const keys = this._depthKeys;
    const counts = this._bucketCounts;
    const offsets = this._bucketOffsets;
    counts.fill(0);

    // Pass 1: find min/max view-depth along camera forward ray
    let minD = Infinity;
    let maxD = -Infinity;
    for (let i = 0; i < n; i++) {
      const f = i * 10;
      const d = (rawF[f] - cx) * dx + (rawF[f + 1] - cy) * dy + (rawF[f + 2] - cz) * dz;
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
    }

    const span = Math.max(0.001, maxD - minD);
    const invSpan = 65535.0 / span;

    // Pass 2: quantize FAR -> NEAR (`maxD` maps to bucket 0 so back-to-front renders first!)
    for (let i = 0; i < n; i++) {
      const f = i * 10;
      const d = (rawF[f] - cx) * dx + (rawF[f + 1] - cy) * dy + (rawF[f + 2] - cz) * dz;
      const bucket = Math.max(0, Math.min(65535, ((maxD - d) * invSpan) | 0));
      keys[i] = bucket;
      counts[bucket]++;
    }

    let running = 0;
    for (let b = 0; b < 65536; b++) {
      offsets[b] = running;
      running += counts[b];
    }

    // Pass 3: scatter packed splats into GPU buffers back-to-front
    const outF = this._sortedFloats;
    const outC = this._sortedRgba;
    for (let i = 0; i < n; i++) {
      const dst = offsets[keys[i]]++;
      const sOff = i * 10;
      const dOff = dst * 10;
      outF[dOff + 0] = rawF[sOff + 0];
      outF[dOff + 1] = rawF[sOff + 1];
      outF[dOff + 2] = rawF[sOff + 2];
      outF[dOff + 3] = rawF[sOff + 3];
      outF[dOff + 4] = rawF[sOff + 4];
      outF[dOff + 5] = rawF[sOff + 5];
      outF[dOff + 6] = rawF[sOff + 6];
      outF[dOff + 7] = rawF[sOff + 7];
      outF[dOff + 8] = rawF[sOff + 8];
      outF[dOff + 9] = rawF[sOff + 9];
      outC[dst] = rawC[i];
    }

    this._interleavedFloatBuffer.needsUpdate = true;
    this._colorAttr.needsUpdate = true;
  }

  update(camera) {
    if (!this.loaded || !this.mesh || !this.group.visible || !camera) return;

    if (this.renderer) {
      this.renderer.getDrawingBufferSize(this._tmpDrawBuf);
      if (this._tmpDrawBuf.x > 0 && this._tmpDrawBuf.y > 0) {
        this.material.uniforms.uViewport.value.copy(this._tmpDrawBuf);
      }
    }

    camera.getWorldDirection(this._tmpDir);
    const movedSq = camera.position.distanceToSquared(this._lastSortPos);
    const rotDot = this._tmpDir.dot(this._lastSortDir);
    if (movedSq > 0.16 || rotDot < 0.9985) {
      this._lastSortPos.copy(camera.position);
      this._lastSortDir.copy(this._tmpDir);
      this._sortBackToFront(camera);
    }
  }

  getStats() {
    return {
      loaded: this.loaded,
      splatCount: this.splatCount,
      sourceUrl: this.sourceUrl,
      sourceFormat: this.sourceFormat,
      lightPreset: this.lightPreset,
      visible: Boolean(this.group.visible),
    };
  }
}

export function registerSpeedTacSplatBackdrop(instance) {
  if (typeof window === 'undefined' || !instance) return null;
  const api = {
    instance,
    get splatCount() { return instance.splatCount; },
    get loaded() { return instance.loaded; },
    getStats: () => instance.getStats(),
    loadFromUrl: (url, opts = {}) => instance.loadFromUrl(url, opts),
    loadFromBuffer: (buf, fmt = 'auto', opts = {}) => instance.loadFromBuffer(buf, fmt, opts),
    setLightPreset: (preset) => instance.setLightPreset(preset),
  };
  window.SpeedTacSplatBackdrop = api;
  window.SpeedTacSplat = api;
  return api;
}
