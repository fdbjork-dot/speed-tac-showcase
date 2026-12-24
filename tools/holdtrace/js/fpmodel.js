// A model is one JSON file (fp/build/pack.py) and plain images, so every host serves it and no loader is needed.
export async function loadModel(T, base, name) {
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
