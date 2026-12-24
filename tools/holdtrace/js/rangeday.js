// Holdtrace: range day. Off the bus, eyes and ears, thumb your rounds in, walk through the grass to Lane 7 and
// get down behind the rifle. Practice only and picture only: it scores nothing, changes nothing the engine
// knows, and every beat can be skipped. If the 3D cannot load it steps aside and the lane opens as always.
import { loadModel } from './fpmodel.js';
import { LIGHT } from './fpv.js';
export const ROUNDS = 10;
// The safety brief: what the plate says, its small line, what you hear. The same rules the lane holds you to.
export const RULES = [
  ['MUZZLE DOWNRANGE', 'ALWAYS', 'Muzzle downrange. Always.'],
  ['FINGER OFF', 'UNTIL YOU ARE ON TARGET', 'Finger off the trigger until you are on target.'],
  ['ONLY YOUR LANE', 'YOURS IS SEVEN', 'Fire only on your lane. Yours is seven.'],
  ['CEASE FIRE', 'MEANS STOP', 'Cease fire means stop. Right then.'],
];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (u) => u * u * (3 - 2 * u), mix = (a, b, u) => a + (b - a) * u;

// Pushing one round past the feed lips. Pure: no DOM. The spring is stiffer the fuller the magazine, so the
// same thumb travel moves the stack less and the last rounds take a longer, harder push.
export function createMagFeel(total = ROUNDS) {
  let n = 0, px = 0;
  const need = () => 46 + 7 * n;
  return {
    get n() { return n; }, get full() { return n >= total; }, get need() { return need(); },
    // 0..1: how far the round has gone down. Slow at first, then it slips under the lips.
    get depth() { return Math.pow(clamp(px / need()), 1 + n * 0.07); },
    push(dy) { if (n >= total || !Number.isFinite(dy)) return false; px = Math.max(0, px + dy); if (px < need()) return false; px = 0; n++; return true; },
    release() { const was = px; px = 0; return was > need() * 0.25; },
  };
}

export function createRangeDay({ host, base, plates, audio, buzz, maxDt = 0.05 }) {
  const el = document.createElement('div'); el.id = 'rangeday'; el.hidden = true;
  el.innerHTML = `<canvas id="rdView"></canvas><div id="rdShade"></div><div id="rdDoor" aria-hidden="true"><i></i><i></i></div>
    <div id="rdTop"><div><span id="rdKick">Range day</span><b id="rdSay" aria-live="polite"></b></div><button id="rdSkip">Skip to my lane</button></div>
    <button class="rdPin" data-pin="muffs" hidden>Ear muffs</button><button class="rdPin" data-pin="glasses" hidden>Glasses</button>
    <div id="rdMag" hidden><canvas></canvas><div><b id="rdCount"></b><button id="rdRest">Load the rest for me</button></div></div>
    <button id="rdGo" hidden></button><button id="rdPass" hidden>Skip the brief</button>`;
  host.append(el);
  const $ = (id) => el.querySelector(id), cv = $('#rdView'), say = (t, k) => { $('#rdSay').textContent = t; if (k) $('#rdKick').textContent = k; };
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let T, r, scene, cam, w = {}, loading = null, raf = 0, last = 0, live = false, run = 0, time = 0, wind = 5, theme = 'midday', shotAt = 4, slow = 0, seen = 0, pr = 1, still = false, only = 0;
  const eye = { x: 0, y: 1.7, z: 14, yaw: 0, pitch: 0 }, look = { yaw: 0, pitch: 0, id: null, x: 0, y: 0 }, tasks = new Set(), bob = { s: 0, y: 0, x: 0, side: 0 };

  // ---------------------------------------------------------------- the place
  const rnd = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const tex = (W, H, f, rep) => { const c = document.createElement('canvas'); c.width = W; c.height = H; f(c.getContext('2d'), W, H); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = T.MirroredRepeatWrapping; return t; };
  const mat = (o) => new T.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
  const box = (p, m, x, y, z, a, b, c) => { const q = new T.Mesh(new T.BoxGeometry(a, b, c), m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; p.add(q); return q; };
  function load() { return loading ||= (async () => {
    T = await import('../../../vendor/three.module.js');
    r = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); r.toneMapping = T.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; pr = Math.min(2, devicePixelRatio || 1);
    scene = new T.Scene(); cam = new T.PerspectiveCamera(62, 1, 0.06, 420); cam.rotation.order = 'YXZ';
    const [yard, rifle, people, plants] = await Promise.all([loadModel(T, base, 'yard'), loadModel(T, base, 'rifle'), loadModel(T, base, 'people').catch(() => null), loadModel(T, base, 'plants').catch(() => null)]); build(yard, rifle); board(); if (people) crowd(people); if (plants) desert(plants);
  })(); }
  function put(name, x, y, z, ry = 0, s = 1, p = scene) { const o = w.yard.getObjectByName(name).clone(); o.position.set(x, y, z); o.rotation.y = ry; o.scale.multiplyScalar(s); o.traverse((q) => { if (q.isMesh) q.castShadow = q.receiveShadow = true; }); p.add(o); return o; }
  function sign(text, x, z, W = 0.5, H = 0.5, y = 0.95, sub = '') {
    const g = new T.Group(); g.position.set(x, 0, z); scene.add(g); box(g, w.wood, 0, y / 2, 0, 0.07, y, 0.07);
    box(g, [w.wood, w.wood, w.wood, w.wood, mat({ map: tex(256, Math.round(256 * H / W), (c, a, b) => { c.fillStyle = '#e9e2cd'; c.fillRect(0, 0, a, b); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(90,66,40,${rnd() * 0.16})`; c.fillRect(rnd() * a, rnd() * b, 1 + rnd() * 18, 1 + rnd() * 2); }
      c.strokeStyle = '#2a261f'; c.lineWidth = 7; c.strokeRect(9, 9, a - 18, b - 18); c.fillStyle = '#26221b'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${sub ? b * 0.36 : b * 0.72}px "Barlow Condensed",sans-serif`; c.fillText(text, a / 2, sub ? b * 0.38 : b * 0.54); if (sub) { c.font = `700 ${b * 0.17}px "Barlow Condensed",sans-serif`; c.fillText(sub, a / 2, b * 0.72); } }) }), w.wood], 0, y + H / 2 - 0.05, 0.05, W, H, 0.04); return g; }

  function build(yard, rifle) {
    w.yard = yard; w.wood = mat({ color: '#7b6243' }); w.steel = mat({ color: '#4c524f', roughness: 0.6, metalness: 0.5 });
    w.sun = new T.DirectionalLight('#fff', 3); w.sun.castShadow = true; w.sun.shadow.mapSize.set(1024, 1024); Object.assign(w.sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 }); w.sun.shadow.bias = -0.0006; w.sun.shadow.normalBias = 0.03; w.hemi = new T.HemisphereLight('#cde', '#a86', 1.5); scene.add(w.sun, w.sun.target, w.hemi);
    scene.fog = new T.Fog('#b9a88c', 30, 190);
    // Behind everything, the same photograph you shoot into, bent around you, with its own sky above.
    w.sky = new T.Mesh(new T.CylinderGeometry(200, 200, 146, 48, 1, true), new T.MeshBasicMaterial({ side: T.BackSide, toneMapped: false, fog: false, transparent: true, depthWrite: false })); w.sky.renderOrder = -2; w.dome = new T.Mesh(new T.SphereGeometry(260, 24, 12), new T.MeshBasicMaterial({ side: T.BackSide, toneMapped: false, fog: false })); w.dome.renderOrder = -3; scene.add(w.dome, w.sky);
    w.ground = new T.Mesh(new T.PlaneGeometry(400, 400), mat({ roughness: 1 })); w.ground.rotation.x = -Math.PI / 2; w.ground.receiveShadow = true; scene.add(w.ground);
    w.ground.material.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xy;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vG; float gh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= .70 + .34 * gn(vG * .23) + .22 * gn(vG * .9 + 7.) + .10 * gn(vG * 5.);'); };
    w.path = new T.CatmullRomCurve3([[1.6, 1.2], [1.1, -3], [-0.6, -10], [-2.6, -18], [0.8, -27], [1.7, -35], [0, -42.4]].map(([x, z]) => new T.Vector3(x, 0, z))); w.len = w.path.getLength();
    { const P = [], U = [], I = [], N = 90; for (let i = 0; i <= N; i++) { const a = w.path.getPointAt(i / N), t = w.path.getTangentAt(i / N), b = 0.75 + 0.12 * Math.sin(i * 0.7); P.push(a.x - t.z * b, 0.012, a.z + t.x * b, a.x + t.z * b, 0.012, a.z - t.x * b); U.push(0, i * 0.35, 1, i * 0.35); if (i < N) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
      w.track = new T.Mesh(g, mat({ transparent: true, depthWrite: false, side: T.DoubleSide, roughness: 1, map: tex(128, 256, (c, a, b) => { const q = c.createLinearGradient(0, 0, a, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.3, 'rgba(255,255,255,.75)'); q.addColorStop(0.7, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, a, b); c.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${rnd() < 0.6 ? '60,45,30' : '255,240,215'},${rnd() * 0.22})`; c.beginPath(); c.arc(rnd() * a, rnd() * b, rnd() * 2.4, 0, 7); c.fill(); } for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(50,38,26,.26)'; c.beginPath(); c.ellipse(a * (i % 2 ? 0.4 : 0.6), b * (i + 0.5) / 5, 6, 15, 0, 0, 7); c.fill(); } }, true) })); w.track.receiveShadow = true; scene.add(w.track); }
    // The yard.
    w.truck = put('truck', -2.5, 0, 3); w.truck.traverse((q) => { if (q.isMesh) { q.material = q.material.clone(); q.material.color.multiply(new T.Color(0.56, 0.47, 0.34)); } });
    w.yard.getObjectByName('heap').traverse((q) => { if (q.isMesh) q.material.color.setRGB(2.5, 2.05, 1.55); }); w.muffs = put('muffs', -2.68, 0.845, 5.80, 0.5, 1.15); w.glasses = put('glasses', -2.24, 0.845, 5.88, 0.35, 1.45); put('gloves', -1.72, 0.845, 5.66, 0.4); put('toolbox', -3.3, 0.845, 5.6, 0.2);
    put('cooler', -0.75, 0, 6.1, 0.5); put('cabin', 9.4, 0, 1.5, -1.2); put('tower', -9.5, 0, -2, 0.6); put('barrier', -7, 0, 8.6, 0.3); put('barrier', 6.2, 0, 8.8, -0.25); for (const [x, z] of [[-1.2, 0.2], [4.3, -1.2], [-0.4, -2.2]]) put('cone', x, 0, z, x);
    put('chest', 2.5, 0, 0.1, 0.05); put('toolbox', 2.86, 0.65, 0.02, 0.2, 0.9); for (const [x, z, s] of [[-0.4, 8, 1.4], [3.6, 4, 1.2], [-4.6, 7.6, 1.5], [1.6, -3.4, 1.1]]) put('stones', x, 0, z, x, s);
    sign('RANGE', 4.7, -4.2, 1.2, 0.62, 1.15, 'EYES AND EARS ON');
    // Range control: a deck on four legs, a roof, and the red flag that means live fire.
    { const t = w.tower = new T.Group(); t.position.set(12.5, 0, -39); scene.add(t); for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) box(t, w.wood, x, 3.1, z, 0.18, 6.2, 0.18); box(t, w.wood, 0, 3.4, 0, 3.5, 0.16, 3.5); for (const a of [-1.65, 1.65]) { box(t, w.wood, 0, 4.4, a, 3.4, 0.09, 0.07); box(t, w.wood, a, 4.4, 0, 0.07, 0.09, 3.4); box(t, w.wood, 0, 3.95, a, 3.4, 0.5, 0.04); } box(t, w.steel, 0, 6.3, 0, 4.3, 0.12, 4.3); box(t, w.steel, 2.05, 5, -1.9, 0.07, 7.4, 0.07); for (let i = 0; i < 9; i++) box(t, w.wood, -1.95, 0.35 + i * 0.37, 0.2, 0.05, 0.05, 0.6);
      w.flag = new T.Mesh(new T.PlaneGeometry(1.7, 1, 12, 5), mat({ color: '#c22f22', side: T.DoubleSide })); w.flag.position.set(2.05, 8.1, -1.9); w.flag.userData.p = w.flag.geometry.attributes.position.array.slice(); t.add(w.flag); }
    // The line: seven is yours.
    for (let l = 4; l <= 10; l++) { const x = (l - 7) * 4.4; sign(String(l), x + 1.5, -43.6, 0.46, 0.46, 0.55); const m = new T.Mesh(new T.PlaneGeometry(0.85, 2), mat({ color: l === 7 ? '#4d5440' : '#565a47' })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, -43.1); m.receiveShadow = true; scene.add(m); put('bags2', x, 0, -44.55, Math.PI / 2, 0.95); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) box(scene, mat({ color: i % 2 ? '#d8d2c4' : '#b8382a' }), s * 16, 0.15 + i * 0.3, -47, 0.09, 0.3, 0.09);
    w.rifle = rifle; rifle.traverse((q) => { if (q.isMesh) q.castShadow = true; }); rifle.rotation.y = Math.PI; rifle.position.set(0, 0.36, -43.95); scene.add(rifle);
    // Downrange: berms with a green target up on each.
    { const s = new T.Shape(); s.moveTo(-0.25, 0); s.lineTo(-0.25, 0.62); s.quadraticCurveTo(-0.22, 0.74, -0.1, 0.77); s.quadraticCurveTo(-0.13, 1.02, 0, 1.03); s.quadraticCurveTo(0.13, 1.02, 0.1, 0.77); s.quadraticCurveTo(0.22, 0.74, 0.25, 0.62); s.lineTo(0.25, 0); const g = new T.ShapeGeometry(s), m = mat({ color: '#4b5a34' });
      for (const [x, z, k] of [[-3, -70, 1], [5, -76, 1], [-9, -92, 1.4], [9, -100, 1.4], [0, -118, 1.7], [-16, -124, 1.8], [18, -128, 1.8]]) { put('heap', x, -0.05, z, x, 1.5 * k); const t = new T.Mesh(g, m); t.position.set(x, 0.55 * k, z - 1.2); t.scale.setScalar(1.1); scene.add(t); } }
    grass();
  }
  // The rules board: four plates on spindles in an open frame. Each starts with its number out and spins round to the rule.
  function board() {
    const g = w.board = new T.Group(); g.position.set(1.6, 0, 7.5); g.rotation.y = -0.25; scene.add(g); w.plates = [];
    for (const x of [-0.63, 0.63]) box(g, w.wood, x, 1.12, 0, 0.075, 2.24, 0.075); box(g, w.wood, 0, 2.2, 0, 1.42, 0.07, 0.09); box(g, w.wood, 0, 0.72, 0, 1.2, 0.06, 0.06);
    for (const x of [-0.63, 0.63]) put('bags2', x, 0, 0.02, 0, 0.42, g);
    const paint = (bg, f) => mat({ roughness: 0.75, map: tex(640, 192, (c, W, H) => { c.fillStyle = bg; c.fillRect(0, 0, W, H); for (let i = 0; i < 420; i++) { c.fillStyle = `rgba(70,52,34,${rnd() * 0.13})`; c.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 26, 1 + rnd() * 2); } c.textAlign = 'center'; c.textBaseline = 'middle'; f(c, W, H); for (const x of [22, W - 22]) { c.fillStyle = 'rgba(40,32,24,.75)'; c.beginPath(); c.arc(x, H / 2, 7, 0, 7); c.fill(); } }) });
    RULES.forEach(([a, b], i) => { const p = new T.Group(), stop = i === 3; p.position.set(0, 1.96 - i * 0.345, 0); g.add(p);
      const front = paint(stop ? '#b63324' : '#ece4cd', (c, W, H) => { c.fillStyle = stop ? '#fff3dc' : '#231f18'; let s = 100; do { c.font = `800 ${s}px "Barlow Condensed",sans-serif`; s -= 2; } while (c.measureText(a).width > W - 84); c.fillText(a, W / 2, H * 0.40); c.font = '700 42px "Barlow Condensed",sans-serif'; c.fillText(b, W / 2, H * 0.80); });
      const back = paint('#4d5a44', (c, W, H) => { c.translate(W / 2, H / 2); c.rotate(Math.PI); c.fillStyle = 'rgba(240,232,208,.82)'; c.font = '800 132px "Barlow Condensed",sans-serif'; c.fillText(String(i + 1), 0, 8); c.setTransform(1, 0, 0, 1, 0, 0); });
      for (const m of [front, back]) { m.emissiveMap = m.map; m.emissive.set('#fff'); m.emissiveIntensity = 0.30; }   // the sun is behind the board: pale dirt throws light back at it
      box(p, [w.steel, w.steel, w.steel, w.steel, front, back], 0, 0, 0, 1.13, 0.318, 0.016); w.plates.push(p); });
  }
  // The desert along the trail: creosote and brittlebush among the grass, saguaros farther out, and tumbleweed the wind is
  // moving. One draw per part, however many stand there. Nothing grows on the trail, in the lot or in front of the line.
  function desert(plants) {
    plants.updateMatrixWorld(true); const pts = Array.from({ length: 60 }, (_, i) => w.path.getPointAt(i / 59)), off = (x, z) => { let d = 99; for (const q of pts) d = Math.min(d, Math.hypot(q.x - x, q.z - z)); return d; }, o = new T.Object3D(), c = new T.Color();
    const plantAt = (name, list) => plants.getObjectByName('plant_' + name).traverse((q) => { if (!q.isMesh) return; const m = q.material; m.metalness = 0; m.roughness = 1; if (m.transparent) { m.transparent = false; m.depthWrite = true; m.alphaTest = 0.28; m.side = T.DoubleSide; }
      if (m.map && !m.emissiveMap) { m.emissiveMap = m.map; m.emissive.set('#fff'); m.emissiveIntensity = m.alphaTest ? 0.55 : 0.18; }   // sun through thin leaves
      const im = new T.InstancedMesh(q.geometry, m, list.length); list.forEach(([x, z, s, r, v], i) => { o.position.set(x, -0.03, z); o.rotation.set(0, r, 0); o.scale.set(s, s * (0.9 + v * 0.25), s); o.updateMatrix(); im.setMatrixAt(i, o.matrix.clone().multiply(q.matrixWorld)); im.setColorAt(i, c.setHSL(0.11, 0.12, 0.62 + v * 0.3)); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); (w.flora ||= []).push(im); });
    const grow = (n, near, far, smin, smax, zmax = -4) => { const out = []; for (let i = 0; i < n * 60 && out.length < n; i++) { const z = zmax - rnd() * 36, side = rnd() < 0.5 ? -1 : 1, x = side * rnd() * 24, d = off(x, z); if (d < near || d > far || z < -39.5 && Math.abs(x) < 20 || x > 9 && z < -35 || out.some((q) => Math.hypot(q[0] - x, q[1] - z) < 1.8)) continue; out.push([x, z, mix(smin, smax, rnd()), rnd() * 6.28, rnd()]); } return out; };
    plantAt('creosote_bush', [...grow(16, 2.1, 12, 0.85, 1.35), [7.4, 5.2, 1.2, 1, 0.5], [-7.8, 4.6, 1.1, 2, 0.4], [-19, -52, 1.4, 0.4, 0.3], [21, -56, 1.5, 2.2, 0.6], [15.5, -61, 1.3, 1.2, 0.2]]);
    plantAt('brittlebush', [...grow(13, 0.95, 1.7, 0.95, 1.4), [5.4, -2.4, 0.9, 1, 0.5], [-2.6, 9.6, 0.8, 2, 0.3]]); plantAt('young_saguaro', [...grow(6, 6, 22, 1.2, 2.3), [-13, 3, 1.9, 0.6, 0.5], [11.5, -8, 2.2, 2.4, 0.6], [-24, -60, 2.6, 1, 0.4], [27, -70, 2.8, 3, 0.7]]);
    const tw = plants.getObjectByName('plant_tumbleweed'), b = new T.Box3().setFromObject(tw), mid = b.getCenter(new T.Vector3()), R = (b.max.y - b.min.y) / 2; w.rollers = [[3.4, 9.9, 0.8, 0], [6, -21, 0.9, 9], [-5, -47.6, 1.15, 17]].map(([x, z, s, t0]) => { const g = new T.Group(), t = tw.clone(); t.position.sub(mid); g.add(t); g.scale.setScalar(s); g.traverse((q) => { if (!q.isMesh) return; q.castShadow = true; const m = q.material; m.metalness = 0; m.emissiveMap = m.map; m.emissive.set('#fff'); m.emissiveIntensity = 0.35; }); g.position.set(x, R * s, z); g.userData = { x, R: R * s, t0, v: 0, a: 0 }; scene.add(g); return g; });
  }
  // People: the range NCO by the board, a hand at the ammo point, and other shooters already on the line. Far figures, not portraits.
  function crowd(people) {
    const who = (name, x, z, ry, p = scene) => { const o = people.getObjectByName(name).clone(); o.position.set(x, 0, z); o.rotation.y = ry; o.traverse((q) => { if (q.isMesh) q.castShadow = q.receiveShadow = true; }); p.add(o); return o; };
    people.traverse((q) => { if (q.isMesh && !q.material.emissiveMap) { q.material.emissiveMap = q.material.map; q.material.emissive.set('#fff'); q.material.emissiveIntensity = 0.16; } });
    w.nco = who('RangeSafetyOfficer', 0.62, 7.0, -0.02); w.hand = who('AmmoHandler', 3.6, -2.5, -0.25);
    w.line = [5, 8, 9].map((l) => { const o = who('ShooterProne', (l - 7) * 4.4, -43.75, Math.PI); o.userData.z = o.position.z; o.userData.k = 0; o.userData.l = l; return o; });
    w.flash = new T.Mesh(new T.PlaneGeometry(0.34, 0.34), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, map: tex(64, 64, (c) => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.3, 'rgba(255,205,120,.8)'); q.addColorStop(1, 'rgba(255,140,40,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }) })); w.flash.visible = false; scene.add(w.flash);
  }
  // Desert grass you wade through: real bent blades, thick beside the trail, thin farther out. One draw per patch.
  function grass() {
    const P = [], N = [], C = [], I = []; const BL = 13;
    for (let b = 0; b < BL; b++) { const a = rnd() * 6.283, R = rnd() * 0.10, h = 0.55 + rnd() * 0.45, ln = 0.10 + rnd() * 0.26, wd = 0.0055 + rnd() * 0.004, cx = Math.cos(a), sx = Math.sin(a), k = P.length / 3;
      for (const [t, ww] of [[0, 1], [0.45, 0.8], [0.8, 0.45], [1, 0]]) { const d = R + ln * t * t, y = h * t * (1 - 0.14 * t); for (const q of ww ? [-1, 1] : [0]) { P.push(cx * d - sx * wd * ww * q, y, sx * d + cx * wd * ww * q); N.push(cx * 0.35, 1, sx * 0.35); const v = mix(0.34, 1.12, Math.pow(t, 0.7)) * (0.86 + 0.28 * (b % 3) / 2); C.push(v, v * mix(0.95, 1, t), v * mix(0.8, 0.94, t)); } }
      I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4, k + 3, k + 5, k + 4, k + 4, k + 5, k + 6); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(C, 3)); geo.setIndex(I);
    w.gu = { uT: { value: 0 }, uW: { value: 1 }, uMe: { value: new T.Vector3() } };
    const m = w.gmat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, w.gu);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uW; uniform vec3 uMe;').replace('#include <begin_vertex>', `vec3 transformed = position; { vec3 o = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz; float b = position.y * position.y;
        float g = sin(uT * 1.7 + o.x * .35 + o.z * .22) * .5 + sin(uT * 3.9 + o.x * 1.3 - o.z * .9) * .22 + .45; vec2 p = vec2(uW * g * .16 * b, .05 * uW * sin(uT * 2.3 + o.z) * b);
        vec2 d = o.xz - uMe.xz; float l = length(d); p += normalize(d + .001) * smoothstep(1.05, .15, l) * .62 * b; transformed.y *= 1. - .28 * smoothstep(1.05, .15, l);
        mat3 q = mat3(instanceMatrix); float sc = dot(q[0], q[0]); transformed += transpose(q) * vec3(p.x, 0., p.y) / sc; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
    const pts = Array.from({ length: 80 }, (_, i) => w.path.getPointAt(i / 79)), off = (x, z) => { let d = 99; for (const q of pts) d = Math.min(d, Math.hypot(q.x - x, q.z - z)); return d; };
    const bins = {}, o = new T.Object3D(); w.patches = []; let n = 0;
    for (let i = 0; i < 60000 && n < 6400; i++) { const z = -2.5 - rnd() * 39 - (rnd() < 0.10 ? 14 + rnd() * 40 : 0), x = (rnd() - 0.5) * 2 * (z < -42 ? 26 : 17), d = off(x, z);
      if (d < 0.42 + rnd() * 0.35 || (z < -41.3 && z > -48) || (x > 1.6 && x < 6 && z > -4.9) || rnd() > (d < 3 ? 1 : d < 6 ? 0.5 : 0.17)) continue; if (Math.sin(x * 0.9 + z * 0.33) + Math.sin(z * 0.71 - x * 0.4) < -1.05 && d > 1) continue;   // bare patches
      const s = (d < 1 ? 0.62 : 0.85) + rnd() * 0.55; o.position.set(x, -0.02, z); o.rotation.y = rnd() * 6.283; o.scale.set(s * 1.25, s * (0.8 + rnd() * 0.5), s * 1.25); o.updateMatrix(); (bins[Math.floor(z / 9)] ||= []).push([o.matrix.clone(), rnd()]); n++; }
    const c = new T.Color(); for (const b of Object.values(bins)) { b.sort((p, q) => q[1] - p[1]); const im = new T.InstancedMesh(geo, m, b.length); b.forEach(([mx, v], i) => { im.setMatrixAt(i, mx); const u = (v * 7) % 1; im.setColorAt(i, c.setHSL(mix(0.095, 0.165, u), mix(0.36, 0.46, u), mix(0.27, 0.46, (v * 13) % 1))); }); im.computeBoundingSphere(); im.boundingSphere.radius += 1; im.receiveShadow = true; im.userData.n = b.length; w.patches.push(im); scene.add(im); }
  }
  function light(name) { theme = LIGHT[name] ? name : 'midday'; const L = LIGHT[theme]; w.sun.color.set(L.sun); w.sun.intensity = L.i * 0.74; w.hemi.color.set(L.sky); w.hemi.groundColor.set(L.gnd); w.hemi.intensity = L.hemi * ({ dusk: 2.1, dawn: 1.7, overcast: 1.25 }[theme] || 0.72); r.toneMappingExposure = L.exp; w.dir = new T.Vector3(...L.dir).normalize(); if (w.dir.z > 0 && theme === 'midday') w.dir.z *= -1;
    return new Promise((done) => { const im = new Image(); im.onerror = done; im.onload = () => {
      const avg = (y, h, x = 0, ww = 1) => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, im.width * x, im.height * y, im.width * ww, im.height * h, 0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; };
      const top = avg(0, 0.05), far = avg(0.47, 0.06);
      // Four turns of the photo make the full circle. Its ends are melted into each other instead of mirrored, so no hill ever faces its own reflection.
      const s = tex(2560, 960, (c, W, H) => { const e = W / 8; c.drawImage(im, im.width * 0.1, 0, im.width * 0.8, im.height, 0, 0, W, H);
        const m = document.createElement('canvas'); m.width = e; m.height = H; const g = m.getContext('2d'); g.drawImage(im, 0, 0, im.width * 0.1, im.height, 0, 0, e, H); // The hill at the seam comes up out of the flat like a real slope: a jagged line from the horizon to its top, a few pixels soft.
        // Only the midday photo has a tall hill at its edge; the others just melt.
        const slope = theme === 'midday', mk = document.createElement('canvas'); mk.width = e; mk.height = H; const j = mk.getContext('2d'), up = H * 0.44, tip = H * 0.10; const k = j.createLinearGradient(0, 0, e, 0); k.addColorStop(0, 'rgba(0,0,0,0)'); k.addColorStop(0.9, 'rgba(0,0,0,.02)'); k.addColorStop(1, '#000'); j.fillStyle = k; j.fillRect(0, 0, e, up);
        if (!slope) { const all = j.createLinearGradient(0, 0, e, 0); all.addColorStop(0, 'rgba(0,0,0,0)'); all.addColorStop(1, '#000'); j.clearRect(0, 0, e, H); j.fillStyle = all; j.fillRect(0, 0, e, H); } else for (let n = 0; n < 6; n++) { j.globalAlpha = 0.3; j.fillStyle = '#000'; j.beginPath(); j.moveTo(0, up + 2); for (let x = 0; x <= e; x += 4) j.lineTo(x, up - (up - tip) * Math.pow(x / e, 1.25) + n * 1.6 + 5 * Math.sin(x * 0.11) + 3 * Math.sin(x * 0.31 + 1)); j.lineTo(e, H); j.lineTo(0, H); j.fill(); } j.globalAlpha = 1;
        if (slope) j.globalCompositeOperation = 'destination-out'; const lo = j.createLinearGradient(0, 0, e * 0.5, 0); lo.addColorStop(0, '#000'); lo.addColorStop(1, 'rgba(0,0,0,0)'); j.fillStyle = lo; if (slope) j.fillRect(0, up, e * 0.5, H - up); g.globalCompositeOperation = 'destination-in'; g.drawImage(mk, 0, 0); c.drawImage(m, W - e, 0); const q = c.createLinearGradient(0, 0, 0, H * 0.24); q.addColorStop(0, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = q; c.fillRect(0, 0, W, H * 0.24); }); s.wrapS = T.RepeatWrapping; s.repeat.set(-4, 1); s.offset.x = 2.5; w.sky.material.map = s; w.sky.material.needsUpdate = true; w.skyY = 146 * (0.4396 - 0.5);
      w.dome.material.map = tex(8, 256, (c, W, H) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(0.36, top); g.addColorStop(1, far); c.fillStyle = top; c.fillRect(0, 0, W, H); const q = c.createLinearGradient(0, 0, 0, H * 0.36); q.addColorStop(0, 'rgba(20,50,100,.42)'); q.addColorStop(1, 'rgba(20,50,100,0)'); c.fillStyle = q; c.fillRect(0, 0, W, H * 0.36); }); w.dome.material.needsUpdate = true;
      scene.fog.color.set(far); const g = tex(1024, 512, (c) => c.drawImage(im, im.width * 0.2, im.height * 0.86, im.width * 0.5, im.height * 0.14, 0, 0, 1024, 512), true); g.repeat.set(118, 205); g.rotation = 0.62; g.offset.set(0.31, 0.17); w.ground.material.map = g; w.ground.material.color.set('#fff').lerp(new T.Color(avg(0.86, 0.14)).multiplyScalar(1.6), 0.35).multiplyScalar(0.92); w.ground.material.needsUpdate = true;
      w.track.material.color.set(avg(0.86, 0.14)).multiplyScalar(1.05); w.gmat.color.set('#fff').lerp(new T.Color(avg(0.86, 0.14)), 0.45).multiplyScalar(1.0); done(); }; im.src = plates + 'plate_' + theme + '.jpg'; }); }

  // ---------------------------------------------------------------- the eye
  function frame(now) {
    if (!live) return; raf = requestAnimationFrame(frame); const real = (now - last) / 1000, dt = still ? 0 : Math.min(maxDt, real); last = now; time += dt; for (const f of [...tasks]) f(dt);
    if (look.id === null) { look.yaw *= Math.exp(-dt * 1.4); look.pitch *= Math.exp(-dt * 1.4); }
    cam.position.set(eye.x + bob.x, eye.y + bob.y, eye.z); cam.rotation.set(eye.pitch + look.pitch, eye.yaw + look.yaw, 0); w.sky.position.set(cam.position.x, w.skyY + 1.2, cam.position.z); w.dome.position.copy(cam.position);
    w.sun.target.position.set(eye.x, 0, eye.z - 6); w.sun.position.copy(w.sun.target.position).addScaledVector(w.dir, 32);
    w.gu.uT.value = calm ? 0 : time; w.gu.uW.value = clamp(0.35 + Math.abs(wind) / 9, 0.35, 1.8) * (wind < 0 ? 1 : -1); w.gu.uMe.value.set(eye.x, 0, eye.z - 0.25);
    // Tumbleweed: gusts push it along, it hops a little, and it comes round again from the upwind side.
    if (w.rollers && !calm) for (const g of w.rollers) { const u = g.userData, gust = Math.max(0, Math.sin(time * 0.5 + u.t0) + 0.45), to = -Math.sign(wind || 1) * clamp(Math.abs(wind) / 7, 0.15, 1.6) * gust; u.v += (to - u.v) * (1 - Math.exp(-dt * 1.4)); u.x += u.v * dt; u.a -= u.v * dt / u.R; if (Math.abs(u.x) > 19) u.x = -Math.sign(u.x) * 19; g.position.x = u.x; g.position.y = u.R * (1 + 0.35 * Math.abs(Math.sin(u.a * 1.5)) * Math.min(1, Math.abs(u.v))); g.rotation.z = u.a; }
    { const p = w.flag.geometry.attributes.position, q = w.flag.userData.p, d = wind < 0 ? 1 : -1; for (let i = 0; i < p.count; i++) { const u = (q[i * 3] + 0.85) / 1.7; p.setX(i, d * u * 1.62); p.setY(i, q[i * 3 + 1] - u * 0.28); p.setZ(i, Math.sin(u * 7 - time * 6) * 0.13 * u); } p.needsUpdate = true; }
    if (time > shotAt) { shotAt = time + 1.4 + Math.random() * 3.6; const s = w.line && (w.line.find((q) => q.userData.l === only) || w.line[Math.floor(Math.random() * w.line.length)]);
      if (s) { s.userData.k = 1; w.flash.position.set(s.position.x, 0.27, -44.95); w.flash.visible = true; w.flashT = time; audio.neighbourShot(clamp((s.position.x - eye.x) / 9, -0.7, 0.7), 1 + Math.abs(s.userData.l - 7)); } else audio.neighbourShot((Math.random() - 0.5) * 1.4, 2 + Math.floor(Math.random() * 3)); }
    // The shot shoves the shooter it came from; everyone else just breathes.
    if (w.line) { if (w.flash.visible && time - w.flashT > 0.05) w.flash.visible = false; for (const s of w.line) { s.userData.k *= Math.exp(-dt * 9); s.position.z = s.userData.z + 0.03 * s.userData.k; } if (!calm) { w.nco.scale.y = 1 + 0.0035 * Math.sin(time * 1.5); w.nco.rotation.z = 0.006 * Math.sin(time * 0.6); w.hand.scale.y = 1 + 0.0035 * Math.sin(time * 1.3 + 1); } }
    r.render(scene, cam);
    // A slow phone gives up sharpness, then half the grass and the shadows, never the walk.
    if (++seen > 20 && real < 0.5 && maxDt < 0.1) { slow = slow * 0.93 + (real > 0.036 ? 0.07 : 0); if (slow > 0.6) { slow = 0; seen = 0; if (pr > 1) { pr = Math.max(1, pr - 0.5); size(); } else if (w.sun.castShadow) { w.sun.castShadow = false; for (const p of w.patches) p.count = Math.ceil(p.userData.n * 0.55); for (const f of w.flora || []) f.count = Math.ceil(f.count * 0.6); } } }
  }
  function size() { const W = el.clientWidth, H = el.clientHeight; if (!W || !H || !r) return; r.setPixelRatio(pr); r.setSize(W, H, false); cam.aspect = W / H; cam.fov = W > H ? 50 : 66; cam.updateProjectionMatrix(); }
  addEventListener('resize', () => { if (live) { size(); drawMag(); } });
  const aimAt = (x, y, z, fx, fy, fz) => ({ yaw: Math.atan2(-(x - fx), -(z - fz)), pitch: Math.atan2(y - fy, Math.hypot(x - fx, z - fz)) });
  const wait = (s) => new Promise((ok) => { let t = 0; const f = (dt) => { t += dt; if (t >= s) { tasks.delete(f); ok(); } }; tasks.add(f); });
  function glide(to, at, s, steps = 0) { const a = { ...eye }, q = aimAt(...at, ...to); let t = 0, st = 0; if (calm) s = Math.min(s, 0.3); look.yaw = look.pitch = 0;
    return new Promise((ok) => { const f = (dt) => { t = Math.min(1, t + dt / s); const u = ease(t); eye.x = mix(a.x, to[0], u); eye.y = mix(a.y, to[1], u); eye.z = mix(a.z, to[2], u); eye.yaw = mix(a.yaw, q.yaw, u); eye.pitch = mix(a.pitch, q.pitch, u); if (steps && t < 0.92 && (st += dt) > 0.46) { st = 0; audio.step(1); } if (t >= 1) { tasks.delete(f); ok(); } }; tasks.add(f); }); }
  cv.addEventListener('pointerdown', (e) => { if (look.id !== null) return; look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch { /* fine */ } });
  cv.addEventListener('pointermove', (e) => { if (e.pointerId !== look.id) return; look.yaw = clamp(look.yaw + (e.clientX - look.x) * 0.0042, -1.9, 1.9); look.pitch = clamp(look.pitch + (e.clientY - look.y) * 0.0034, -0.9, 0.6); look.x = e.clientX; look.y = e.clientY; });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, (e) => { if (e.pointerId === look.id) look.id = null; });

  // ---------------------------------------------------------------- the beats
  const tapOf = (b) => new Promise((ok) => { b.onclick = () => { b.onclick = null; ok(); }; });
  // Four rules, a plate each. A tap moves on, a slow reader gets three seconds and more, and the whole brief can be skipped.
  async function brief() {
    const go = $('#rdGo'), pass = $('#rdPass'); say('Four rules, then you get your rounds.', 'Safety brief'); let off = false, next = null; const stop = new Promise((ok) => { pass.onclick = () => { off = true; ok(); }; });
    const spin = (p) => new Promise((ok) => { let t = 0; const f = (dt) => { t = Math.min(1, t + dt / (calm ? 0.01 : 0.42)); const u = 1 - Math.pow(1 - t, 3); p.rotation.x = Math.PI * (1 - u) - (calm ? 0 : Math.sin(t * Math.PI * 3) * 0.10 * t * (1 - t) * 2); if (t >= 1) { p.rotation.x = 0; tasks.delete(f); ok(); } }; tasks.add(f); });
    await glide([0.75, 1.64, 11.6], [1.27, 1.22, 7.4], 1.5, 1); pass.hidden = false;
    const talk = (async () => { await wait(0.9); go.textContent = 'Got it';
      for (let i = 0; i < RULES.length && !off; i++) { audio.clunk(); buzz(10); say(RULES[i][2]); if (w.nco) w.nco.rotation.y = i % 2 ? 0.12 : 0.02; const s = spin(w.plates[i]); go.hidden = false; await Promise.race([Promise.all([s, wait(3.6)]), new Promise((ok) => { next = ok; go.onclick = () => ok(); })]); }
    })();
    await Promise.race([talk, stop]); off = true; next?.(); go.onclick = null; go.hidden = pass.hidden = true; for (const p of w.plates) if (p.rotation.x > 0.5) p.rotation.x = 0;
  }
  async function gear() {
    say('Eyes and ears before you go any farther.', 'The tailgate'); await glide([-2.45, 1.68, 7.30], [-2.45, 0.95, 5.8], 2.2, 1);
    const pin = (n) => el.querySelector(`[data-pin=${n}]`), v = new T.Vector3(), track = () => { for (const n of ['muffs', 'glasses']) { v.setFromMatrixPosition(w[n].matrixWorld); v.y += n === 'muffs' ? 0.12 : 0.03; v.project(cam); pin(n).style.transform = `translate(-50%,-50%) translate(${((v.x + 1) / 2 * el.clientWidth).toFixed(1)}px,${((1 - v.y) / 2 * el.clientHeight).toFixed(1)}px)`; } }; tasks.add(track); track();
    const take = async (n) => { const b = pin(n); b.hidden = false; await tapOf(b); b.hidden = true; audio.tap(); buzz(12); const o = w[n], y0 = o.position.y, z0 = o.position.z; let t = 0; await new Promise((ok) => { const f = (dt) => { t = Math.min(1, t + dt / 0.38); o.position.y = y0 + ease(t) * 0.7; o.position.z = z0 + ease(t) * 1.1; if (t >= 1) { tasks.delete(f); o.visible = false; ok(); } }; tasks.add(f); }); if (n === 'muffs') { audio.muffle(0.42); say('The world goes quiet.'); } else { el.classList.add('glasses'); say('Eyes on.'); } };
    await Promise.all([take('muffs'), take('glasses')]); tasks.delete(track); await wait(0.7);
  }
  let feel = createMagFeel(), shown = 0, magDone = null;
  const mc = $('#rdMag canvas');
  function drawMag() {
    if ($('#rdMag').hidden) return; const W = mc.clientWidth, H = mc.clientHeight, k = Math.min(2, devicePixelRatio || 1); if (!W) return; mc.width = W * k; mc.height = H * k; const c = mc.getContext('2d'); c.scale(k, k);
    const bw = Math.min(170, W * 0.5), x = W / 2 - bw / 2, top = H * 0.30, bot = H - 6, gap = Math.min(15.5, (bot - top) / 14.5), n = feel.n, d = feel.depth, stack = shown;
    const round = (cy, side, a = 1) => { c.save(); c.globalAlpha = a; c.translate(x + bw * 0.52 + side * 2, cy); const L = bw * 0.80, R = gap * 0.47; let g = c.createLinearGradient(0, -R, 0, R); g.addColorStop(0, '#8c6a24'); g.addColorStop(0.28, '#f6dd92'); g.addColorStop(0.5, '#c9973c'); g.addColorStop(1, '#5e4213'); c.fillStyle = g; c.beginPath(); c.moveTo(L / 2, -R); c.lineTo(-L * 0.12, -R); c.lineTo(-L * 0.18, -R * 0.62); c.lineTo(-L * 0.27, -R * 0.62); c.lineTo(-L * 0.27, R * 0.62); c.lineTo(-L * 0.18, R * 0.62); c.lineTo(-L * 0.12, R); c.lineTo(L / 2, R); c.closePath(); c.fill(); c.fillStyle = 'rgba(40,26,6,.55)'; c.fillRect(L / 2 - 5, -R, 1.8, 2 * R);
      g = c.createLinearGradient(0, -R, 0, R); g.addColorStop(0, '#7a3f22'); g.addColorStop(0.3, '#eda478'); g.addColorStop(1, '#56260f'); c.fillStyle = g; c.beginPath(); c.moveTo(-L * 0.27, -R * 0.6); c.quadraticCurveTo(-L * 0.42, -R * 0.5, -L / 2, 0); c.quadraticCurveTo(-L * 0.42, R * 0.5, -L * 0.27, R * 0.6); c.fill(); c.restore(); };
    // The body, cut away so you can see the spring you are fighting.
    let g = c.createLinearGradient(x, 0, x + bw, 0); g.addColorStop(0, '#2c302d'); g.addColorStop(0.12, '#6c736d'); g.addColorStop(0.3, '#3d433e'); g.addColorStop(0.8, '#2b2f2c'); g.addColorStop(1, '#5a605b'); c.fillStyle = g; c.beginPath(); c.roundRect(x - 9, top, bw + 18, bot - top, [4, 4, 9, 9]); c.fill(); c.fillStyle = '#0d110f'; c.beginPath(); c.roundRect(x - 1, top + 5, bw + 2, bot - top - 14, 4); c.fill();
    const base0 = top + gap * 0.7 + (stack - 1) * gap, fol = base0 + gap * 0.95, sb = bot - 14;
    c.lineWidth = 2.4; c.strokeStyle = '#a9b1ac'; c.beginPath(); for (let i = 0; i <= 14; i++) c.lineTo(x + (i % 2 ? bw * 0.84 : bw * 0.16), mix(fol + 5, sb, i / 14)); c.stroke(); c.fillStyle = '#6f7a55'; c.beginPath(); c.roundRect(x + bw * 0.08, fol - gap * 0.36, bw * 0.84, gap * 0.8, 3); c.fill();
    c.save(); c.beginPath(); c.rect(0, top - gap * 0.6, W, H); c.clip(); for (let i = 0; i < n; i++) round(base0 - (stack - 1) * gap + (n - 1 - i + (stack - n)) * gap, i % 2 ? 1.6 : -1.6); c.restore();
    c.fillStyle = '#7c847e'; for (const s of [0, 1]) { c.beginPath(); c.roundRect(s ? x + bw - 13 : x - 9, top - 7, 22, 13, 4); c.fill(); }
    if (!feel.full) { round(mix(top - H * 0.17, top - gap * 0.1, d), 0); c.strokeStyle = 'rgba(255,207,122,.85)'; c.lineWidth = 2.5; c.lineCap = 'round'; const ay = top - H * 0.17 - gap - 8, k2 = Math.sin(time * 4) * 3; if (!d) { c.beginPath(); c.moveTo(W / 2, ay - 14 + k2); c.lineTo(W / 2, ay + k2); c.moveTo(W / 2 - 6, ay - 6 + k2); c.lineTo(W / 2, ay + k2); c.lineTo(W / 2 + 6, ay - 6 + k2); c.stroke(); } }
    $('#rdCount').textContent = `${n} of ${ROUNDS}`;
  }
  function seated() { audio.seatRound(feel.n); buzz(9 + feel.n); if (feel.n === 7) say('Feel the spring push back?'); if (feel.full) { magDone?.(); magDone = null; } }
  { let id = null, y = 0; mc.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; y = e.clientY; try { mc.setPointerCapture(id); } catch { /* fine */ } });
    mc.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const dy = e.clientY - y; y = e.clientY; if (feel.push(dy)) { seated(); id = null; } });
    for (const t of ['pointerup', 'pointercancel']) mc.addEventListener(t, (e) => { if (e.pointerId !== id) return; id = null; if (feel.release()) audio.grit(0.6); });
    mc.tabIndex = 0; mc.setAttribute('role', 'button'); mc.setAttribute('aria-label', 'Push a round into the magazine'); mc.addEventListener('keydown', (e) => { if (e.key !== 'ArrowDown' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (feel.push(999)) seated(); }); }
  async function ammo(mine) {
    say(`${ROUNDS} rounds. Push each one down with your thumb.`, 'Ammo point'); await glide([2.5, 1.62, 1.75], [2.5, 0.72, 0.1], 2.4, 1);
    feel = createMagFeel(); shown = 0; $('#rdMag').hidden = false; const f = (dt) => { const to = feel.n + (feel.full ? 0 : feel.depth); shown += (to - shown) * (1 - Math.exp(-dt * 26)); drawMag(); }; tasks.add(f);
    const full = new Promise((ok) => { magDone = ok; }); $('#rdRest').hidden = false; $('#rdRest').onclick = async () => { $('#rdRest').hidden = true; while (!feel.full && run === mine) { if (feel.push(999)) seated(); await wait(0.11); } };
    await full; $('#rdRest').hidden = true; await wait(0.35); audio.tap(); buzz(20); say('Tap it on your palm. That one is yours.'); await wait(0.95); tasks.delete(f); $('#rdMag').hidden = true;
  }
  async function walk() {
    const go = $('#rdGo'); go.textContent = 'Hold to walk'; say('Lane 7 is through the grass.', 'Walk down'); const p0 = w.path.getPointAt(0), p1 = w.path.getPointAt(0.06); await glide([p0.x, 1.68, p0.z], [p1.x, 1.5, p1.z], 1.5, 1); go.hidden = false;
    let on = false, held = 0, auto = false, dist = 0, v = 0, foot = 0, brush = 0, said = 0;
    go.onpointerdown = (e) => { e.preventDefault(); try { go.setPointerCapture(e.pointerId); } catch { /* fine */ } held = performance.now(); if (auto) { auto = false; on = false; held = 0; } else on = true; };
    const up = () => { if (!on) return; if (performance.now() - held < 260) { auto = true; go.textContent = 'Walking. Tap to stop'; } else { on = false; } }; go.onpointerup = go.onpointercancel = up;
    const key = (e) => { if (e.key !== 'w' && e.key !== 'ArrowUp') return; on = e.type === 'keydown'; }; addEventListener('keydown', key); addEventListener('keyup', key);
    await new Promise((ok) => { const f = (dt) => { if (!on && !auto && go.textContent !== 'Hold to walk') go.textContent = 'Hold to walk';
      v += ((on || auto ? 2.05 : 0) - v) * (1 - Math.exp(-dt * 5)); dist = Math.min(w.len, dist + v * dt); const u = dist / w.len, a = w.path.getPointAt(u), t = w.path.getPointAt(Math.min(1, u + 0.09)); eye.x = a.x; eye.z = a.z; eye.y = 1.68;
      const want = u > 0.93 ? 0 : Math.atan2(-(t.x - a.x), -(t.z - a.z)); eye.yaw += (want - eye.yaw) * (1 - Math.exp(-dt * 2.2)); eye.pitch += (-0.075 - eye.pitch) * (1 - Math.exp(-dt * 2));
      foot += v * dt / 0.78; if (!calm) { bob.y = -Math.abs(Math.sin(foot * Math.PI)) * 0.034 * clamp(v / 1.5); bob.x = Math.sin(foot * Math.PI) * 0.016 * clamp(v / 1.5); } if (Math.floor(foot) !== bob.s) { bob.s = Math.floor(foot); if (v > 0.3) { audio.step(eye.z > -3 ? 1 : 0); if (eye.z < -4) audio.rustle(0.8); } }
      if ((brush += v * dt) > 1.1) { brush = 0; if (eye.z < -4) audio.rustle(0.45); }
      if (!said && u > 0.3) { said = 1; say('Red flag is up. The range is live.'); } if (said === 1 && u > 0.72) { said = 2; say('There it is. Seven.'); }
      if (dist >= w.len - 0.01) { tasks.delete(f); ok(); } }; tasks.add(f); });
    removeEventListener('keydown', key); removeEventListener('keyup', key); go.onpointerdown = go.onpointerup = go.onpointercancel = null; bob.x = bob.y = 0;
  }
  async function down() {
    const go = $('#rdGo'); go.hidden = true;
    if (w.line) { say('Lane 8 is already at it.', 'The firing line'); await glide([1.7, 1.62, -40.9], [4.9, 0.25, -44.0], 1.0, 1); shotAt = time + 0.25; only = 8; await wait(1.5); only = 0; }
    say('Your mat. Your rifle.', 'Lane 7'); go.textContent = 'Get down'; go.hidden = false; const g = glide([0, 1.62, -42.1], [0, 0.35, -44], 0.9); await Promise.all([tapOf(go), g]); go.hidden = true; audio.rustle(1.6);
    await glide([0.02, 0.98, -41.9], [0, 0.5, -47], 0.5); audio.step(0); buzz(26); await glide([0.0, 0.47, -42.95], [0, 0.40, -60], 0.62); audio.step(0); buzz(14); say('Breathe.'); await wait(1.0); $('#rdShade').classList.add('on'); await wait(0.42);
  }
  // Resolves when the shooter is on the mat, or skipped, or the 3D could not load. Never rejects.
  async function play({ light: L = 'midday', windMph = 5 } = {}) {
    const mine = ++run; wind = windMph; el.hidden = false; el.classList.remove('glasses'); $('#rdShade').classList.add('on'); $('#rdDoor').className = ''; $('#rdMag').hidden = $('#rdGo').hidden = $('#rdPass').hidden = true; for (const b of el.querySelectorAll('.rdPin')) b.hidden = true; say('', 'Getting off the bus');
    let quit; const skipped = new Promise((ok) => { quit = ok; }); $('#rdSkip').onclick = () => quit('skip');
    const day = (async () => { await load(); if (mine !== run) return 'gone'; await light(L); if (w.rollers) w.rollers[0].userData.x = Math.sign(wind || 1) * 9; for (const p of w.plates) p.rotation.x = Math.PI; w.muffs.visible = w.glasses.visible = true; w.muffs.position.set(-2.68, 0.845, 5.80); w.glasses.position.set(-2.24, 0.845, 5.88);
      Object.assign(eye, { x: 0.3, y: 2.35, z: 14.2 }, aimAt(-0.8, 1.2, -4, 0.3, 2.35, 14.2)); look.yaw = look.pitch = 0; size(); r.compile(scene, cam); live = true; last = performance.now(); seen = 0; shotAt = time + 2.4; raf = requestAnimationFrame(frame);
      await wait(0.15); $('#rdShade').classList.remove('on'); await wait(0.5); audio.busDoor(); $('#rdDoor').className = 'open'; await wait(1.0); say('Off the bus. Bring it in.', 'Range day'); await glide([0.3, 2.0, 13.4], [-0.8, 1.2, -4], 0.55); audio.step(1); await glide([0.2, 1.68, 12.6], [-1.2, 1.2, 0], 0.55); audio.step(1); $('#rdDoor').classList.add('gone'); await wait(0.35);
      await brief(); await gear(); await ammo(mine); await walk(); await down(); return 'walked'; })().catch((err) => { console.info('Range day is off:', err && err.message); return 'failed'; });
    const out = await Promise.race([day, skipped]); run++; live = false; cancelAnimationFrame(raf); tasks.clear(); magDone = null; bob.x = bob.y = 0; el.hidden = true; if (out !== 'walked') audio.muffle(0); return out;
  }
  // Tests have no graphics chip: draft drops the grass, the shadows and most of the pixels between pictures.
  const freeze = (on) => { still = on; };   // and the clock can stand still while a picture is taken
  const draft = (on) => { if (!w.patches) return; pr = on ? 0.12 : 1; w.sun.castShadow = !on; for (const p of [...w.patches, ...(w.flora || [])]) p.visible = !on; size(); r.render(scene, cam); };
  return { play, load, draft, freeze, get active() { return !el.hidden; }, get state() { return { eye, rollers: (w.rollers || []).map((g) => g.userData), n: feel.n, tris: r?.info.render.triangles, calls: r?.info.render.calls }; } };
}
