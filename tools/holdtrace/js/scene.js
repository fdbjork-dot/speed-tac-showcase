// Holdtrace — the range, drawn in the same angles the engine scores in.
// Screen x = cx - xMoa * ppm (positive x is LEFT, the engine's convention), screen y = cy - yMoa * ppm.
// Nothing here decides a hit. Targets come from the course; the ground line, emplacements and limits
// come from js/engine/daily.js, so what you see lines up with what is scored.

// The day's light. Visual only; picked from the date so everyone sees the same range.
export const THEMES = {
  dusk: { name: 'Dusk', sky: ['#2c4466', '#6f8aa3', '#c9b597', '#ecc58e'], sun: { x: 250, y: 64, c: '255,214,150', a: 0.75, r: 260 }, cloud: '255,232,205', clouds: 1,
    far: ['#6c7592', '#a7a198'], mid: ['#6a5f5f', '#9a8670'], near: ['#9c8160', '#b39770'], haze: ['240,210,165', 0.55], desert: ['#c8ab7c', '#a98b60'],
    berm: ['#c49a66', '#9f774c', '#7c5b3a'], floor: ['#b39567', '#9d8156', '#86693f', '#6b532f'], grade: 'rgba(255,170,90,0.05)', shadow: { dir: 1, len: 0.9, a: 0.32 }, vig: 0.42, motes: '255,232,190' },
  dawn: { name: 'Dawn', sky: ['#3b3f6e', '#8e8db5', '#e6b4a8', '#f7d2a6'], sun: { x: -260, y: 40, c: '255,200,170', a: 0.7, r: 240 }, cloud: '255,214,214', clouds: 1,
    far: ['#666892', '#b2a2a8'], mid: ['#5c5366', '#958082'], near: ['#94786a', '#ad927c'], haze: ['245,205,190', 0.6], desert: ['#c9a98a', '#a88a6c'],
    berm: ['#c09276', '#9a7258', '#77563e'], floor: ['#b0947a', '#9a7e62', '#82684a', '#665238'], grade: 'rgba(255,160,150,0.05)', shadow: { dir: -1, len: 1.1, a: 0.3 }, vig: 0.4, motes: '255,220,210' },
  midday: { name: 'Midday', sky: ['#2f6fb5', '#5d9ad6', '#a9c9e3', '#e3e6dc'], sun: { x: 40, y: 140, c: '255,255,240', a: 0.5, r: 180 }, cloud: '255,255,255', clouds: 0.8,
    far: ['#6f84a4', '#b9c2c6'], mid: ['#7a6e64', '#ab977e'], near: ['#b0946c', '#c6aa80'], haze: ['235,235,225', 0.45], desert: ['#d8bf90', '#c2a474'],
    berm: ['#d2ab76', '#b08656', '#8c6a42'], floor: ['#c9ab79', '#b39466', '#9a7b4f', '#7d6239'], grade: 'rgba(255,250,230,0.04)', shadow: { dir: 0.25, len: 0.18, a: 0.38 }, vig: 0.3, motes: '255,255,240' },
  overcast: { name: 'Overcast', sky: ['#59606a', '#7f868d', '#a7aaa8', '#c2c0b6'], sun: null, cloud: '215,215,212', clouds: 2.4,
    far: ['#767b83', '#a5a49d'], mid: ['#6a6561', '#8f8779'], near: ['#8f8068', '#a8977c'], haze: ['205,205,198', 0.6], desert: ['#b5a487', '#9f8e70'],
    berm: ['#a99073', '#8b7357', '#6c5940'], floor: ['#a3916f', '#8f7d5d', '#786749', '#5e5038'], grade: 'rgba(160,170,180,0.05)', shadow: { dir: 0, len: 0.05, a: 0.12 }, vig: 0.36, motes: '230,230,225' },
};
export function themeForKey(key) {
  let h = 2166136261; for (const ch of String(key)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const names = ['dusk', 'dawn', 'midday', 'overcast', 'dusk', 'midday'];
  return names[(h >>> 0) % names.length];
}

// The day's dirt. A look and nothing else: the same for everyone on a date, and it changes no hit, dust puff or
// score. mul is laid over the photo's ground in multiply, patchy where the ground is wet.
export const GROUNDS = {
  dry:  { name: 'Dry ground', mul: null },
  damp: { name: 'Damp after rain', mul: [176, 158, 146], patch: 0.5 },
  pale: { name: 'Pale dust', lift: [236, 226, 206], amt: 0.16 },
  red:  { name: 'Red dirt', mul: [255, 222, 200], patch: 0.15 },
};
export function groundForKey(key) {
  let h = 5381; for (const ch of 'ground:' + key) h = Math.imul(h, 33) ^ ch.charCodeAt(0);
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return ['dry', 'damp', 'pale', 'dry', 'red', 'damp'][(h >>> 0) % 6];
}

// Per plate: the ground color where the lane lies (for berms and mounds), sky top and ground bottom
// (to extend past the photo's edge), and which way the real sun throws shadows.
const PLATE = {
  midday:   { ground: [149, 130, 106], top: [95, 128, 178], bottom: [190, 167, 133], lum: 1.0, shadow: { dir: 1, len: 0.35, a: 0.34 } },
  dusk:     { ground: [169, 142, 87],  top: [183, 197, 200], bottom: [146, 130, 109], lum: 0.95, shadow: { dir: -1, len: 1.0, a: 0.34 } },
  dawn:     { ground: [76, 65, 52],    top: [169, 180, 195], bottom: [66, 59, 50],    lum: 0.62, own: 1.15, shadow: { dir: -1, len: 1.1, a: 0.22 } },
  overcast: { ground: [88, 84, 77],    top: [205, 209, 215], bottom: [88, 81, 70],    lum: 0.72, own: 1.2, shadow: { dir: 1, len: 0.4, a: 0.14 } },
};
const PLATE_MOA = { w: 720, h: 270, horizon: 0.4396 };   // the plate's size in the game's angles
export function createScene(E) {
  const plates = {}; let tKey = 'dusk', gKey = 'dry';
  let T = THEMES.dusk;
  const D = E.DAILY, L = D.lane_limit_moa, LANE_W = L * 2;
  const rng = E.createSeededRng(9137);
  const rnd = (a, b) => a + (b - a) * rng();
  const HZ = D.horizon_rise_moa / 2 + 9;            // the horizon line, MOA above the sight line
  const gy = (m) => E.dailyGroundYMoa(m);
  const BACK = gy(D.backstop_m), BACK_TOP = BACK + D.backstop_height_moa;
  const EMPL = E.dailyEmplacements();
  // Target size follows the difficulty. The emplacements keep their places; only their size changes.
  function setDifficulty(id) { for (const n of E.dailyEmplacements(id)) { const e = EMPL.find((p) => p.id === n.id); if (e) Object.assign(e, n); } cacheKey = ''; win = null; }

  // 1D value noise for ridgelines.
  function noise1(seed) {
    const r = E.createSeededRng(seed), pts = Array.from({ length: 512 }, () => r());
    const at = (x) => { const i = Math.floor(x), f = x - i, a = pts[((i % 512) + 512) % 512], b = pts[(((i + 1) % 512) + 512) % 512]; const u = f * f * (3 - 2 * f); return a + (b - a) * u; };
    return (x, oct = 4) => { let v = 0, amp = 1, fr = 1, n = 0; for (let o = 0; o < oct; o++) { v += at(x * fr) * amp; n += amp; amp *= 0.5; fr *= 2.1; } return v / n; };
  }
  const nFar = noise1(11), nMid = noise1(23), nNear = noise1(37), nBerm = noise1(51);
  const ridge = (n, x, scale, lo, hi, sharp = 1) => { const v = n(x / scale); return lo + (hi - lo) * Math.pow(v, sharp); };

  // Fixed scenery, made once.
  const clouds = Array.from({ length: 9 }, () => ({ x: rnd(-700, 700), y: rnd(58, 125), w: rnd(50, 140), h: rnd(7, 16), a: rnd(0.18, 0.4) }));
  const saguaros = [];
  for (let i = 0; i < 26; i++) {
    const side = rng() < 0.5 ? -1 : 1, x = side * rnd(L + 40, 900), d = rnd(380, 1400);
    saguaros.push({ x, d, h: rnd(8, 13), arms: Math.floor(rnd(0, 3.99)), seed: rng() });
  }
  // A few inside the lane, far behind the backstop, peeking over it.
  for (let i = 0; i < 4; i++) saguaros.push({ x: rnd(-L, L), d: rnd(900, 1600), h: rnd(10, 14), arms: Math.floor(rnd(1, 3.99)), seed: rng() });
  saguaros.sort((a, b) => b.d - a.d);
  const scrub = Array.from({ length: 300 }, () => { const d = Math.pow(rng(), 1.3) * 270 + 45; return { x: rnd(-700, 700), d, r: rnd(0.3, 0.8), tone: rng() }; }).sort((a, b) => b.d - a.d);
  const farScrub = Array.from({ length: 140 }, () => ({ x: rnd(-900, 900), y: rnd(BACK_TOP + 0.5, HZ - 0.3), r: rnd(0.25, 0.8) }));
  const tufts = Array.from({ length: 120 }, () => ({ x: rnd(-600, 600), d: rnd(14, 48), hgt: rnd(0.5, 1), lean: rnd(-0.4, 0.4), tone: rng() })).sort((a, b) => b.d - a.d);
  const stones = Array.from({ length: 70 }, () => ({ x: rnd(-500, 500), d: rnd(22, 120), r: rnd(0.25, 0.7) }));

  // Ground y and size scale at a distance (sizes are drawn at the same scale targets are).
  const scaleAt = (m) => 3438 * E.RANGE.target_scale / Math.max(5, m);       // MOA per metre at distance m
  // Beyond the backstop the floor climbs to the horizon, squeezing far distances.
  const gyFar = (d) => BACK_TOP + (HZ - BACK_TOP) * (1 - Math.exp(-(d - D.backstop_m) / 500));

  let speckle = null;
  function makeSpeckle() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = E.createSeededRng(77);
    for (let i = 0; i < 900; i++) { const v = r(); g.fillStyle = v < 0.5 ? `rgba(60,40,20,${0.05 + r() * 0.1})` : `rgba(255,236,200,${0.04 + r() * 0.08})`; g.fillRect(r() * 128, r() * 128, 1 + r() * 1.6, 1 + r() * 1.6); }
    return c;
  }

  // Fine grain at the screen's own pixel size. Laid over the photo it gives the eye something sharp to hold at
  // any zoom, so the ground through the 4x reads as dirt and not as a blown-up picture.
  let grain = null;
  function makeGrain() {
    const c = document.createElement('canvas'); c.width = c.height = 192; const g = c.getContext('2d'), im = g.createImageData(192, 192), r = E.createSeededRng(4242);
    for (let i = 0; i < 192 * 192; i++) { const a = r(), b = r(), v = 128 + (a + b - 1) * 150; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = Math.max(0, Math.min(255, v)); im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); return c;
  }
  function setGround(name) { const k = GROUNDS[name] ? name : 'dry'; if (k !== gKey) { gKey = k; cacheKey = ''; win = null; } }
  // The berms and mounds are drawn, not photographed, so they take the day's color too.
  const dirt = (c) => { const G = GROUNDS[gKey]; return G.mul ? c.map((v, i) => Math.round(v * (1 + (G.mul[i] / 255 - 1) * 0.9 * soak()))) : G.lift ? c.map((v, i) => Math.round(v + (G.lift[i] - v) * G.amt)) : c; };
  // Already dark under cloud or at dawn: wet dirt goes only a little darker there, so a far target still stands out.
  const soak = () => (plates[tKey] && PLATE[tKey].lum < 0.8 ? 0.28 : 1);
  function drawGround(ctx, v, hzY) {
    const G = GROUNDS[gKey], k0 = soak(), { w, h, cx, ppm } = v; if (!G.mul && !G.lift) return; const top = hzY + 3 * ppm, full = hzY + 14 * ppm;     // fades in below the far hills
    ctx.save(); ctx.globalCompositeOperation = G.mul ? 'multiply' : 'source-over'; const c = G.mul ? G.mul.map((v2) => Math.round(255 + (v2 - 255) * k0)) : G.lift, a1 = G.mul ? 1 : G.amt, g = ctx.createLinearGradient(0, top, 0, full);
    g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(1, `rgba(${c},${a1})`); ctx.fillStyle = g; ctx.fillRect(0, top, w, h - top);
    if (G.patch) { const r = E.createSeededRng(611); for (let i = 0; i < 70; i++) { const y = top + Math.pow(r(), 1.5) * (h - top) * 1.02, x = cx + (r() - 0.5) * 760 * ppm, s = (y - hzY) / Math.max(1, h - hzY), rw = (14 + r() * 46) * ppm * (0.35 + s), a = k0 * G.patch * (0.18 + r() * 0.4) * Math.min(1, (y - top) / (full - top)); if (x + rw < 0 || x - rw > w) continue;
      ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.13 + 0.1 * s); const q = ctx.createRadialGradient(0, 0, 0, 0, 0, rw), d = c.map((k) => Math.round(k * 0.72)); q.addColorStop(0, `rgba(${d},${a})`); q.addColorStop(0.65, `rgba(${d},${a * 0.8})`); q.addColorStop(1, `rgba(${d},0)`); ctx.fillStyle = q; ctx.beginPath(); ctx.arc(0, 0, rw, 0, 6.283); ctx.fill(); ctx.restore(); } }
    ctx.restore();
  }
  // ---------------------------------------------------------------- world (static)
  function drawWorld(ctx, v) {
    const { w, h, cx, cy, ppm } = v, X = (x) => cx - x * ppm, Y = (y) => cy - y * ppm;
    const xL = (cx - w - 40) / ppm, xR = (cx + 40) / ppm;      // MOA visible: from x=xR (left edge) .. to x=xL (right edge), as numbers
    const xMin = Math.min((cx - w) / ppm, (cx - 0) / ppm) - 20, xMax = Math.max((cx - w) / ppm, cx / ppm) + 20;
    const hzY = Y(HZ), P = plates[tKey], PI = PLATE[tKey];
    let g; const step = Math.max(2, 5 / Math.max(0.4, ppm));
    if (P) {
      const pw = PLATE_MOA.w * ppm, ph = PLATE_MOA.h * ppm, px0 = cx - pw / 2, py0 = hzY - ph * PLATE_MOA.horizon;
      ctx.fillStyle = `rgb(${PI.top})`; ctx.fillRect(0, 0, w, Math.max(0, py0) + 1); ctx.fillStyle = `rgb(${PI.bottom})`; ctx.fillRect(0, py0 + ph - 1, w, Math.max(0, h - py0 - ph) + 2);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(P, px0, py0, pw, ph);
      // Past the photo's sides: its own edge columns, stretched.
      if (px0 > 0) ctx.drawImage(P, 0, 0, 4, P.height, 0, py0, px0 + 1, ph); if (px0 + pw < w) ctx.drawImage(P, P.width - 4, 0, 4, P.height, px0 + pw - 1, py0, w - px0 - pw + 2, ph);
      drawGround(ctx, v, hzY);
      { grain ||= makeGrain(); const sc = ctx.getTransform().a || 1, pat = ctx.createPattern(grain, 'repeat');
        if (pat && pat.setTransform) { pat.setTransform(new DOMMatrix().scale(1 / sc)); ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = pat;
          ctx.globalAlpha = 0.035; ctx.fillRect(0, 0, w, hzY); ctx.globalAlpha = 0.24; ctx.fillRect(0, hzY, w, h - hzY); ctx.restore(); } }
    } else {
    // Sky: deep blue up high to a warm haze at the horizon. Golden hour, sun low on the left.
    const sky = ctx.createLinearGradient(0, Y(150), 0, hzY);
    sky.addColorStop(0, T.sky[0]); sky.addColorStop(0.45, T.sky[1]); sky.addColorStop(0.8, T.sky[2]); sky.addColorStop(1, T.sky[3]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, hzY + 1);
    if (T.sun) { const sx = X(T.sun.x), sy = Y(T.sun.y); g = ctx.createRadialGradient(sx, sy, 0, sx, sy, T.sun.r * ppm);
      g.addColorStop(0, `rgba(255,248,230,${Math.min(1, T.sun.a + 0.2)})`); g.addColorStop(0.04, `rgba(${T.sun.c},${T.sun.a})`); g.addColorStop(0.22, `rgba(${T.sun.c},${T.sun.a * 0.37})`); g.addColorStop(1, `rgba(${T.sun.c},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, hzY + 1); }
    for (const c of clouds) {
      if (X(c.x) < -c.w * ppm * 1.5 || X(c.x) > w + c.w * ppm * 1.5) continue;
      const cg = ctx.createRadialGradient(X(c.x), Y(c.y), 0, X(c.x), Y(c.y), c.w * ppm);
      cg.addColorStop(0, `rgba(${T.cloud},${Math.min(0.9, c.a * T.clouds)})`); cg.addColorStop(1, `rgba(${T.cloud},0)`);
      ctx.save(); ctx.translate(X(c.x), Y(c.y)); ctx.scale(1, c.h / c.w); ctx.translate(-X(c.x), -Y(c.y)); ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(X(c.x), Y(c.y), c.w * ppm, 0, 6.283); ctx.fill(); ctx.restore();
    }
    // Three ridgelines, hazier the further they are.
    const ridgeFill = (n, scale, lo, hi, sharp, colTop, colBot, base) => {
      ctx.beginPath(); ctx.moveTo(-2, Y(base));
      for (let x = xMax; x >= xMin; x -= step) ctx.lineTo(X(x), Y(base + ridge(n, x, scale, lo, hi, sharp)));
      ctx.lineTo(w + 2, Y(base)); ctx.closePath();
      const rg = ctx.createLinearGradient(0, Y(base + hi), 0, Y(base)); rg.addColorStop(0, colTop); rg.addColorStop(1, colBot); ctx.fillStyle = rg; ctx.fill();
    };
    ridgeFill(nFar, 95, 5, 58, 1.8, T.far[0], T.far[1], HZ - 1);
    ridgeFill(nMid, 48, 1, 20, 1.6, T.mid[0], T.mid[1], HZ - 1);
    ridgeFill(nNear, 26, 0, 6, 1.2, T.near[0], T.near[1], HZ - 1.2);
    // Haze band along the horizon.
    g = ctx.createLinearGradient(0, Y(HZ + 9), 0, Y(HZ - 2)); g.addColorStop(0, `rgba(${T.haze[0]},0)`); g.addColorStop(1, `rgba(${T.haze[0]},${T.haze[1]})`);
    ctx.fillStyle = g; ctx.fillRect(0, Y(HZ + 9), w, Y(HZ - 2) - Y(HZ + 9));
    // The desert floor beyond the backstop.
    g = ctx.createLinearGradient(0, hzY, 0, Y(BACK)); g.addColorStop(0, T.desert[0]); g.addColorStop(1, T.desert[1]);
    ctx.fillStyle = g; ctx.fillRect(0, hzY - 1, w, Y(BACK) - hzY + 2);
    for (const s of farScrub) { const px = X(s.x); if (px < -4 || px > w + 4) continue; ctx.fillStyle = 'rgba(92,90,58,0.55)'; ctx.beginPath(); ctx.ellipse(px, Y(s.y), s.r * ppm * 1.4, s.r * ppm * 0.7, 0, 0, 6.283); ctx.fill(); }
    for (const s of saguaros) drawSaguaro(ctx, X, Y, s, ppm, w);
    // The backstop berm, the full width of the range, lit from the left.
    ctx.beginPath(); ctx.moveTo(-2, Y(BACK - 1));
    for (let x = xMax; x >= xMin; x -= step) { const e = Math.abs(x) > 520 ? Math.max(0, 1 - (Math.abs(x) - 520) / 120) : 1; ctx.lineTo(X(x), Y(BACK + (D.backstop_height_moa - 1.6 + 2.4 * nBerm(x / 30, 3)) * e)); }
    ctx.lineTo(w + 2, Y(BACK - 1)); ctx.closePath();
    g = ctx.createLinearGradient(0, Y(BACK_TOP + 1.5), 0, Y(BACK)); g.addColorStop(0, T.berm[0]); g.addColorStop(0.35, T.berm[1]); g.addColorStop(1, T.berm[2]);
    ctx.fillStyle = g; ctx.fill();
    if (!speckle) speckle = makeSpeckle();
    const pat = ctx.createPattern(speckle, 'repeat'); ctx.save(); ctx.clip(); ctx.globalAlpha = 0.8; ctx.fillStyle = pat; ctx.fillRect(0, Y(BACK_TOP + 2), w, Y(BACK) - Y(BACK_TOP + 2)); ctx.restore();
    // Rain and impact streaks down the berm face.
    ctx.strokeStyle = 'rgba(80,55,32,0.18)'; ctx.lineWidth = 1;
    for (let x = Math.floor(xMin / 9) * 9; x <= xMax; x += 9) { const px = X(x + 4 * nBerm(x, 2)); ctx.beginPath(); ctx.moveTo(px, Y(BACK + 6 + 2 * nBerm(x / 3, 2))); ctx.lineTo(px + 1, Y(BACK + 0.6)); ctx.stroke(); }
    // The range floor, from the backstop to your feet.
    g = ctx.createLinearGradient(0, Y(BACK), 0, h); g.addColorStop(0, T.floor[0]); g.addColorStop(0.25, T.floor[1]); g.addColorStop(0.6, T.floor[2]); g.addColorStop(1, T.floor[3]);
    ctx.fillStyle = g; ctx.fillRect(0, Y(BACK) - 0.5, w, h - Y(BACK) + 1);
    ctx.save(); ctx.beginPath(); ctx.rect(0, Y(BACK), w, h - Y(BACK)); ctx.clip(); ctx.globalAlpha = 0.65; ctx.fillStyle = pat; ctx.fillRect(0, Y(BACK), w, h - Y(BACK)); ctx.restore();
    }
    drawShack(ctx, X, Y, ppm, w);
    // Low berms across the lane at every target row: the targets stand behind them.
    if (!P) for (const m of [...D.distances_m].reverse()) {
      const y0 = gy(m), bh = Math.max(0.6, 0.18 * scaleAt(m) * 0.35);
      ctx.beginPath(); ctx.moveTo(-2, Y(y0 - bh * 0.4));
      for (let x = xMax; x >= xMin; x -= step * 1.5) ctx.lineTo(X(x), Y(y0 + bh * (0.55 + 0.45 * nBerm(x / 14 + m, 2))));
      ctx.lineTo(w + 2, Y(y0 - bh * 0.4)); ctx.closePath();
      const bg = ctx.createLinearGradient(0, Y(y0 + bh), 0, Y(y0 - bh * 0.4)); if (P) { const c = PI.ground, k = (f) => c.map((v) => Math.round(Math.min(255, v * f))); bg.addColorStop(0, `rgb(${k(1.14)})`); bg.addColorStop(0.5, `rgb(${k(0.92)})`); bg.addColorStop(1, `rgba(${k(0.55)},0.85)`); }
      else { bg.addColorStop(0, '#c9a571'); bg.addColorStop(0.5, '#a5834f'); bg.addColorStop(1, 'rgba(90,66,38,0.9)'); }
      ctx.fillStyle = bg; ctx.fill();
    }
    // Brush, grass and stones, bigger as they get closer. (The photo brings its own.)
    if (!P) for (const s of scrub) { const y = gy(s.d), px = X(s.x), r = Math.min(s.r * scaleAt(s.d) * 0.12, 9 / ppm); if (px < -r * ppm - 4 || px > w + r * ppm + 4) continue;
      ctx.fillStyle = s.tone < 0.5 ? 'rgba(86,86,48,0.8)' : 'rgba(118,108,62,0.75)';
      ctx.beginPath(); ctx.ellipse(px, Y(y + r * 0.35), Math.max(0.8, r * ppm * 1.25), Math.max(0.5, r * ppm * 0.6), 0, 0, 6.283); ctx.fill();
      if (r * ppm > 3) { ctx.strokeStyle = 'rgba(70,70,40,0.7)'; ctx.lineWidth = 1; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(px + k * r * ppm * 0.4, Y(y)); ctx.lineTo(px + k * r * ppm * 0.6, Y(y + r * (1.1 + 0.2 * Math.abs(k)))); ctx.stroke(); } } }
    // Grass tufts close in: a few blades each, swaying a touch in the drawing (static here).
    { const gc = P ? PI.ground : null, tone = (f, al) => `rgba(${gc.map((v) => Math.round(Math.min(255, v * f)))},${al})`;
    if (!P) for (const t of tufts) { const y = Y(gy(t.d)), px = X(t.x), hh = Math.min(26, t.hgt * scaleAt(t.d) * 0.06 * ppm); if (px < -20 || px > w + 20 || y > v.h + 30) continue;
      ctx.strokeStyle = gc ? (t.tone < 0.5 ? tone(0.5, 0.85) : tone(1.12, 0.8)) : t.tone < 0.5 ? 'rgba(96,92,48,0.85)' : 'rgba(132,118,64,0.8)'; ctx.lineWidth = Math.max(1, hh * 0.08);
      for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(px + k * hh * 0.12, y); ctx.quadraticCurveTo(px + k * hh * 0.2, y - hh * 0.6, px + k * hh * 0.35 + t.lean * hh, y - hh * (0.75 + 0.25 * Math.cos(k))); ctx.stroke(); } }
    if (!P) for (const s of stones) { const y = gy(s.d), px = X(s.x), r = s.r * scaleAt(s.d) * 0.05; if (px < -10 || px > w + 10) continue;
      ctx.fillStyle = 'rgba(60,46,30,0.3)'; ctx.beginPath(); ctx.ellipse(px + SH().dir * r * ppm * 0.5, Y(y) + 1, Math.max(0.8, r * ppm * 1.1), Math.max(0.4, r * ppm * 0.3), 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = gc ? tone(0.82, 0.95) : 'rgba(140,126,108,0.9)'; ctx.beginPath(); ctx.ellipse(px, Y(y), Math.max(0.8, r * ppm), Math.max(0.5, r * ppm * 0.55), 0, 0, 6.283); ctx.fill();
      if (r * ppm > 1.6) { ctx.fillStyle = 'rgba(255,244,220,0.3)'; ctx.beginPath(); ctx.ellipse(px - SH().dir * r * ppm * 0.25, Y(y) - r * ppm * 0.2, r * ppm * 0.55, r * ppm * 0.22, 0, 0, 6.283); ctx.fill(); } } }
    // Left and right limit stakes on every row of every lane edge, red and white.
    for (let k = -3; k <= 3; k++) for (const sgn of [-1, 1]) {
      const x = k * LANE_W + sgn * L; const px0 = X(x); if (px0 < -30 || px0 > w + 30) continue;
      for (const m of D.distances_m) if (m >= 100) drawStake(ctx, X(x), Y(gy(m)), 0.55 * scaleAt(m) * ppm, k === 0 ? 1 : 0.85);
    }
    // Lane numbers painted on boards along the top of the backstop, one per lane.
    ctx.textAlign = 'center';
    for (let k = -3; k <= 3; k++) { const x = k * LANE_W, px = X(x), bw = 7 * ppm, bh2 = 4.6 * ppm, by = Y(BACK_TOP - 0.6);
      if (px < -bw || px > w + bw || (P && k === 0)) continue;
      ctx.fillStyle = '#3a3626'; ctx.fillRect(px - 0.25 * ppm, by, 0.5 * ppm, 2.2 * ppm);
      ctx.fillStyle = '#ece4cc'; ctx.fillRect(px - bw / 2, by - bh2, bw, bh2); ctx.strokeStyle = '#2b2a1e'; ctx.lineWidth = Math.max(1, 0.3 * ppm); ctx.strokeRect(px - bw / 2, by - bh2, bw, bh2);
      ctx.fillStyle = '#1d2418'; ctx.font = `800 ${Math.max(6, bh2 * 0.82)}px "Barlow Condensed", sans-serif`; ctx.textBaseline = 'middle'; ctx.fillText(String(D.lane_number + k), px, by - bh2 / 2 + 1); }
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }

  // The range shack: a corrugated steel shed with a lean-to tin roof, a water tank and wooden steps,
  // out past the backstop beyond the left limit, where range control keeps the lifter radios. Drawn at
  // true angular size for its distance (no target scale), lit and shadowed by the day's sun, hazed
  // toward the horizon like the rest of the far ground. Scenery only: it sits outside the lane.
  const SHACK = { x: -(L + 30), d: 450, w: 4.2, h: 2.7, depth: 2.6 };
  function drawShack(ctx, X, Y, ppm, w) {
    const S = SHACK, k = 3438 / S.d, base = gyFar(S.d), px = X(S.x), fw = S.w * k * ppm, fh = S.h * k * ppm;
    if (px + fw < -20 || px - fw * 1.6 > w + 20 || fw < 3) return;
    const P = plates[tKey], PI = PLATE[tKey], sd = SH(), lum = P ? PI.lum : 1, py = Y(base);
    // The air between: far things fade toward the ground's own color, mixed into every paint.
    const hz = Math.min(0.4, (S.d - 250) / 900), hc = P ? PI.bottom : T.haze[0].split(',').map(Number);
    const mix = (c, i, f) => Math.round(Math.min(255, c * lum * f) * (1 - hz) + hc[i] * hz);
    const col = (r, g, b, f = 1, a = 1) => `rgba(${mix(r, 0, f)},${mix(g, 1, f)},${mix(b, 2, f)},${a})`;
    // We look at it from the firing line, inside of it, so its lane-side wall shows, foreshortened.
    const sw = S.depth * k * ppm * 0.32, x0 = px - fw / 2, x1 = px + fw / 2, sideX = x1, rise = fh * 0.18;
    const litFront = sd.dir <= 0.3 ? 1.0 : 0.82, litSide = sd.dir > 0.3 ? 0.62 : 0.9;
    ctx.save();
    // Shadow on the ground, thrown the sun's way.
    { const dx = fh * sd.len * sd.dir * 0.9, dy = Math.max(1, fh * 0.08); ctx.fillStyle = `rgba(36,24,12,${(sd.a * 0.9).toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(x0, py); ctx.lineTo(x1 + sw, py); ctx.lineTo(x1 + sw + dx, py + dy); ctx.lineTo(x0 + dx, py + dy); ctx.closePath(); ctx.fill(); }
    // Water tank on a short stand, behind and to the outside.
    { const tx = x0 - fw * 0.28, tr = fw * 0.17, th = fh * 0.95, ty = py - fh * 0.32;
      ctx.strokeStyle = col(70, 66, 58); ctx.lineWidth = Math.max(1, tr * 0.12); ctx.beginPath(); ctx.moveTo(tx - tr * 0.8, py); ctx.lineTo(tx - tr * 0.8, ty); ctx.moveTo(tx + tr * 0.8, py); ctx.lineTo(tx + tr * 0.8, ty); ctx.stroke();
      const tg = ctx.createLinearGradient(tx - tr, 0, tx + tr, 0); tg.addColorStop(0, col(196, 190, 176, sd.dir > 0 ? 1.05 : 0.75)); tg.addColorStop(1, col(120, 116, 106, sd.dir > 0 ? 0.75 : 1.05));
      ctx.fillStyle = tg; ctx.fillRect(tx - tr, ty - th, tr * 2, th); ctx.fillStyle = col(150, 146, 136, 0.9); ctx.beginPath(); ctx.ellipse(tx, ty - th, tr, Math.max(0.6, tr * 0.22), 0, 0, 6.283); ctx.fill();
      ctx.strokeStyle = col(90, 86, 78, 1, 0.6); ctx.lineWidth = Math.max(0.5, tr * 0.06); for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(tx - tr, ty - th * i / 4); ctx.lineTo(tx + tr, ty - th * i / 4); ctx.stroke(); } }
    // Side wall.
    ctx.fillStyle = col(150, 146, 134, litSide); ctx.beginPath(); ctx.moveTo(sideX, py); ctx.lineTo(sideX + sw, py - sw * 0.2); ctx.lineTo(sideX + sw, py - fh - sw * 0.2 + rise * 0.1); ctx.lineTo(sideX, py - fh); ctx.closePath(); ctx.fill();
    // Front wall: corrugated steel, ribs catching the light.
    const fg = ctx.createLinearGradient(0, py - fh, 0, py); fg.addColorStop(0, col(176, 172, 160, litFront)); fg.addColorStop(1, col(132, 126, 112, litFront));
    ctx.fillStyle = fg; ctx.fillRect(x0, py - fh, fw, fh);
    const ribs = Math.max(4, Math.min(28, Math.round(fw / 3)));
    if (fw > 10) { ctx.lineWidth = Math.max(0.5, fw / ribs * 0.22); for (let i = 1; i < ribs; i++) { const rx = x0 + fw * i / ribs; ctx.strokeStyle = i % 2 ? col(90, 86, 78, 1, 0.35) : col(230, 226, 212, 1, 0.25); ctx.beginPath(); ctx.moveTo(rx, py - fh); ctx.lineTo(rx, py); ctx.stroke(); } }
    // Rust bleeding down from the roof line.
    if (fw > 14) { let s = 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); for (let i = 0; i < 7; i++) { const rx = x0 + fw * (0.05 + 0.9 * r()), rl = fh * (0.15 + 0.4 * r()); const rg = ctx.createLinearGradient(0, py - fh, 0, py - fh + rl); rg.addColorStop(0, col(140, 78, 40, 1, 0.45)); rg.addColorStop(1, col(140, 78, 40, 1, 0)); ctx.fillStyle = rg; ctx.fillRect(rx, py - fh, Math.max(1, fw * 0.025), rl); } }
    // Door, a window, a sign board and the wooden steps.
    const dw = fw * 0.22, dh = fh * 0.8, dx0 = x0 + fw * 0.62;
    ctx.fillStyle = col(62, 58, 48); ctx.fillRect(dx0, py - dh, dw, dh); ctx.fillStyle = col(200, 190, 160, 1, 0.5); ctx.fillRect(dx0 + dw * 0.78, py - dh * 0.5, Math.max(0.6, dw * 0.08), Math.max(0.6, dh * 0.05));
    ctx.fillStyle = col(40, 46, 52); ctx.fillRect(x0 + fw * 0.14, py - fh * 0.72, fw * 0.26, fh * 0.28); ctx.strokeStyle = col(210, 204, 186, 1, 0.8); ctx.lineWidth = Math.max(0.5, fw * 0.012); ctx.strokeRect(x0 + fw * 0.14, py - fh * 0.72, fw * 0.26, fh * 0.28);
    ctx.fillStyle = col(214, 206, 180, 1, 0.55); ctx.fillRect(x0 + fw * 0.15, py - fh * 0.7, fw * 0.08, fh * 0.24);
    const sbw = fw * 0.34, sbh = fh * 0.16, sbx = x0 + fw * 0.1, sby = py - fh * 0.98;
    ctx.fillStyle = col(236, 228, 204); ctx.fillRect(sbx, sby, sbw, sbh); ctx.fillStyle = col(178, 46, 30); ctx.fillRect(sbx, sby, sbw, sbh * 0.28);
    if (sbh > 7) { ctx.fillStyle = col(30, 30, 24); ctx.font = `800 ${Math.round(sbh * 0.56)}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('RANGE 7', sbx + sbw / 2, sby + sbh * 0.64); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic'; }
    ctx.fillStyle = col(120, 92, 60, 0.9); ctx.fillRect(dx0 - dw * 0.15, py - fh * 0.1, dw * 1.3, fh * 0.05); ctx.fillRect(dx0 - dw * 0.25, py - fh * 0.05, dw * 1.5, fh * 0.05);
    // Lean-to tin roof with an overhang: pale on top where the sky hits it, a dark drip edge.
    const ov = fw * 0.06, rT = py - fh - rise, rB = py - fh;
    ctx.fillStyle = col(196, 194, 186, 1.02); ctx.beginPath(); ctx.moveTo(x0 - ov, rB + rise * 0.15); ctx.lineTo(x0 - ov, rT); ctx.lineTo(x1 + sw + ov, rT - sw * 0.2); ctx.lineTo(x1 + sw + ov, rB + rise * 0.15 - sw * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = col(64, 60, 54, 1, 0.9); ctx.fillRect(x0 - ov, rB + rise * 0.15 - Math.max(1, rise * 0.25), fw + ov * 2, Math.max(1, rise * 0.25));
    ctx.fillStyle = col(40, 30, 20, 1, 0.22); ctx.fillRect(x0, rB + rise * 0.15, fw, Math.max(1, fh * 0.07));
    // Antenna for the lifter radios.
    ctx.strokeStyle = col(60, 58, 52); ctx.lineWidth = Math.max(0.6, fw * 0.012); ctx.beginPath(); ctx.moveTo(x1 - fw * 0.1, rT); ctx.lineTo(x1 - fw * 0.1, rT - fh * 0.7); ctx.stroke();
    ctx.restore();
  }

  function drawStake(ctx, px, py, H, alpha) {
    const wdt = Math.max(1, H * 0.06), bands = 4;
    ctx.save(); ctx.globalAlpha = alpha;
    for (let i = 0; i < bands; i++) { ctx.fillStyle = i % 2 ? '#f2ede0' : '#c8341f'; ctx.fillRect(px - wdt / 2, py - H * (i + 1) / bands, wdt, H / bands + 0.5); }
    ctx.fillStyle = 'rgba(40,28,16,0.35)'; ctx.fillRect(px + wdt / 2, py - 0.5, H * 0.35, Math.max(1, wdt * 0.5));
    ctx.restore();
  }

  function drawSaguaro(ctx, X, Y, s, ppm, w) {
    const base = gyFar(s.d), k = 3438 / s.d, hh = s.h * k, ww = 0.55 * k, px = X(s.x);
    if (px < -hh * ppm || px > w + hh * ppm) return;
    const haze = Math.min(0.75, (s.d - 300) / 1800);
    ctx.fillStyle = `rgba(${Math.round(64 + 120 * haze)},${Math.round(84 + 100 * haze)},${Math.round(52 + 110 * haze)},0.95)`;
    const lw = Math.max(1, ww * ppm);
    ctx.lineCap = 'round'; ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(px, Y(base)); ctx.lineTo(px, Y(base + hh)); ctx.stroke();
    const arm = (side, at, len) => { const ax = px + side * lw * 1.6, ay = Y(base + hh * at); ctx.beginPath(); ctx.moveTo(px, ay + lw * 0.6); ctx.quadraticCurveTo(ax, ay + lw * 0.6, ax, ay - lw * 0.6); ctx.lineTo(ax, ay - len * hh * ppm); ctx.stroke(); };
    if (s.arms >= 1) arm(1, 0.45 + 0.1 * s.seed, 0.28);
    if (s.arms >= 2) arm(-1, 0.55 - 0.1 * s.seed, 0.22);
    if (s.arms >= 3) arm(1, 0.68, 0.14);
    ctx.lineCap = 'butt';
  }

  // ---------------------------------------------------------------- neighbours
  // Other shooters on lanes either side, on their own schedules. Their targets rise and fall and you
  // hear them fire, a little late and off to the side.
  const neighbours = [-2, -1, 1, 2].map((k) => {
    const r = E.createSeededRng(4000 + k * 31), evs = []; let t = 2 + r() * 3;
    while (t < 400) { const e = EMPL[Math.floor(r() * EMPL.length)], up = 2 + r() * 2.2, hit = r() < (Math.abs(k) === 1 ? 0.78 : 0.68), shotAt = t + 0.6 + r() * (up - 0.8);
      evs.push({ e, upS: t, downS: t + up, hit, shotAt, done: false }); t += up + 0.8 + r() * 2.6; }
    return { k, evs };
  });
  function resetNeighbours() { for (const n of neighbours) for (const e of n.evs) { e.done = false; e.hitAt = null; } }
  // Call each frame with run time; it fires shot callbacks: onShot({ pan, distM, hit }).
  function neighbourTick(rt, onShot) {
    for (const n of neighbours) for (const e of n.evs) {
      if (!e.done && rt >= e.shotAt && rt <= e.downS) { e.done = true; if (e.hit) e.hitAt = e.shotAt + 0.15 + e.e.distanceM / 900; onShot && onShot({ pan: Math.sign(n.k) * Math.min(1, 0.45 * Math.abs(n.k)), lane: n.k, distM: e.e.distanceM, hit: e.hit }); }
    }
  }

  // ---------------------------------------------------------------- targets
  const ease = (u) => 1 - Math.pow(1 - u, 3);
  // One target: rises, stands, twitches when hit and falls back. state: { up01, fall01, twitch }
  let tgPat = null;
  function drawSilhouette(ctx, X, Y, ppm, tg, xOff, st, opts) {
    const hw = tg.halfWidthMoa, hh = tg.halfHeightMoa, base = tg.yMoa - hh, sm = (tg.type || (tg.distanceM <= 100 ? 'small' : 'full')) === 'small';
    const shim = tg.distanceM >= 200 ? Math.sin(opts.t * 7.3 + tg.xMoa) * (T.name === 'Midday' ? 0.3 : 0.12) * (tg.distanceM / 300) : 0;
    const x = tg.xMoa + xOff + shim + (st.twitch || 0) * Math.max(0.6, hw * 0.08);
    const rise = ease(Math.min(1, st.up01)), fall = st.fall01 || 0, ang = fall * Math.PI / 2;
    const k = rise * Math.cos(ang); if (k <= 0.01) return;
    const H = hh * 2 * k, top = base + H, px = X(x), pb = Y(base);
    const P = (fx, fy) => [px - fx * hw * ppm, Y(top - fy * H)];
    // Long golden-hour shadow, cast to the right and a little toward you.
    { const sd = SH(), dx = H * ppm * sd.len * sd.dir, dy = H * ppm * Math.min(0.1, 0.03 + sd.len * 0.06);
      ctx.fillStyle = `rgba(40,26,12,${(sd.a * k).toFixed(3)})`; ctx.beginPath();
      ctx.moveTo(px - hw * ppm, pb); ctx.lineTo(px + hw * ppm, pb); ctx.lineTo(px + hw * ppm + dx, pb + dy); ctx.lineTo(px - hw * ppm + dx, pb + dy); ctx.closePath(); ctx.fill(); }
    // Where it meets the ground: a soft dark seat, so it stands on the range instead of floating on it.
    { const ww = hw * ppm * 1.25, hh2 = Math.max(1.2, hw * ppm * 0.14), ag = ctx.createRadialGradient(px, pb, 0, px, pb, ww); ag.addColorStop(0, `rgba(22,14,6,${(0.42 * k).toFixed(3)})`); ag.addColorStop(1, 'rgba(22,14,6,0)');
      ctx.save(); ctx.translate(px, pb); ctx.scale(1, hh2 / ww); ctx.translate(-px, -pb); ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(px, pb, ww, 0, 6.283); ctx.fill(); ctx.restore(); }
    // The silhouette: head and shoulders up close, a full torso further out. Olive drab, rounded like molded plastic:
    // bright on the sun side, a core shadow past the middle, a little light bounced back on the far edge.
    ctx.beginPath(); silhouettePath(ctx, P, sm);
    const sdir = SH().dir, shade = 1 - 0.45 * fall, lg = ctx.createLinearGradient(px - sdir * hw * ppm, 0, px + sdir * hw * ppm, 0);
    // Lanes alternate color, like a real range: your lane olive drab, the lanes beside you tan, so
    // you never mistake a neighbour's target for yours.
    const nb = opts.nb && (Math.abs(opts.nb) % 2 === 1);
    const c1 = nb ? (st.flash > 0 ? [190, 168, 128] : [164, 140, 100]) : st.flash > 0 ? [96, 112, 74] : [70, 84, 50], c2 = nb ? [112, 92, 62] : [44, 54, 32];
    if (plates[tKey]) { // On the dark photos the plastic catches the sky, so a true-size target still stands out from the brush (qa/sweep_all.py tone).
      const L = PLATE[tKey].own || PLATE[tKey].lum; for (let i = 0; i < 3; i++) { c1[i] = Math.round(c1[i] * L); c2[i] = Math.round(c2[i] * L); } }
    { const fl = 30 * (st.flash || 0), col = (c, f, add = 0) => `rgb(${Math.round(Math.min(255, c[0] * f * shade + add))},${Math.round(Math.min(255, c[1] * f * shade + add))},${Math.round(Math.min(255, c[2] * f * shade))})`;
      lg.addColorStop(0, col(c1, 1.16, fl)); lg.addColorStop(0.22, col(c1, 1.0, fl)); lg.addColorStop(0.62, col(c2, 1.0)); lg.addColorStop(0.86, col(c2, 0.8)); lg.addColorStop(1, col(c2, 1.08)); }
    ctx.fillStyle = lg; ctx.fill(); ctx.strokeStyle = 'rgba(20,26,14,0.55)'; ctx.lineWidth = Math.max(0.6, ppm * 0.08); ctx.stroke();
    // Molded plastic, not a flat shape: a sheen from the sky, a lit edge on the sun side, a dark edge
    // away from it, and the wear of a target that has been shot before.
    const wpx = hw * ppm;
    if (wpx > 5) { const sd = SH(), topY = Y(top), lw = Math.max(1, Math.min(4, wpx * 0.04));
      ctx.save(); ctx.beginPath(); silhouettePath(ctx, P, sm); ctx.clip();
      const sg = ctx.createLinearGradient(0, topY, 0, pb); sg.addColorStop(0, 'rgba(255,255,240,0.16)'); sg.addColorStop(0.35, 'rgba(255,255,240,0.03)'); sg.addColorStop(1, 'rgba(0,0,0,0.22)'); ctx.fillStyle = sg; ctx.fillRect(px - wpx - 2, topY - 2, wpx * 2 + 4, pb - topY + 4);
      { const hx2 = px - sdir * wpx * 0.14, hy2 = topY + (pb - topY) * (sm ? 0.2 : 0.11), hr2 = wpx * (sm ? 0.5 : 0.42), hg = ctx.createRadialGradient(hx2, hy2, 0, hx2, hy2, hr2); hg.addColorStop(0, 'rgba(255,250,225,0.2)'); hg.addColorStop(1, 'rgba(255,250,225,0)'); ctx.fillStyle = hg; ctx.fillRect(hx2 - hr2, hy2 - hr2, hr2 * 2, hr2 * 2); }
      if (!speckle) speckle = makeSpeckle(); tgPat ||= ctx.createPattern(speckle, 'repeat'); if (tgPat) { ctx.globalAlpha = 0.22; ctx.fillStyle = tgPat; ctx.fillRect(px - wpx - 2, topY - 2, wpx * 2 + 4, pb - topY + 4); ctx.globalAlpha = 1; }
      ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(255,238,200,0.3)'; ctx.save(); ctx.translate(sd.dir * lw * 0.9, lw * 0.5); ctx.beginPath(); silhouettePath(ctx, P, sm); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.save(); ctx.translate(-sd.dir * lw * 0.9, -lw * 0.4); ctx.beginPath(); silhouettePath(ctx, P, sm); ctx.stroke(); ctx.restore();
      if (wpx > 9 && !fall) { let h0 = ((tg.emplacement ?? tg.id ?? 1) * 2654435761 + (opts.nb || 0) * 97) >>> 0; const r = () => ((h0 = (h0 * 1664525 + 1013904223) >>> 0) / 4294967296);
        for (let i = 0; i < 3; i++) { const ox = (r() * 2 - 1) * 0.7 * wpx, oy = topY + (0.25 + r() * 0.7) * (pb - topY), rr = Math.max(0.6, wpx * 0.02);
          ctx.fillStyle = 'rgba(14,16,10,0.6)'; ctx.beginPath(); ctx.arc(px + ox, oy, rr, 0, 6.283); ctx.fill(); ctx.strokeStyle = 'rgba(190,196,160,0.22)'; ctx.lineWidth = Math.max(0.4, rr * 0.5); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(200,205,170,0.09)'; ctx.lineWidth = Math.max(0.5, wpx * 0.008); for (let i = 0; i < 6; i++) { const ox = (r() * 2 - 1) * 0.6 * wpx, oy = topY + (0.3 + r() * 0.6) * (pb - topY), l = wpx * (0.05 + r() * 0.12), a = r() * 3; ctx.beginPath(); ctx.moveTo(px + ox, oy); ctx.lineTo(px + ox + Math.cos(a) * l, oy + Math.sin(a) * l); ctx.stroke(); } }
      ctx.restore(); }
    // Fresh bullet holes: dark, with a pale torn rim.
    if (st.holes) for (const hole of st.holes) { const hr = Math.max(1, 0.28 * ppm), hx = X(x + hole.x), hy = Y(tg.yMoa + hole.y * k); ctx.fillStyle = 'rgba(8,9,6,0.97)'; ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 6.283); ctx.fill();
      if (hr > 1.4) { ctx.strokeStyle = 'rgba(205,212,180,0.6)'; ctx.lineWidth = Math.max(0.6, hr * 0.35); ctx.beginPath(); ctx.arc(hx, hy, hr * 1.15, 0, 6.283); ctx.stroke(); } }
    // The center zone: a faint lighter patch, full points inside it.
    if (opts.centerR && !fall && rise > 0.98) {
      ctx.strokeStyle = 'rgba(220,226,190,0.28)'; ctx.lineWidth = Math.max(0.8, ppm * 0.14);
      ctx.beginPath(); ctx.arc(px, Y(tg.yMoa), opts.centerR * ppm, 0, 6.283); ctx.stroke();
      ctx.fillStyle = 'rgba(220,226,190,0.09)'; ctx.fill();
    }
    // The air between you and the target: further out it loses contrast toward the ground's color.
    { const hz = Math.min(0.95, Math.max(0, Math.min(0.4, (tg.distanceM - 100) / 500)) + weatherHaze * Math.max(0, Math.min(1, (tg.distanceM - 60) / 190))) * k * (1 - fall);
      if (hz > 0.01) { const q = PLATE[tKey] || PLATE.midday, c = q.own ? q.bottom.map((v, i) => Math.round(v + (q.top[i] - v) * 0.35 * (1 - weatherHaze))) : q.bottom; ctx.save(); ctx.globalAlpha = hz; ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.beginPath(); silhouettePath(ctx, P, sm); ctx.fill(); ctx.restore(); } }
  }
  // The outline is the engine's (E.SILHOUETTES), so what you see is exactly what scores.
  function silhouettePath(ctx, P, small) {
    const poly = E.SILHOUETTES[small ? 'small' : 'full'];
    poly.forEach(([fx, fy], i) => { const [a, b] = P(fx, fy); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.closePath();
  }
  // The earth mound in front of an emplacement, covering the lifter.
  let moundPat = null;
  function drawMound(ctx, X, Y, ppm, e, xOff) {
    const hw = e.halfWidthMoa * 1.45, hh = Math.max(0.6, e.halfHeightMoa * 0.16), px = X(e.xMoa + xOff), py = Y(e.groundYMoa), W = hw * ppm, Hh = hh * ppm, sd = SH();
    const c = plates[tKey] ? dirt(PLATE[tKey].ground) : [176, 140, 92], k = (f) => c.map((v) => Math.round(Math.min(255, v * f)));
    // A pushed-up dirt berm: an uneven crest, and a foot that fades into the ground instead of ending on a line.
    const N = 18, seed = 40 + e.xMoa * 0.37 + e.distanceM * 0.11 + xOff * 0.013, top = (u) => py - Hh * Math.pow(Math.max(0, 1 - u * u), 0.75) * (0.86 + 0.28 * nBerm(seed + u * 2.3, 3));
    const path = () => { ctx.beginPath(); ctx.moveTo(px - W, py + Hh * 0.9); for (let i = 0; i <= N; i++) { const u = -1 + 2 * i / N; ctx.lineTo(px + u * W, top(u)); } ctx.lineTo(px + W, py + Hh * 0.9); ctx.closePath(); };
    const mg = ctx.createLinearGradient(0, py - Hh, 0, py + Hh * 0.9); mg.addColorStop(0, `rgb(${k(1.16)})`); mg.addColorStop(0.45, `rgb(${k(0.92)})`); mg.addColorStop(0.75, `rgba(${k(0.8)},0.75)`); mg.addColorStop(1, `rgba(${k(0.78)},0)`);
    path(); ctx.fillStyle = mg; ctx.fill();
    if (W > 6) { ctx.save(); path(); ctx.clip();
      // Sun on one shoulder, shade on the other, grit over all of it.
      const sg = ctx.createLinearGradient(px - sd.dir * W, 0, px + sd.dir * W, 0); sg.addColorStop(0, 'rgba(255,238,200,0.16)'); sg.addColorStop(0.5, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(20,10,0,0.26)'); ctx.fillStyle = sg; ctx.fillRect(px - W, py - Hh * 1.2, W * 2, Hh * 1.7);
      if (!speckle) speckle = makeSpeckle(); moundPat ||= ctx.createPattern(speckle, 'repeat'); if (moundPat) { ctx.globalAlpha = 0.55; ctx.fillStyle = moundPat; ctx.fillRect(px - W, py - Hh * 1.2, W * 2, Hh * 1.5); ctx.globalAlpha = 1; }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,242,210,0.22)'; ctx.lineWidth = Math.max(0.7, Math.min(2, Hh * 0.1)); ctx.beginPath(); for (let i = 3; i <= N - 3; i++) { const u = -1 + 2 * i / N, x = px + u * W, y = top(u) + ctx.lineWidth * 0.5; i === 3 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); }
  }

  // Draw every lane's targets and mounds, far to near. own: [{ tg, st }] for your lane's live targets.
  function drawTargets(ctx, v, own, rt, opts = {}) {
    const { w, cx, cy, ppm } = v, X = (x) => cx - x * ppm, Y = (y) => cy - y * ppm;
    const list = [];
    for (const e of EMPL) for (let k = -2; k <= 2; k++) { const px = X(e.xMoa + k * LANE_W); if (px < -e.halfWidthMoa * ppm * 2 || px > w + e.halfWidthMoa * ppm * 2) continue; list.push({ kind: 'mound', e, k, d: e.distanceM }); }
    for (const n of neighbours) for (const ev of n.evs) { if (rt < ev.upS || rt > ev.downS + 0.4) continue; const px = X(ev.e.xMoa + n.k * LANE_W); if (px < -60 || px > w + 60) continue; list.push({ kind: 'nb', ev, k: n.k, d: ev.e.distanceM }); }
    for (const o of own) list.push({ kind: 'own', o, d: o.tg.distanceM });
    list.sort((a, b) => b.d - a.d || (a.kind === 'mound' ? 1 : -1));
    for (const it of list) {
      if (it.kind === 'mound') drawMound(ctx, X, Y, ppm, it.e, it.k * LANE_W);
      else if (it.kind === 'nb') { const ev = it.ev, up01 = (rt - ev.upS) / 0.22, fall01 = ev.hitAt != null && rt > ev.hitAt ? Math.min(1, (rt - ev.hitAt) / 0.2) : rt > ev.downS ? Math.min(1, (rt - ev.downS) / 0.25) : 0;
        drawSilhouette(ctx, X, Y, ppm, ev.e, it.k * LANE_W, { up01, fall01 }, { t: rt, nb: it.k }); }
      else drawSilhouette(ctx, X, Y, ppm, it.o.tg, 0, it.o.st, { t: rt, centerR: it.o.centerR });
    }
    // Re-draw the mound fronts for your own targets so they cover the lifters.
    for (const o of own) { const e = EMPL.find((p) => p.id === o.tg.emplacement); if (e) drawMound(ctx, X, Y, ppm, e, 0); }
  }

  // ---------------------------------------------------------------- life
  // Birds crossing at dawn and dusk, a dust devil on the far desert at midday. windMph tilts the devil.
  function drawLife(ctx, v, t, windMph = 0) {
    const { w, cx, cy, ppm } = v, X = (x) => cx - x * ppm, Y = (y) => cy - y * ppm;
    if (T.name === 'Dawn' || T.name === 'Dusk') {
      for (let i = 0; i < 5; i++) { const per = 70 + i * 11, u = ((t + i * 23) % per) / per, x = 420 - u * 840 + i * 9, y = 70 + i * 6 + Math.sin(u * 9 + i) * 3, px = X(x), py = Y(y);
        if (px < -20 || px > w + 20) continue; const flap = Math.sin(t * 7 + i * 1.7), s = 3.2 + (i % 2);
        ctx.strokeStyle = 'rgba(30,26,30,0.7)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(px - s * 1.6, py - flap * s); ctx.quadraticCurveTo(px - s * 0.6, py - s * 0.6, px, py); ctx.quadraticCurveTo(px + s * 0.6, py - s * 0.6, px + s * 1.6, py - flap * s); ctx.stroke(); }
    }
    if (T.name === 'Midday') {
      const u = (t % 90) / 90, x = -380 + u * 760, base = BACK_TOP + (HZ - BACK_TOP) * 0.55, px = X(x); if (px > -60 && px < w + 60) {
        for (let k = 0; k < 14; k++) { const hgt = k / 14, rr = (2 + hgt * 7) * ppm * 0.6, sw = Math.sin(t * 3 + k * 0.7) * rr * 0.4 + windMph * hgt * 1.2 * ppm;
          ctx.fillStyle = `rgba(214,190,150,${0.11 * (1 - hgt * 0.6)})`; ctx.beginPath(); ctx.ellipse(px + sw, Y(base + hgt * 22), rr, rr * 0.45, 0, 0, 6.283); ctx.fill(); } }
    }
  }

  // ---------------------------------------------------------------- wind flags
  // Range flags on poles at 100, 200 and 300 m by each limit. They stream downwind: limp in no wind,
  // straight out from about 12 mph. windMph > 0 blows right to left, so the flag points left.
  // The wind the engine is flying the bullet in, for the mirage and the dust. Set every frame by the page.
  // Weather: how much the air hides with distance (0 clear, about 0.95 a dust storm).
  let weatherHaze = 0; function setWeather(h) { weatherHaze = Math.max(0, Math.min(0.95, h || 0)); }
  let windMph = 0; function setWind(m) { windMph = Number.isFinite(m) ? m : 0; }
  // Dust on the wind: thin streaks that cross the lane at the wind's own speed for their distance.
  const WISPS = (() => { const r = E.createSeededRng(4242); return Array.from({ length: 16 }, () => ({ x0: (r() - 0.5) * 2, d: 70 + r() * 260, ph: r() * 40, len: 0.6 + r() * 0.9 })); })();
  function drawWind(ctx, v, t) {
    const mph = windMph; if (Math.abs(mph) < 1.5) return; const { w, cx, cy, ppm } = v, span = (w / ppm) + 80, c = (PLATE[tKey] || PLATE.midday).bottom;
    ctx.save(); ctx.lineCap = 'round';
    for (const p of WISPS) { const moaPerS = (mph * 0.447 / p.d) * 3438, life = ((t * 0.22 + p.ph) % 1), xm = ((((p.x0 * span / 2 + moaPerS * (t + p.ph)) % span) + span) % span) - span / 2;
      const px = cx - xm * ppm + (cx - w / 2) * 0, py = cy - gy(p.d) * ppm - 1.5, L = Math.min(46, Math.abs(moaPerS) * 0.09 * ppm * p.len + 6), al = Math.min(0.26, Math.abs(mph) / 42) * Math.sin(life * Math.PI) * (p.d < 150 ? 1 : 0.7);
      if (al < 0.01) continue; ctx.strokeStyle = `rgba(${Math.min(255, c[0] + 50)},${Math.min(255, c[1] + 45)},${Math.min(255, c[2] + 35)},${al.toFixed(3)})`; ctx.lineWidth = Math.max(1, 2.4 * (120 / p.d));
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.sign(mph) * -L, py - 1); ctx.stroke(); }
    ctx.restore();
  }
  function drawFlags(ctx, v, windMph, t) {
    const { w, cx, cy, ppm } = v, X = (x) => cx - x * ppm, Y = (y) => cy - y * ppm;
    const str = Math.min(1, Math.abs(windMph) / 12), dir = windMph >= 0 ? 1 : -1;
    for (const [m, inset] of [[150, 30], [300, 8]]) for (const sgn of [-1, 1]) {
      const x = sgn * (L - inset), px = X(x); if (px < -40 || px > w + 40) continue;
      const sc = scaleAt(m) * ppm, poleH = sc * 0.95, fw = sc * 0.42, fh = sc * 0.2, base = Y(gy(m)), topY = base - poleH;
      ctx.strokeStyle = '#3b3a33'; ctx.lineWidth = Math.max(1, sc * 0.03); ctx.beginPath(); ctx.moveTo(px, base); ctx.lineTo(px, topY); ctx.stroke();
      const ang = (1 - str) * 1.35;                        // 0 = straight out, 1.35 rad = hanging
      const flap = (0.15 + 0.85 * str) * Math.sin(t * (4 + 6 * str) + m), pts = 8;
      ctx.beginPath(); ctx.moveTo(px, topY);
      for (let i = 1; i <= pts; i++) { const u = i / pts, ox = -dir * fw * u * Math.cos(ang), oy = fw * u * Math.sin(ang) + Math.sin(u * 3.2 + t * 7) * fh * 0.25 * flap * u; ctx.lineTo(px + ox, topY + oy); }
      for (let i = pts; i >= 0; i--) { const u = i / pts, ox = -dir * fw * u * Math.cos(ang) - Math.sin(ang) * fh * 0 , oy = fw * u * Math.sin(ang) + fh * (1 - 0.35 * u) + Math.sin(u * 3.2 + t * 7 + 0.6) * fh * 0.25 * flap * u; ctx.lineTo(px + ox + (ang > 0.9 ? dir * fh * 0.2 : 0), topY + oy); }
      ctx.closePath(); ctx.fillStyle = '#d0402a'; ctx.fill(); ctx.strokeStyle = 'rgba(80,20,10,0.6)'; ctx.lineWidth = 1; ctx.stroke();
    }
  }

  // ---------------------------------------------------------------- foreground and light
  // What is right in front of you depends on the position: sandbags prone supported, dirt and grass
  // prone unsupported, a barricade post kneeling, the barricade's top rail standing. Slight parallax.
  function drawForeground(ctx, v, pan, position = 'kneeling_supported') {
    if (position === 'none') return;     // the first person view draws the wall itself
    const { w, h } = v, sx = -pan * 0.35;
    ctx.save();
    if (position === 'prone_supported') {
      const top = h - 70, bagW = 80, bagH = 34;
      for (let row = 0; row < 3; row++) { const yy = top + row * (bagH - 10), off = (row % 2) * bagW / 2 + sx % bagW;
        for (let x = -bagW * 2 + off; x < w + bagW; x += bagW - 6) { const g = ctx.createLinearGradient(0, yy, 0, yy + bagH); g.addColorStop(0, row ? '#6e5c3e' : '#8f7a52'); g.addColorStop(1, '#3f3322');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x + bagW / 2, yy + bagH / 2, bagW / 2, bagH / 2, 0, 0, 6.283); ctx.fill();
          ctx.strokeStyle = 'rgba(30,22,12,0.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + bagW * 0.2, yy + bagH * 0.35); ctx.lineTo(x + bagW * 0.8, yy + bagH * 0.3); ctx.stroke(); } }
    } else if (position === 'prone_unsupported') {
      const g = ctx.createLinearGradient(0, h - 90, 0, h); g.addColorStop(0, 'rgba(90,70,40,0)'); g.addColorStop(0.4, '#6a5232'); g.addColorStop(1, '#3d2f1c'); ctx.fillStyle = g; ctx.fillRect(0, h - 90, w, 90);
      ctx.strokeStyle = 'rgba(74,72,38,0.9)'; ctx.lineWidth = 2;
      for (let i = 0; i < 40; i++) { const x = ((i * 37.7 + sx * 1.4) % (w + 40) + w + 40) % (w + 40) - 20, hh = 18 + (i * 13) % 26; ctx.beginPath(); ctx.moveTo(x, h); ctx.quadraticCurveTo(x + 4, h - hh * 0.6, x + 8 * Math.sin(i), h - hh); ctx.stroke(); }
    } else if (position === 'kneeling_supported') {
      // The barricade post you are braced on: at the very edge of your eye, low, never in the picture.
      const px = -10 + sx * 0.4, top = h * 0.7, g = ctx.createLinearGradient(px - 22, 0, px + 22, 0); g.addColorStop(0, '#2e2314'); g.addColorStop(0.6, '#5a4429'); g.addColorStop(1, '#2a2012');
      ctx.globalAlpha = 0.85; ctx.fillStyle = g; ctx.fillRect(px - 22, top, 44, h - top); ctx.fillStyle = '#6a5236'; ctx.fillRect(px - 24, top - 6, 48, 7); ctx.globalAlpha = 1;
    } else if (position === 'standing_unsupported') {
      // Nothing to lean on: just the ground falling away in front of you.
      const g = ctx.createLinearGradient(0, h - 40, 0, h); g.addColorStop(0, 'rgba(60,46,28,0)'); g.addColorStop(1, 'rgba(60,46,28,0.6)'); ctx.fillStyle = g; ctx.fillRect(0, h - 40, w, 40);
    } else {
      const top = h - 54, g = ctx.createLinearGradient(0, top, 0, h); g.addColorStop(0, '#7d6141'); g.addColorStop(0.15, '#5e4729'); g.addColorStop(1, '#2c2114');
      ctx.fillStyle = g; ctx.fillRect(0, top, w, 54); ctx.fillStyle = 'rgba(255,230,180,0.12)'; ctx.fillRect(0, top, w, 3);
      ctx.strokeStyle = 'rgba(20,14,6,0.4)'; for (let x = (sx % 120) - 120; x < w; x += 120) { ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, h); ctx.stroke(); }
    }
    ctx.restore();
  }
  // Warm grade, haze and a soft vignette over everything.
  function drawGrade(ctx, v, t) {
    const { w, h } = v;
    let g = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.35, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(10,6,2,${T.vig})`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = T.grade; ctx.fillRect(0, 0, w, h);
    // Dust motes drifting in the low sun.
    for (let i = 0; i < 18; i++) { const px = ((i * 97.3 + t * (6 + i % 5)) % (w + 40)) - 20, py = (i * 53.7 + Math.sin(t * 0.6 + i) * 12) % (h * 0.8);
      ctx.fillStyle = `rgba(${T.motes},${0.06 + 0.06 * Math.sin(t + i)})`; ctx.beginPath(); ctx.arc(px, py, 0.9 + (i % 3) * 0.4, 0, 6.283); ctx.fill(); }
  }

  // ---------------------------------------------------------------- cache
  // The static world changes only with the view size, so it is drawn once into an offscreen canvas
  // wide enough to cover every way the view can turn.
  let cache = null, cacheKey = '';
  // A window of the world at any scale (the 4x tube), cached and only redrawn when the window moves
  // past its margin. rect: the screen area that must be covered.
  let win = null;
  function blitWindow(ctx, v, rect, dpr, margin = 70, t = null) {
    const key = `${v.ppm.toFixed(3)}:${dpr}:${T.name}:${Math.round(rect.w)}x${Math.round(rect.h)}`;
    const ok = win && win.key === key && rect.x >= v.cx - win.cxc && rect.y >= v.cy - win.cyc && rect.x + rect.w <= v.cx - win.cxc + win.W && rect.y + rect.h <= v.cy - win.cyc + win.H;
    if (!ok) {
      const W = Math.ceil(rect.w + margin * 2), H = Math.ceil(rect.h + margin * 2), c = (win && win.c) || document.createElement('canvas');
      c.width = Math.ceil(W * dpr); c.height = Math.ceil(H * dpr); const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cxc = v.cx - (rect.x - margin), cyc = v.cy - (rect.y - margin);
      drawWorld(g, { w: W, h: H, cx: cxc, cy: cyc, ppm: v.ppm });
      win = { c, key, cxc, cyc, W, H };
    }
    ctx.drawImage(win.c, v.cx - win.cxc, v.cy - win.cyc, win.W, win.H);
    mirageRows(ctx, v, t, win.c, v.cx - win.cxc, v.cy - win.cyc, win.W, win.H);
  }
  // Mirage: the air over hot ground boils, and far things swim. Strongest at midday, at distance and
  // through magnification. Thin rows of the cached picture are drawn again, nudged sideways.
  // src: the cached canvas; (dx, dy, dw, dh): where it sits on screen.
  function mirageRows(ctx, v, t, src, dx, dy, dw, dh) {
    const k0 = { midday: 1, dusk: 0.5, dawn: 0.28, overcast: 0.22 }[tKey] ?? 0.5, yTop = Math.max(0, dy, v.cy - (HZ - 3) * v.ppm), yBot = Math.min(v.h, dy + dh, v.cy - gy(100) * v.ppm);
    if (t == null || yBot <= yTop) return; const sh = Math.max(2, Math.min(6, v.ppm * 0.9)), amp = k0 * Math.min(3.2, 0.5 + v.ppm * 0.22), ky = src.height / dh;
    for (let y = yTop; y < yBot; y += sh) { const u = 1 - (y - yTop) / (yBot - yTop), a = amp * (0.15 + 0.85 * u * u);
      // In a crosswind the mirage leans and runs downwind (+ wind blows right to left, so it runs left on screen).
      const lean = -Math.max(-1, Math.min(1, windMph / 9)) * a * (0.9 + 0.5 * Math.sin(y * 0.37 + t * 3.1));
      const off = lean + a * (1 - 0.45 * Math.min(1, Math.abs(windMph) / 9)) * (0.6 * Math.sin(y * 0.61 + t * 8.3) + 0.4 * Math.sin(y * 0.23 - t * 5.1 + 1.7));
      if (Math.abs(off) < 0.15) continue; ctx.drawImage(src, 0, (y - dy) * ky, src.width, sh * ky, dx + off, y, dw, sh); }
  }
  function blitWorld(ctx, v, maxPanPx, dpr, t = null) {
    const key = `${v.w}x${v.h}@${v.ppm.toFixed(3)}:${dpr}:${T.name}`;
    if (key !== cacheKey) {
      const cw = Math.ceil(v.w + maxPanPx * 2), c = cache || document.createElement('canvas');
      c.width = Math.ceil(cw * dpr); c.height = Math.ceil(v.h * dpr); const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawWorld(g, { w: cw, h: v.h, cx: cw / 2, cy: v.cy, ppm: v.ppm });
      cache = c; cacheKey = key;
    }
    const cw = cache.width / dpr, ox = v.cx - cw / 2;
    ctx.drawImage(cache, ox, 0, cw, v.h);
    mirageRows(ctx, v, t, cache, ox, 0, cw, v.h);
  }

  const SH = () => (plates[tKey] ? PLATE[tKey].shadow : T.shadow);
  function setTheme(name) { tKey = THEMES[name] ? name : 'dusk'; T = THEMES[tKey]; }
  // Photo plates: a real place behind the lane. Sky, mountains and ground are a photograph (CC0 Poly
  // Haven captures); the lane furniture and targets are drawn on top in the photo's own colors.
  function loadPlates(base) { if (!base) return; for (const k of Object.keys(PLATE)) { const im = new Image(); im.onload = () => { plates[k] = im; cacheKey = ''; win = null; }; im.src = base + 'plate_' + k + '.jpg'; } }
  // Cloud shadows sliding over the range floor on the sunny lights: the ground is never one flat brightness.
  // Scenery only. They pass under the targets and change nothing the engine sees.
  const cloudSh = [{ x0: -260, d: 95, w: 150, sp: 3.1 }, { x0: 120, d: 170, w: 210, sp: 2.4 }, { x0: 420, d: 260, w: 260, sp: 1.9 }, { x0: -520, d: 320, w: 300, sp: 1.6 }];
  function drawCloudShadows(ctx, v, t) {
    if (!(tKey === 'midday' || tKey === 'dusk') || weatherHaze > 0.2) return;
    const { w, cx, cy, ppm } = v, X = (x) => cx - x * ppm, Y = (y) => cy - y * ppm, span = 1500;
    for (const c of cloudSh) { const x = ((c.x0 + t * c.sp * (windMph >= 0 ? -1 : 1) + span * 10.5) % span) - span / 2, px = X(x), py = Y(gy(c.d)), rw = c.w * ppm, rh = Math.max(3, (gy(c.d * 0.82) - gy(c.d)) * -ppm * 2.2);
      if (px + rw < 0 || px - rw > w) continue;
      ctx.save(); ctx.translate(px, py); ctx.scale(1, Math.abs(rh) / rw); const g = ctx.createRadialGradient(0, 0, rw * 0.2, 0, 0, rw); g.addColorStop(0, 'rgba(28,20,34,0.17)'); g.addColorStop(0.7, 'rgba(28,20,34,0.09)'); g.addColorStop(1, 'rgba(28,20,34,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rw, 0, 6.283); ctx.fill(); ctx.restore(); }
  }
  return { drawCloudShadows, setGround, get ground() { return gKey; }, setTheme, setDifficulty, setWind, setWeather, drawWind, loadPlates, get photo() { return !!plates[tKey]; }, get theme() { return T; }, drawWorld, blitWorld, blitWindow, drawTargets, drawForeground, drawFlags, drawLife, drawGrade, neighbourTick, resetNeighbours, horizonMoa: HZ, laneWidth: LANE_W, emplacements: EMPL };
}
