// The brass on the results: one case for every target you hit, poured out and left where it lands. Real little
// bodies: two ends held a case apart, bumping along their length. Picture only; the count is the engine's.
export const CASE = { len: 40, r: 5.2 };
export function createPile({ count, w, h, seed = 7 }) {
  let s = seed * 9301 + 49297; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; rnd(); rnd();
  const L = CASE.len - 2 * CASE.r, R = CASE.r, all = []; let t = 0, made = 0, still = 0; const every = Math.min(0.09, 2.4 / Math.max(1, count));
  const pt = (x, y, vx, vy) => ({ x, y, px: x - vx, py: y - vy });
  function drop() { const a = rnd() * 6.283, x = w * (0.5 + (rnd() - 0.5) * 0.26), y = -24 - rnd() * 20, vx = (rnd() - 0.5) * 1.6, sp = (rnd() - 0.5) * 1.6; all.push({ a: pt(x - Math.cos(a) * L / 2, y - Math.sin(a) * L / 2, vx, 2 + sp), b: pt(x + Math.cos(a) * L / 2, y + Math.sin(a) * L / 2, vx, 2 - sp), n: made++, hit: 0 }); }
  const fix = (p) => { if (p.x < R) p.x = R; if (p.x > w - R) p.x = w - R; if (p.y > h - R) { p.y = h - R; p.px += (p.x - p.px) * 0.6; } };   // the floor grips a little
  function hold(c) { const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y, d = Math.hypot(dx, dy) || 1, k = (d - L) / d / 2; c.a.x += dx * k; c.a.y += dy * k; c.b.x -= dx * k; c.b.y -= dy * k; }
  // Closest points between two cases; push them apart, more at whichever end is nearer the contact.
  function bump(p, q) {
    const ux = p.b.x - p.a.x, uy = p.b.y - p.a.y, vx = q.b.x - q.a.x, vy = q.b.y - q.a.y, wx = p.a.x - q.a.x, wy = p.a.y - q.a.y, A = ux * ux + uy * uy, B = ux * vx + uy * vy, C = vx * vx + vy * vy, D = ux * wx + uy * wy, E = vx * wx + vy * wy, den = A * C - B * B; const cl = (v) => Math.max(0, Math.min(1, v));
    let i = den > 1e-6 ? cl((B * E - C * D) / den) : 0.5, j = cl((B * i + E) / C); i = cl((B * j - D) / A);
    const nx = p.a.x + ux * i - q.a.x - vx * j, ny = p.a.y + uy * i - q.a.y - vy * j, d = Math.hypot(nx, ny); if (d >= 2 * R) return 0;
    const o = (2 * R - d) / 2 * 0.9, X = (d > 1e-4 ? nx / d : 0) * o, Y = (d > 1e-4 ? ny / d : -1) * o; const m1 = (1 - i) * (1 - i) + i * i, m2 = (1 - j) * (1 - j) + j * j;
    p.a.x += X * (1 - i) / m1; p.a.y += Y * (1 - i) / m1; p.b.x += X * i / m1; p.b.y += Y * i / m1; q.a.x -= X * (1 - j) / m2; q.a.y -= Y * (1 - j) / m2; q.b.x -= X * j / m2; q.b.y -= Y * j / m2;
    // Brass on brass grips: touching cases lose their speed against each other, so they heap instead of flowing into rows.
    let ax = 0, ay = 0; const four = [p.a, p.b, q.a, q.b]; for (const e of four) { ax += (e.x - e.px) / 4; ay += (e.y - e.py) / 4; } for (const e of four) { e.px += (e.x - e.px - ax) * 0.16; e.py += (e.y - e.py - ay) * 0.16; } return 2 * R - d;
  }
  // One 1/120 s step. onLand(n, strength) the first time a case touches anything.
  function step(onLand) {
    t += 1 / 120; const calmS = t - count * every - 0.7, damp = calmS > 0 ? Math.max(0.72, 0.992 - calmS * 0.12) : 0.992, pull = 0.105 * (0.45 + 0.55 * Math.min(1, damp / 0.992)); while (made < count && t > made * every) drop(); let move = 0;
    for (const c of all) for (const p of [c.a, c.b]) { let vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp; const v = Math.hypot(vx, vy); if (v > 7) { vx *= 7 / v; vy *= 7 / v; } if (v < 0.035) { vx *= 0.4; vy *= 0.4; } p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + pull; move = Math.max(move, v); }
    for (let k = 0; k < 6; k++) { for (let i = 0; i < all.length; i++) { const p = all[i]; for (let j = i + 1; j < all.length; j++) { const q = all[j]; if (Math.abs((p.a.x + p.b.x) - (q.a.x + q.b.x)) > 2 * CASE.len || Math.abs((p.a.y + p.b.y) - (q.a.y + q.b.y)) > 2 * CASE.len) continue; if (bump(p, q) > 0) for (const c of [p, q]) if (!c.hit) { c.hit = 1; onLand?.(c.n, 1); } } } for (const c of all) { hold(c); if (!c.hit && Math.max(c.a.y, c.b.y) > h - R) { c.hit = 1; onLand?.(c.n, 1); } fix(c.a); fix(c.b); } }
    still = made >= count && move < 0.16 ? still + 1 : 0;
  }
  return { get cases() { return all; }, get done() { return made >= count && (still > 30 || t > 14); }, step,     
    kick(x) { still = 0; t = Math.min(t, count * every + 1.2); for (const c of all) { const m = (c.a.x + c.b.x) / 2 - x, k = 0.9 + Math.exp(-m * m / 5000) * 2.5; for (const p of [c.a, c.b]) { p.py = p.y + k * (0.6 + rnd() * 0.8); p.px = p.x - Math.sign(m || 1) * k * 0.4 * rnd(); } } } };
}

const REST = 17;   // the frame of the tumble that lies side on; art.neck is where its neck points (radians)
export function mountBrass({ box, art, audio, buzz }) {
  const cv = box.querySelector('canvas'), note = box.querySelector('p'), calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches; let pile = null, raf = 0, dull = [], acc = 0, last = 0, clinks = 0, started = false, want = null, W = 0, H = 0;
  function draw() {
    const k = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(W * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); } const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
    let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1412'); g.addColorStop(1, '#1d2b26'); c.fillStyle = g; c.fillRect(0, 0, W, H); g = c.createRadialGradient(W / 2, H, 10, W / 2, H, W * 0.6); g.addColorStop(0, 'rgba(255,206,120,.16)'); g.addColorStop(1, 'rgba(255,206,120,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (pile) for (const q of pile.cases) { const x = (q.a.x + q.b.x) / 2, y = (q.a.y + q.b.y) / 2, a = Math.atan2(q.b.y - q.a.y, q.b.x - q.a.x), im = art[dull[q.n] ? 'dull' : 'sooty'], z = CASE.len / art.len; c.save(); c.translate(x, y + 3); c.fillStyle = 'rgba(0,0,0,.34)'; c.rotate(a); c.beginPath(); c.ellipse(0, 0, CASE.len / 2, CASE.r, 0, 0, 7); c.fill(); c.restore();
      c.save(); c.translate(x, y); c.rotate(a - art.neck); if (im.naturalWidth) c.drawImage(im, (REST % 6) * 128, Math.floor(REST / 6) * 128, 128, 128, -art.cx * z, -art.cy * z, 128 * z, 128 * z); c.restore(); }
    c.fillStyle = 'rgba(255,240,205,.18)'; c.fillRect(0, H - 1, W, 1);
  }
  const land = () => { if (clinks++ < 26) audio.brass?.(Math.random(), 0.55); };
  function frame(now) { raf = 0; acc = Math.min(0.05, acc + (now - last) / 1000); last = now; while (acc > 1 / 120) { pile.step(land); acc -= 1 / 120; } draw(); if (!pile.done && !box.closest('[hidden]')) raf = requestAnimationFrame(frame); }
  // Poured the first time the tray is really on screen: before that it has no size.
  function run() { if (started || !want) return; W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return; started = true; pile = createPile({ ...want, w: W, h: H }); if (calm()) { for (let i = 0; i < 1700 && !pile.done; i++) pile.step(); draw(); return; } last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); }
  new IntersectionObserver((e) => { if (e.some((q) => q.isIntersecting && q.intersectionRatio > 0.5)) run(); }, { threshold: [0, 0.55] }).observe(cv);
  cv.addEventListener('click', (e) => { if (!pile || !started || calm()) return; clinks = 8; pile.kick(e.clientX - cv.getBoundingClientRect().left); for (let i = 0; i < 4; i++) setTimeout(() => audio.brass?.(Math.random(), 0.7), 60 + i * 70); buzz(12); if (!raf) { last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); } });
  // marks: the engine's result per target, 1 center, 2 edge, 0 miss.
  return { show(marks) { cancelAnimationFrame(raf); raf = 0; const hits = marks.filter(Boolean); dull = hits.map((m) => m === 2); clinks = 0; started = false; box.hidden = !hits.length; pile = want = null; cv.width = cv.width; if (!hits.length) return; const edge = dull.filter(Boolean).length; note.textContent = `${hits.length} ${hits.length === 1 ? 'case, for the one you hit' : 'cases, one for every hit'}.${edge && edge < hits.length ? ` Burnt necks hit center, the ${edge === 1 ? 'plain one' : edge + ' plain ones'} caught the edge.` : ''}`;
      want = { count: hits.length, seed: hits.length * 31 + edge }; },
    get state() { return pile && { n: pile.cases.length, done: pile.done }; }, hide() { box.hidden = true; } };
}
// The tumbling case in flight: 24 frames for one turn.
export function loadBrass(base) { const im = (n) => { const q = new Image(); q.src = `${base}brass_${n}.webp`; return q; }; return { sooty: im('sooty'), dull: im('dull'), len: 105, neck: 0.052, cx: 61, cy: 63 }; }
export function drawTumble(c, im, x, y, turn, size) { const f = ((Math.floor(turn / 6.2832 * 24) % 24) + 24) % 24; c.drawImage(im, (f % 6) * 128, Math.floor(f / 6) * 128, 128, 128, x - size / 2, y - size / 2, size, size); }
