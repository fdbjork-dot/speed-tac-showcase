// Holdtrace — the first person. What the shooter sees when they come off the sights: the rifle in their
// hands, the magazine coming up, the ground, the wall they are braced on, getting up between positions.
// Practice only and picture only. It reads the rifle's state (engine weapon.js) and never changes it,
// never moves the aim and never takes time from the shooter. If the 3D cannot load, nothing here draws and
// the game is what it was.
//
// Two small scenes share one camera angle. `world` (meters, y up, looking down -z) holds the ground, the wall
// and a knee. `gun` is drawn on top of it in rifle space (+z muzzle, +y up, +x the shooter's left).
const EYE = { prone_supported: 0.30, prone_unsupported: 0.27, kneeling_supported: 1.02, standing_supported: 1.58, standing_unsupported: 1.60 };
const WALL = { kneeling_supported: 1, standing_supported: 1 };
const FOV = 60, LOOK = 25 * Math.PI / 180, MOVE_S = 0.95;
// Where the eye sits relative to the rifle for each job, for a right-handed shooter (mirrored for left).
const VIEW = {
  mag:     { eye: [0.200, 0.215, -0.335], at: [0.012, -0.112, -0.055], up: [-0.22, 1, 0.25] },
  bolt:    { eye: [0.205, 0.190, -0.310], at: [0.010, -0.070, -0.075], up: [-0.20, 1, 0.25] },
  boltL:   { eye: [0.110, 0.265, -0.330], at: [0.004, -0.060, -0.075], up: [-0.05, 1, 0.30] },   // left-handed: roll it to see the catch
  rack:    { eye: [0.105, 0.265, -0.420], at: [0.012, -0.060, -0.085], up: [-0.05, 1, 0.25] },
  chamber: { eye: [-0.170, 0.165, -0.250], at: [-0.004, -0.045, -0.050], up: [0.22, 1, 0.25] },
};
const JOB = { drop: 'mag', insert: 'mag', strip: 'mag', tap: 'mag', release: 'bolt', rack: 'rack', lock: 'rack', clear: 'chamber', show: 'chamber' };
const LIGHT = {
  midday:   { sun: '#fff1d6', i: 3.0, dir: [-0.5, 1.6, 0.5], sky: '#c3d8ef', gnd: '#a58a66', hemi: 1.5, exp: 1.0 },
  dusk:     { sun: '#ffc584', i: 2.7, dir: [1.4, 0.7, 0.4], sky: '#b9b8c4', gnd: '#a07f52', hemi: 1.2, exp: 0.95 },
  dawn:     { sun: '#ffc3a0', i: 1.7, dir: [1.4, 0.6, 0.4], sky: '#a9a9c4', gnd: '#6e5c4a', hemi: 1.2, exp: 1.12 },
  overcast: { sun: '#e6eaee', i: 0.9, dir: [0.2, 1.8, 0.3], sky: '#c9d0d8', gnd: '#77705f', hemi: 1.8, exp: 1.25 },
};
// The day's dirt under your nose, to match what scene.js draws downrange (GROUNDS there picks it).
const GROUND = { dry: { tint: '#ffffff', dust: '#a08a68' }, damp: { tint: '#f4ece6', wet: 1, dust: '#5c4a38' }, pale: { tint: '#fffdf6', dust: '#c9bda4' }, red: { tint: '#ffe0cc', dust: '#a8704c' } };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (u) => u * u * (3 - 2 * u), out3 = (u) => 1 - Math.pow(1 - clamp(u), 3);

export function createFpv({ view, scope, base, plates, force = false }) {
  const cv = document.createElement('canvas'), lens = document.createElement('div'), near = document.createElement('div'); cv.id = 'fpv'; lens.id = 'fplens'; near.id = 'fpnear'; cv.hidden = lens.hidden = true; scope.after(cv, near, lens);
  let T = null, r = null, state = 'idle', world, gun, cam, gcam, n = {}, ready = false, W = 0, H = 0, theme = '', tick = 0, slow = 0, pr = Math.min(2, window.devicePixelRatio || 1);
  let k = 0, carry = 0, h = EYE.prone_supported, from = h, to = h, moveT = 9, pos = 'prone_supported', job = null, shift = 0, wallK = 0, lefty = false, optic = '', bump = 0;
  const pose = { p: null, q: null }, anim = {}, falling = [], tmp = {};
  const start = (name) => { anim[name] = 0; };
  const u = (name, s) => (anim[name] == null ? 1 : clamp(anim[name] / s));

  async function load() {
    if (state !== 'idle') return; state = 'loading';
    try {
      T = await import('../../../vendor/three.module.js');
      r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); r.autoClear = false; r.toneMapping = T.ACESFilmicToneMapping; r.setClearColor(0, 0); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
      const [rifle, hands, cco, acog, bags] = await Promise.all(['rifle', 'hands', 'cco', 'acog', 'bags'].map(model));
      build(rifle, hands, cco, acog, bags);
      // Get the shaders ready in the background, one scene at a time, so nothing stutters the first time you look down.
      const breathe = () => new Promise((ok) => setTimeout(ok, 30)); await breathe(); for (const v of Object.values(n.hand)) v.visible = true; await r.compileAsync(world, cam); await breathe(); await r.compileAsync(gun, gcam); await breathe();
      ready = true; state = 'ready'; resize(true);
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; hide(); });
    } catch (err) { state = 'failed'; ready = false; hide(); console.info('First person view is off:', err && err.message); }
  }

  // A model is one JSON file (fp/build/pack.py) and plain images, so every host serves it and no loader is needed.
  async function model(name) {
    const res = await fetch(base + name + '.json'); if (!res.ok) throw new Error(name + ' ' + res.status); const d = await res.json(), raw = atob(d.bin), buf = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
    const KIND = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array }, attr = ([t, c, o, k, nz]) => new T.BufferAttribute(new KIND[t](buf.buffer, o, k * c), c, !!nz);
    const tl = new T.TextureLoader(), cache = {}, used = [], tex = (i, srgb) => { if (i == null) return null; const id = i + (srgb ? 's' : ''); if (!cache[id]) { used.push(new Promise((ok, no) => { const t = cache[id] = tl.load(base + d.tex[i], ok, undefined, () => no(new Error(d.tex[i]))); t.wrapS = t.wrapT = T.RepeatWrapping; t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = T.SRGBColorSpace; })); } return cache[id]; };
    const mats = d.mats.map((m) => { const q = new T.MeshStandardMaterial({ name: m.name, metalness: m.metal, roughness: m.rough, side: m.two ? T.DoubleSide : T.FrontSide }), orm = tex(m.orm); if (m.color) { q.color.setRGB(m.color[0], m.color[1], m.color[2]); q.opacity = m.color[3]; } if (m.blend) { q.transparent = true; q.depthWrite = false; }
      if (m.map != null) q.map = tex(m.map, true); if (orm) q.roughnessMap = q.metalnessMap = orm; if (m.nrm != null) { q.normalMap = tex(m.nrm); q.normalScale.set(m.ns, -m.ns); } if (m.emissive) q.emissive.setRGB(...m.emissive); return q; });
    const make = (i) => { const x = d.nodes[i], o = new T.Group(); o.name = x.n; if (x.t) o.position.fromArray(x.t); if (x.r) o.quaternion.fromArray(x.r); if (x.s) o.scale.fromArray(x.s);
      if (x.g != null) for (const p of d.meshes[x.g]) { const g = new T.BufferGeometry(); for (const k in p.a) g.setAttribute(k, attr(p.a[k])); g.setIndex(attr(p.i)); let m = mats[p.m]; if (p.a.color) { m = m.clone(); m.vertexColors = true; } o.add(new T.Mesh(g, m)); }
      for (const c of x.c || []) o.add(make(c)); return o; };
    const root = new T.Group(); for (const i of d.roots) root.add(make(i)); await Promise.all(used); return root;
  }

  // ---------------------------------------------------------------- building
  function canvasTex(w, hh, draw, rep = 1) { const c = document.createElement('canvas'); c.width = w; c.height = hh; draw(c.getContext('2d'), w, hh); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.MirroredRepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; return t; }
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const wood = (ply) => canvasTex(256, 1024, (g, w, hh) => {
    g.fillStyle = ply ? '#a98a5f' : '#b8925e'; g.fillRect(0, 0, w, hh);
    for (let i = 0; i < 150; i++) { const x = rnd() * w, a = 3 + rnd() * 12, f = 1 + rnd() * 2, ph = rnd() * 6; g.strokeStyle = `rgba(${rnd() < 0.7 ? '84,58,30' : '214,184,136'},${0.05 + rnd() * 0.16})`; g.lineWidth = 0.6 + rnd() * 2.6; g.beginPath(); for (let y = -10; y <= hh; y += 24) g.lineTo(x + Math.sin(y / hh * 6.28 * f + ph) * a, y); g.stroke(); }
    for (let i = 0; i < (ply ? 5 : 3); i++) { const x = rnd() * w, y = rnd() * hh, R = 6 + rnd() * 9; for (let q = 5; q > 0; q--) { g.strokeStyle = `rgba(66,42,20,${0.12 + 0.06 * (5 - q)})`; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, R * q / 5, R * 1.7 * q / 5, 0, 0, 6.283); g.stroke(); } }
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(38,28,18,${0.10 + rnd() * 0.22})`; g.lineWidth = 0.5 + rnd() * 1.6; const x = rnd() * w, y = rnd() * hh, L = 10 + rnd() * 60; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 30, y + L); g.stroke(); }   // scrapes from rifles
    g.fillStyle = 'rgba(104,92,76,.42)'; g.fillRect(0, 0, w, hh);   // sun-grayed
    for (let i = 0; i < 14; i++) { const x = rnd() * w, y = rnd() * hh, R = 30 + rnd() * 90, q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(52,40,28,${0.10 + rnd() * 0.16})`); q.addColorStop(1, 'rgba(52,40,28,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
  });
  // Cloth: a fine weave pressed into the normals, fixed to the glove so it never swims.
  function cloth(m, scale, freq, amp) { m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvOb = position * length(modelMatrix[0].xyz) * ${freq.toFixed(1)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 q = vOb; float fa = clamp(1.6 - 0.55 * length(fwidth(q)), 0.0, 1.0);
        vec3 gd = vec3(cos(q.x) * sin(q.y) + cos(q.x + q.z) * 0.6, sin(q.x) * cos(q.y) + cos(q.y - q.z) * 0.6, cos(q.z) * sin(q.y + q.x));
        normal = normalize(normal + gd * ${amp.toFixed(3)} * fa); diffuseColor.rgb *= 1.0 - 0.16 * fa * (0.5 + 0.5 * sin(q.x) * sin(q.y)); }`); };
    m.customProgramCacheKey = () => `cloth${scale}${freq}${amp}`; }
  // A rifle that has been carried: pale metal on the edges, range dust settled on what faces up.
  function worn(m, dust) { m.onBeforeCompile = (s) => { s.uniforms.uDust = dust;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = position * length(modelMatrix[0].xyz); vUp = normalize(normal).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vOb; varying float vUp; uniform vec3 uDust;
      float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float cu = length(fwidth(normalize(vNormal))) / max(1e-5, length(fwidth(vViewPosition))), patchy = n3(vOb * 90.) * .6 + n3(vOb * 340.) * .4;
        float edge = smoothstep(120., 420., cu) * smoothstep(.42, .72, patchy); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .29, .27), edge * .45); roughnessFactor = mix(roughnessFactor, .34, edge * .6);
        float d = smoothstep(.15, .95, vUp) * (.35 + .65 * smoothstep(.35, .75, n3(vOb * 55.))) + .16 * smoothstep(.55, .8, n3(vOb * 120.)); diffuseColor.rgb = mix(diffuseColor.rgb, uDust, d * .075); roughnessFactor = mix(roughnessFactor, .9, d * .25); }`); };
    m.customProgramCacheKey = () => 'worn'; }
  function build(rifle, hands, cco, acog, bags) {
    world = new T.Scene(); gun = new T.Scene(); cam = new T.PerspectiveCamera(FOV, 1, 0.02, 60); gcam = new T.PerspectiveCamera(FOV, 1, 0.01, 5); cam.rotation.order = 'YXZ';
    const env = new T.Scene(), sky = new T.Mesh(new T.SphereGeometry(5, 24, 12), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'varying vec3 v; void main(){ float y = normalize(v).y; vec3 c = y > 0. ? mix(vec3(.85,.80,.70), vec3(.32,.46,.66), smoothstep(0.,.7,y)) : mix(vec3(.55,.45,.32), vec3(.22,.17,.12), smoothstep(0.,-.8,y)); c += vec3(5.,4.6,3.9) * smoothstep(.965,.995, dot(normalize(v), normalize(vec3(-.4,.8,-.3)))); gl_FragColor = vec4(c,1.); }' })); env.add(sky);
    const pm = new T.PMREMGenerator(r).fromScene(env, 0.02).texture;
    for (const [s, half, at, bias] of [[world, 1.7, [0, 0.5, -0.6], 0.012], [gun, 0.42, [0, -0.09, -0.36], 0.0022]]) { s.environment = pm; s.environmentIntensity = 0.55; const sun = new T.DirectionalLight('#fff', 3), hemi = new T.HemisphereLight('#fff', '#a86', 1); s.add(sun, sun.target, hemi); s.userData = { sun, hemi, at };
      // Real shadows: the hand on the magazine, the optic on the rail, the wall on the dirt.
      sun.castShadow = true; sun.target.position.set(...at); const c = sun.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 0.05; c.far = half * 8; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = bias; sun.shadow.bias = -0.0006; sun.shadow.radius = 3; }
    // The rifle and its moving parts.
    const f = (x) => rifle.getObjectByName(x); n.rifle = new T.Group(); n.rifle.add(rifle); gun.add(n.rifle);
    n.mag = new T.Group(); n.mag.add(f('Magazine_Stanag')); n.magTop = [f('Stanag_TopRound_0'), f('Stanag_TopRound_1')].filter(Boolean); n.rifle.add(n.mag);
    n.bolt = f('Carrier_Group'); n.ch = f('Charging_Handle'); n.irons = [f('Iron_Sight_A2_Rear'), f('Iron_Sight_A2_Front')].filter(Boolean); n.round = f('Ammo_556_Round');
    n.boltZ = n.bolt.position.z; n.chZ = n.ch.position.z; n.stuck = n.round.clone(); n.round.visible = false; n.stuck.visible = false; n.rifle.add(n.stuck);
    n.drop = n.mag.clone(true); n.drop.visible = false; n.rifle.add(n.drop); n.drop.traverse((o) => { if (/TopRound/.test(o.name)) o.visible = false; });
    for (const [key, o] of [['cco', cco], ['acog', acog]]) { o.position.set(0, 0.0288, -0.062); n[key] = o; n.rifle.add(o); }
    // Gloves: one pose per job.
    n.hands = new T.Group(); n.rifle.add(n.hands); n.hand = {};
    for (const c of [...hands.children]) { const g = new T.Group(), kids = c.isMesh ? [c] : c.children; for (const m of kids) { if (m.userData.done) continue; m.userData.done = 1; const sl = /Sleeve|Trouser/.test(m.material.name); m.material = m.material.clone(); m.material.color.set(sl ? '#c9c5b4' : '#c2b6a2'); cloth(m.material, c.scale.x, sl ? 2600 : 3600, sl ? 0.20 : 0.13); }
      g.add(c); if (c.name === 'knee') { n.knee = g; world.add(g); } else { n.hand[c.name] = g; n.hands.add(g); g.visible = false; } }
    // The ground right in front of you, from the photograph's own dirt. It fades in as you look down.
    n.groundMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: null }, tint: { value: new T.Color(1, 1, 1) }, h: { value: 1 }, a: { value: 0 }, sc: { value: 1 }, sh: { value: 0 }, wet: { value: 0 } },
      vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; uniform float h, a, sc, sh, wet; varying vec3 w;
        void main(){ float d = length(w.xz), dep = degrees(atan(h, max(.001, -w.z))); vec2 uv = w.xz * sc; vec3 c = mix(texture2D(map, uv * vec2(.70,2.3)).rgb, texture2D(map, uv.yx * vec2(.52,1.55) + .37).rgb, .5); vec3 c2 = texture2D(map, uv * vec2(.17,.55) + .61).rgb; c = c * mix(.72, 1.28, c2.g); c *= mix(1., mix(.42, .74, smoothstep(.3, .6, c2.r)), wet);
          vec2 q = (w.xz - vec2(0., -.44)) / vec2(.34, .30); c *= 1. - sh * .5 * exp(-dot(q, q) * 1.6);   // the rifle and arms over the dirt
          c *= tint * mix(.80, 1., smoothstep(.05, .5, d)); gl_FragColor = vec4(c, a * smoothstep(19., 29., dep));
          #include <colorspace_fragment>
        }` });
    // Where the wall, the bags and a knee throw shade on that dirt.
    n.shade = new T.Mesh(new T.PlaneGeometry(8, 8), new T.ShadowMaterial({ opacity: 0.4, transparent: true })); n.shade.rotation.x = -Math.PI / 2; n.shade.position.y = 0.002; n.shade.receiveShadow = true; world.add(n.shade);
    n.ground = new T.Mesh(new T.PlaneGeometry(16, 16), n.groundMat); n.ground.rotation.x = -Math.PI / 2; n.ground.renderOrder = -1; world.add(n.ground);
    // The barricade: a 2x4 frame faced with plywood, edge toward you, resting on skids. Built here, not to an official drawing.
    const pine = new T.MeshStandardMaterial({ map: wood(false), roughness: 0.86 }), ply = new T.MeshStandardMaterial({ map: wood(true), roughness: 0.9 }), steel = new T.MeshStandardMaterial({ color: '#77736a', metalness: 0.7, roughness: 0.5 });
    n.wall = new T.Group(); const box = (w, hh, d, x, y, z, m) => { const b = new T.Mesh(new T.BoxGeometry(w, hh, d), m); b.position.set(x, y, z); n.wall.add(b); return b; };
    const HW = 1.86, WW = 1.22; box(0.038, HW, 0.089, -0.019, HW / 2, 0, pine); box(0.038, HW, 0.089, -WW + 0.019, HW / 2, 0, pine);
    for (const y of [0.02, 0.92, HW - 0.02]) { const b = box(WW - 0.076, 0.038, 0.089, -WW / 2, y, 0, pine); b.rotation.x = 0; }
    box(WW, HW, 0.012, -WW / 2, HW / 2, -0.051, ply); box(0.089, 0.038, 1.1, -0.12, 0.019, 0, pine); box(0.089, 0.038, 1.1, -WW + 0.12, 0.019, 0, pine);
    for (const y of [0.12, 0.5, 0.92, 1.35, 1.74]) { const s = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 0.003, 10), steel); s.rotation.x = Math.PI / 2; s.position.set(-0.019, y, 0.046); n.wall.add(s); }
    world.add(n.wall);
    n.bags = bags; bags.scale.setScalar(0.95); bags.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set('#a08f74'); } }); world.add(bags);
    const dust = { value: new T.Color('#a08a68') }; n.dust = dust; for (const o of [rifle, cco, acog, n.mag, n.drop, n.stuck]) o.traverse((x) => { if (x.isMesh) { if (!/Glass|Lens|Ruby/i.test(x.material.name) && !x.material.userData.worn) { x.material.userData.worn = 1; worn(x.material, dust); } x.castShadow = x.receiveShadow = true; } });
    n.hands.traverse((x) => { if (x.isMesh) x.castShadow = x.receiveShadow = true; }); for (const o of [n.wall, bags, n.knee]) o && o.traverse((x) => { if (x.isMesh) x.castShadow = x.receiveShadow = true; });
    pose.p = new T.Vector3(); pose.q = new T.Quaternion(); tmp.m = new T.Matrix4(); tmp.c = new T.Color(); tmp.p = new T.Vector3(); tmp.q = new T.Quaternion(); tmp.v = [0, 1, 2].map(() => new T.Vector3()); aimPose('mag', 1);
  }
  function setTheme(name) {
    if (theme === name) return; theme = name; const L = LIGHT[name] || LIGHT.midday;
    for (const s of [world, gun]) { const { sun, hemi } = s.userData; sun.color.set(L.sun); sun.intensity = L.i; { const at = s.userData.at, d = s === gun ? 1.2 : 4, m = Math.hypot(...L.dir); sun.position.set(...L.dir.map((v, i) => at[i] + v / m * d)); } hemi.color.set(L.sky); hemi.groundColor.set(L.gnd); hemi.intensity = L.hemi; }
    n.exp = L.exp; const img = new Image(); img.onload = () => { if (theme !== name) return; const t = canvasTex(1024, 512, (g) => g.drawImage(img, img.width * 0.2, img.height * 0.86, img.width * 0.5, img.height * 0.14, 0, 0, 1024, 512)); t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = true; n.groundMat.uniforms.map.value = t; lightFrom(img); }; img.src = plates + 'plate_' + name + '.jpg';
  }
  // The light on the gloves and the steel is the light in the photograph: its sky above, its dirt below.
  function lightFrom(img) {
    const c = document.createElement('canvas'), W2 = 512, H2 = 256, g = c.getContext('2d'), hz = 0.44 * img.height; c.width = W2; c.height = H2;
    for (const [x, flip] of [[0, 1], [W2 / 2, -1]]) { g.save(); g.translate(x + (flip < 0 ? W2 / 2 : 0), 0); g.scale(flip, 1); g.drawImage(img, 0, 0, img.width, hz, 0, 0, W2 / 2, H2 / 2); g.drawImage(img, 0, hz, img.width, img.height - hz, 0, H2 / 2, W2 / 2, H2 / 2); g.restore(); }
    const t = new T.CanvasTexture(c); t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.SRGBColorSpace; const gen = new T.PMREMGenerator(r), rt = gen.fromEquirectangular(t); gen.dispose(); t.dispose();
    if (n.envRt) n.envRt.dispose(); n.envRt = rt; for (const s of [world, gun]) { s.environment = rt.texture; s.environmentIntensity = 0.8; }
  }
  // Eye-in-rifle-space to rifle-in-eye-space, eased so the rifle rolls in the hands instead of jumping.
  function aimPose(name, a) {
    // The bolt catch is on the left of the rifle and the ejection port on the right, whoever is holding it.
    const v = VIEW[name], s = lefty && name !== 'boltL' && name !== 'chamber' ? -1 : 1, [e, t, w] = tmp.v;
    e.set(v.eye[0] * s, v.eye[1], v.eye[2]); t.set(v.at[0] * s, v.at[1], v.at[2]); w.set(v.up[0] * s, v.up[1], v.up[2]).normalize();
    // A phone held upright is narrow: step the eye back so the hands stay in the picture. On its side, come in.
    const back = W / H < 0.9 ? 1.16 : 1.0; e.sub(t).multiplyScalar(back).add(t);
    tmp.m.lookAt(e, t, w).setPosition(e).invert(); tmp.p.setFromMatrixPosition(tmp.m); tmp.q.setFromRotationMatrix(tmp.m); pose.p.lerp(tmp.p, a); pose.q.slerp(tmp.q, a);
  }

  // ---------------------------------------------------------------- what just happened
  function act(step, res) {
    if (!ready) return;
    if (step === 'drop' || step === 'strip') { falling.length = 0; falling.push({ t: 0, hand: step === 'strip' }); n.drop.visible = true; }
    if (step === 'insert' && res && res.w.magIn != null) { start('insert'); bump = 1; }
    if (step === 'tap') { start('tap'); bump = 1; }
    if (step === 'release') { start('press'); start('bolt'); bump = 0.7; }
    if (step === 'rack' || step === 'clear' || step === 'lock') { start('pull'); if (step === 'rack') start('bolt'); bump = 0.6; }
  }
  function hide() { cv.hidden = lens.hidden = true; carry = 0; if (shift) { shift = 0; scope.style.transform = ''; } k = 0; job = null; view.classList.remove('looking'); }
  function resize(force) { const w = view.clientWidth, hh = view.clientHeight; if (!ready || !w || !hh || (!force && w === W && hh === H)) return; W = w; H = hh; r.setPixelRatio(pr); r.setSize(w, hh, false); for (const c of [cam, gcam]) { c.aspect = w / hh; c.updateProjectionMatrix(); } }

  // ---------------------------------------------------------------- every frame
  // st: { on, step, weapon, lefty, optic, position, breath01, beat, theme, night, dust, flash, edgePx }
  // step = the action the rifle is waiting for, or null when the eyes belong on the sights.
  function frame(dt, st) {
    if (!st.on || !ready) { if (!cv.hidden) hide(); pos = st.position; h = from = to = EYE[pos] || 1; moveT = 9; wallK = 0; return; }
    if (lens.hidden) lens.hidden = false;
    resize(); setTheme(st.theme); for (const a in anim) anim[a] += dt;
    if (lefty !== st.lefty) { lefty = st.lefty; aimPose('mag', 1); }
    if (st.position !== pos) { pos = st.position; from = h; to = EYE[pos] || 1; moveT = 0; }
    moveT += dt; const mv = clamp(moveT / MOVE_S), moving = mv < 1; h = from + (to - from) * ease(mv);
    // Eyes down while the hands work, back up the moment they finish.
    const want = st.step ? 1 : 0; if (st.step) job = st.step; k += (want - k) * (1 - Math.exp(-dt * (want ? 11 : 14))); if (Math.abs(want - k) < 0.004) k = want;
    wallK += ((WALL[pos] ? 1 : 0) - wallK) * (1 - Math.exp(-dt * 7)); if (wallK < 0.004) wallK = 0;
    const need = k > 0 || moving || wallK > 0; if (!need) { carry = 0; if (!cv.hidden) { cv.hidden = true; scope.style.transform = ''; shift = 0; view.classList.remove('looking'); } return; }
    if (cv.hidden) cv.hidden = false; view.classList.toggle('looking', want === 1);
    // Braced on the wall and on the sights nothing moves but your breathing, so half the frames are enough.
    if (k === 0 && !moving) { carry = 0; if (++tick % 2) return; }
    // A slower phone gets a softer picture, not a slower game.
    slow += (dt - slow) * 0.06; if (slow > 0.030 && pr > 0.8) { pr = Math.max(0.75, pr * 0.75); slow = 0.016; if (pr < 1.2) { r.shadowMap.enabled = false; world.userData.sun.castShadow = gun.userData.sun.castShadow = false; near.remove(); } resize(true); }
    // Still crawling at its lightest: this device cannot carry it. Turn off for the session and leave the plain view.
    const at = performance.now(), gap = at - (n.last || at); n.last = at; n.bad = gap > 90 && gap < 1500 ? (n.bad || 0) + 1 : Math.max(0, (n.bad || 0) - 2);
    if (!force && n.bad > 14) { ready = false; state = 'slow'; hide(); wallK = 0; return; }
    const step = Math.sin(mv * Math.PI), up = to > from ? 1 : 0.7, br = st.breath01 || 0, bt = st.beat || 0, side = lefty ? 1 : -1;
    carry = Math.max(k, moving ? clamp(step * 1.5) * 0.92 : 0); if (moving && !st.step && k < 0.05) job = null;
    const look = LOOK * ease(k) + (moving ? step * 0.30 * up : 0);
    cam.position.set(side * -0.02 * step, h + 0.006 * br - 0.02 * step * Math.sin(mv * 14), 0); cam.rotation.set(-look, side * 0.10 * step, side * 0.07 * step + 0.004 * Math.sin(br * 3));
    const f = H / 2 / Math.tan(FOV * Math.PI / 360); shift = Math.tan(look) * f; scope.style.transform = shift > 0.5 ? `translate3d(0,${(-shift).toFixed(1)}px,0) rotate(${(cam.rotation.z * 57.3).toFixed(2)}deg) scale(${(1 + 0.09 * (moving ? step : 0)).toFixed(3)})` : '';
    const g = n.groundMat.uniforms; g.a.value = g.map.value ? clamp(look / 0.12) : 0; g.h.value = h; g.sc.value = 1.1 / Math.pow(h, 0.55); const dim = st.night ? 0.10 + 0.8 * (st.flash || 0) : 1; g.tint.value.setScalar(dim); const tn = GROUND[st.ground] || GROUND.dry; g.tint.value.multiply(tmp.c.set(tn.tint)); g.wet.value += ((tn.wet || 0) - g.wet.value) * 0.2; n.dust.value.set(tn.dust); g.sh.value = h < 0.6 ? carry : carry * 0.45; n.shade.material.opacity = g.a.value * (st.night ? 0.1 : 0.42) * Math.min(1, (LIGHT[theme] || LIGHT.midday).i / 2.5);
    // The wall sits at the support side. On the sights its edge stays outside every target (edgePx); looking down you see all of it.
    const z = 0.62, edge = -((W / 2 - st.edgePx) / f) * z, x = edge + (-0.10 - edge) * Math.max(ease(k) * 0.9, moving ? step : 0); n.wall.visible = wallK > 0;
    n.wall.position.set(lefty ? -x + (1 - wallK) * 0.8 : x - (1 - wallK) * 0.8, 0, -z); n.wall.scale.x = lefty ? -1 : 1; n.wall.rotation.y = side * -0.06;
    if (n.knee) { n.knee.visible = pos === 'kneeling_supported' && look > 0.05; n.knee.position.set(side * 0.13, h - 0.50, -0.36); n.knee.scale.x = lefty ? -1 : 1; }
    n.bags.visible = pos === 'prone_supported' && look > 0.05; n.bags.position.set(side * 0.02, -0.05, -0.50);
    r.toneMappingExposure = n.exp * dim * (st.dust ? 0.9 : 1); cv.style.filter = k < 0.05 && !moving ? 'blur(1.1px)' : '';
    r.clear(); r.render(world, cam); if (carry > 0.01) { r.clearDepth(); r.toneMappingExposure *= 1.35; gunFrame(dt, st, br, bt); r.render(gun, gcam); }
  }
  function gunFrame(dt, st, br, bt) {
    const s = job, w = st.weapon, right = !lefty; bump = Math.max(0, bump - dt * 7);
    const name = s === 'release' && lefty ? 'boltL' : JOB[s] || 'mag'; aimPose(name, 1 - Math.exp(-dt * 13));
    n.rifle.quaternion.copy(pose.q); n.rifle.position.copy(pose.p); n.rifle.position.y += -0.36 * (1 - ease(carry)) + 0.0035 * br + 0.0007 * bt + 0.010 * bump; n.rifle.position.z += 0.05 * (1 - ease(carry));
    if (optic !== st.optic) { optic = st.optic; n.cco.visible = optic === 'red_dot'; n.acog.visible = optic === 'chevron_bdc'; for (const i of n.irons) i.visible = optic === 'irons'; }
    // The bolt follows the engine's rifle; a jam shows as what you would see in the ejection port.
    const jam = w && w.stoppage, stuck = jam === 'double_feed' || jam === 'double_feed_stripped' || jam === 'failure_to_extract' || jam === 'failure_to_eject', back = w && w.bolt === 'locked' ? -0.070 : stuck ? -0.046 : 0;
    const pull = anim.pull != null ? (s === 'lock' || anim.pull < 0.13 ? out3(anim.pull / 0.13) : 1 - clamp((anim.pull - 0.13) / 0.07)) : 0;
    n.boltAt = n.boltAt == null ? back : n.boltAt + (back - n.boltAt) * (1 - Math.exp(-dt * 55)); n.bolt.position.z = n.boltZ + Math.min(n.boltAt, -0.070 * pull); n.ch.position.z = n.chZ - 0.072 * pull;
    n.stuck.visible = !!stuck; if (stuck) { n.stuck.position.set(-0.012, 0.006, -0.010); n.stuck.rotation.set(-0.5, 0.35, 0.2); }
    // Magazine: in the rifle, falling away, or in the support hand on its way up from the pouch.
    const magIn = w && w.magIn != null, hold = !magIn && (s === 'insert'), ins = u('insert', 0.10), m = w && magIn ? w.mags[w.magIn] : null;
    n.fresh = hold ? Math.min(1, (n.fresh || 0) + dt / 0.30) : 0; const away = 1 - out3(n.fresh), H0 = [0.012, -0.108, -0.004];
    n.mag.visible = magIn || hold; n.mag.position.set(0, 0, 0); n.mag.rotation.set(0, 0, 0);
    if (hold) { n.mag.position.set((H0[0] + 0.10 * away), H0[1] - 0.30 * away + 0.004 * br, H0[2] - 0.16 * away); n.mag.rotation.set(0.10 + 0.5 * away, 0, 0.06 + 0.3 * away); }
    else if (ins < 1) n.mag.position.set(H0[0] * (1 - ins), H0[1] * (1 - out3(ins)), 0); else if (magIn && !w.magSeated) n.mag.position.y = -0.012;
    for (const o of n.magTop) o.visible = hold || !m || m.rounds > 0;
    if (lefty && hold) n.mag.position.x *= -1;
    for (const q of falling) { q.t += dt; const d = 4.6 * q.t * q.t; n.drop.position.set((right ? 1 : -1) * 0.03 * q.t, -0.45 * q.t - d, q.hand ? -0.4 * q.t : 0.02 * q.t); n.drop.rotation.set(1.3 * q.t, 0, 1.6 * q.t * (right ? -1 : 1)); if (q.t > 0.55) { n.drop.visible = false; q.dead = 1; } } while (falling.length && falling[0].dead) falling.shift();
    // Hands.
    n.hands.scale.x = lefty ? -1 : 1; const hd = n.hand; for (const q in hd) hd[q].visible = false;
    const press = u('press', 0.10), reach = lefty && (s === 'release' || press < 1); (reach ? hd.reach : hd.grip).visible = true;
    if (hd.reach.visible) hd.reach.position.set(-0.010 * (1 - out3(press)) * (s === 'release' ? 1 : 0), 0, 0);
    const put = (q, x, y, z, rx = 0) => { hd[q].visible = true; hd[q].position.set(x, y, z); hd[q].rotation.set(rx, 0, 0); };
    if (hold) { put('mag', n.mag.position.x * (lefty ? -1 : 1), n.mag.position.y, n.mag.position.z); hd.mag.rotation.set(n.mag.rotation.x, 0, n.mag.rotation.z); }
    else if (ins < 1) put('mag', H0[0] * (1 - ins), n.mag.position.y, 0);
    else if (s === 'rack' || s === 'lock' || s === 'clear') { n.reachK = Math.min(1, (n.reachK || 0) + dt / 0.16); const a = 1 - out3(n.reachK); put('rack', 0.10 * a, -0.10 * a, -0.072 * pull - 0.05 * a); }
    else if (s === 'tap') { const tp = u('tap', 0.12), d = anim.tap != null && anim.tap < 0.3 ? 0.05 * (1 - out3(tp)) : 0.05; put('mag', 0.004, -0.030 - d, 0); }
    else if (s === 'release' && !lefty) { const d = press < 1 ? 0 : 1; n.th = (n.th == null ? 1 : n.th) + ((anim.press != null && anim.press < 0.25 ? 0 : d) - (n.th == null ? 1 : n.th)) * (1 - Math.exp(-dt * 40)); put('catch', 0.010 * n.th, -0.010 * n.th, -0.004 * n.th); }
    else if (s === 'release') put('mag', 0.002, 0.012, 0);
    if (s !== 'rack' && s !== 'lock' && s !== 'clear') n.reachK = 0;
  }
  return { load, frame, act, hide, get ready() { return ready; }, get state() { return state; }, get k() { return carry; }, get wall() { return wallK; }, get busy() { return moveT < MOVE_S; } };
}
