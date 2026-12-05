// Holdtrace — the range, drawn in the same angles the engine scores in.
// Screen x = cx - xMoa * ppm (positive x is LEFT, the engine's convention), screen y = cy - yMoa * ppm.
// Nothing here decides a hit. Targets come from the course; the ground line, emplacements and limits
// come from js/engine/daily.js, so what you see lines up with what is scored.

export function createScene(E) {
  const D = E.DAILY, L = D.lane_limit_moa, LANE_W = L * 2;
  const rng = E.createSeededRng(9137);
  const rnd = (a, b) => a + (b - a) * rng();
  const HZ = D.horizon_rise_moa / 2 + 9;            // the horizon line, MOA above the sight line
  const gy = (m) => E.dailyGroundYMoa(m);
  const BACK = gy(D.backstop_m), BACK_TOP = BACK + D.backstop_height_moa;
  const EMPL = E.dailyEmplacements();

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
  const scrub = Array.from({ length: 260 }, () => { const d = Math.pow(rng(), 1.6) * 300 + 22; return { x: rnd(-700, 700), d, r: rnd(0.35, 1.0), tone: rng() }; }).sort((a, b) => b.d - a.d);
  const farScrub = Array.from({ length: 140 }, () => ({ x: rnd(-900, 900), y: rnd(BACK_TOP + 0.5, HZ - 0.3), r: rnd(0.25, 0.8) }));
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

  // ---------------------------------------------------------------- world (static)
  function drawWorld(ctx, v) {
    const { w, h, cx, cy, ppm } = v, X = (x) => cx - x * ppm, Y = (y) => cy - y * ppm;
    const xL = (cx - w - 40) / ppm, xR = (cx + 40) / ppm;      // MOA visible: from x=xR (left edge) .. to x=xL (right edge), as numbers
    const xMin = Math.min((cx - w) / ppm, (cx - 0) / ppm) - 20, xMax = Math.max((cx - w) / ppm, cx / ppm) + 20;
    const hzY = Y(HZ);
    // Sky: deep blue up high to a warm haze at the horizon. Golden hour, sun low on the left.
    const sky = ctx.createLinearGradient(0, Y(150), 0, hzY);
    sky.addColorStop(0, '#2c4466'); sky.addColorStop(0.45, '#6f8aa3'); sky.addColorStop(0.8, '#c9b597'); sky.addColorStop(1, '#ecc58e');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, hzY + 1);
    const sx = X(250), sy = Y(64);
    let g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 260 * ppm);
    g.addColorStop(0, 'rgba(255,236,190,0.95)'); g.addColorStop(0.04, 'rgba(255,214,150,0.75)'); g.addColorStop(0.22, 'rgba(255,186,110,0.28)'); g.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, hzY + 1);
    for (const c of clouds) {
      if (X(c.x) < -c.w * ppm * 1.5 || X(c.x) > w + c.w * ppm * 1.5) continue;
      const cg = ctx.createRadialGradient(X(c.x), Y(c.y), 0, X(c.x), Y(c.y), c.w * ppm);
      cg.addColorStop(0, `rgba(255,232,205,${c.a})`); cg.addColorStop(1, 'rgba(255,232,205,0)');
      ctx.save(); ctx.translate(X(c.x), Y(c.y)); ctx.scale(1, c.h / c.w); ctx.translate(-X(c.x), -Y(c.y)); ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(X(c.x), Y(c.y), c.w * ppm, 0, 6.283); ctx.fill(); ctx.restore();
    }
    // Three ridgelines, hazier the further they are.
    const step = Math.max(2, 5 / Math.max(0.4, ppm));
    const ridgeFill = (n, scale, lo, hi, sharp, colTop, colBot, base) => {
      ctx.beginPath(); ctx.moveTo(-2, Y(base));
      for (let x = xMax; x >= xMin; x -= step) ctx.lineTo(X(x), Y(base + ridge(n, x, scale, lo, hi, sharp)));
      ctx.lineTo(w + 2, Y(base)); ctx.closePath();
      const rg = ctx.createLinearGradient(0, Y(base + hi), 0, Y(base)); rg.addColorStop(0, colTop); rg.addColorStop(1, colBot); ctx.fillStyle = rg; ctx.fill();
    };
    ridgeFill(nFar, 260, 4, 40, 1.6, '#8f97ad', '#b8b3a8', HZ - 1);
    ridgeFill(nMid, 140, 1, 19, 1.3, '#7b6f6d', '#a6927a', HZ - 1);
    ridgeFill(nNear, 70, 0, 6, 1.0, '#9c8160', '#b39770', HZ - 1.2);
    // Haze band along the horizon.
    g = ctx.createLinearGradient(0, Y(HZ + 9), 0, Y(HZ - 2)); g.addColorStop(0, 'rgba(240,210,165,0)'); g.addColorStop(1, 'rgba(240,210,165,0.55)');
    ctx.fillStyle = g; ctx.fillRect(0, Y(HZ + 9), w, Y(HZ - 2) - Y(HZ + 9));
    // The desert floor beyond the backstop.
    g = ctx.createLinearGradient(0, hzY, 0, Y(BACK)); g.addColorStop(0, '#c8ab7c'); g.addColorStop(1, '#a98b60');
    ctx.fillStyle = g; ctx.fillRect(0, hzY - 1, w, Y(BACK) - hzY + 2);
    for (const s of farScrub) { const px = X(s.x); if (px < -4 || px > w + 4) continue; ctx.fillStyle = 'rgba(92,90,58,0.55)'; ctx.beginPath(); ctx.ellipse(px, Y(s.y), s.r * ppm * 1.4, s.r * ppm * 0.7, 0, 0, 6.283); ctx.fill(); }
    for (const s of saguaros) drawSaguaro(ctx, X, Y, s, ppm, w);
    // The backstop berm, the full width of the range, lit from the left.
    ctx.beginPath(); ctx.moveTo(-2, Y(BACK - 1));
    for (let x = xMax; x >= xMin; x -= step) { const e = Math.abs(x) > 520 ? Math.max(0, 1 - (Math.abs(x) - 520) / 120) : 1; ctx.lineTo(X(x), Y(BACK + (D.backstop_height_moa - 1.6 + 2.4 * nBerm(x / 30, 3)) * e)); }
    ctx.lineTo(w + 2, Y(BACK - 1)); ctx.closePath();
    g = ctx.createLinearGradient(0, Y(BACK_TOP + 1.5), 0, Y(BACK)); g.addColorStop(0, '#c49a66'); g.addColorStop(0.35, '#9f774c'); g.addColorStop(1, '#7c5b3a');
    ctx.fillStyle = g; ctx.fill();
    if (!speckle) speckle = makeSpeckle();
    const pat = ctx.createPattern(speckle, 'repeat'); ctx.save(); ctx.clip(); ctx.globalAlpha = 0.8; ctx.fillStyle = pat; ctx.fillRect(0, Y(BACK_TOP + 2), w, Y(BACK) - Y(BACK_TOP + 2)); ctx.restore();
    // Rain and impact streaks down the berm face.
    ctx.strokeStyle = 'rgba(80,55,32,0.18)'; ctx.lineWidth = 1;
    for (let x = Math.floor(xMin / 9) * 9; x <= xMax; x += 9) { const px = X(x + 4 * nBerm(x, 2)); ctx.beginPath(); ctx.moveTo(px, Y(BACK + 6 + 2 * nBerm(x / 3, 2))); ctx.lineTo(px + 1, Y(BACK + 0.6)); ctx.stroke(); }
    // The range floor, from the backstop to your feet.
    g = ctx.createLinearGradient(0, Y(BACK), 0, h); g.addColorStop(0, '#b39567'); g.addColorStop(0.25, '#9d8156'); g.addColorStop(0.6, '#86693f'); g.addColorStop(1, '#6b532f');
    ctx.fillStyle = g; ctx.fillRect(0, Y(BACK) - 0.5, w, h - Y(BACK) + 1);
    ctx.save(); ctx.beginPath(); ctx.rect(0, Y(BACK), w, h - Y(BACK)); ctx.clip(); ctx.globalAlpha = 0.65; ctx.fillStyle = pat; ctx.fillRect(0, Y(BACK), w, h - Y(BACK)); ctx.restore();
    // A worn dirt lane down the middle of every lane, lighter where the crews drive to the targets.
    for (let k = -3; k <= 3; k++) {
      const off = k * LANE_W; ctx.beginPath();
      const rows = [D.near_ground_m - 10, ...D.distances_m, D.backstop_m];
      for (let i = 0; i < rows.length; i++) { const m = rows[i], half = 11 * scaleAt(m) / E.RANGE.target_scale / 1; ctx.lineTo(X(off - Math.min(half, 60)), Y(gy(m))); }
      for (let i = rows.length - 1; i >= 0; i--) { const m = rows[i], half = 11 * scaleAt(m) / E.RANGE.target_scale; ctx.lineTo(X(off + Math.min(half, 60)), Y(gy(m))); }
      ctx.closePath(); ctx.fillStyle = 'rgba(214,186,140,0.16)'; ctx.fill();
    }
    // Low berms across the lane at every target row: the targets stand behind them.
    for (const m of [...D.distances_m].reverse()) {
      const y0 = gy(m), bh = Math.max(0.6, 0.18 * scaleAt(m) * 0.35);
      ctx.beginPath(); ctx.moveTo(-2, Y(y0 - bh * 0.4));
      for (let x = xMax; x >= xMin; x -= step * 1.5) ctx.lineTo(X(x), Y(y0 + bh * (0.55 + 0.45 * nBerm(x / 14 + m, 2))));
      ctx.lineTo(w + 2, Y(y0 - bh * 0.4)); ctx.closePath();
      const bg = ctx.createLinearGradient(0, Y(y0 + bh), 0, Y(y0 - bh * 0.4)); bg.addColorStop(0, '#c9a571'); bg.addColorStop(0.5, '#a5834f'); bg.addColorStop(1, 'rgba(90,66,38,0.9)');
      ctx.fillStyle = bg; ctx.fill();
    }
    // Brush, grass and stones, bigger as they get closer.
    for (const s of scrub) { const y = gy(s.d), px = X(s.x), r = s.r * scaleAt(s.d) * 0.12; if (px < -r * ppm - 4 || px > w + r * ppm + 4) continue;
      ctx.fillStyle = s.tone < 0.5 ? 'rgba(86,86,48,0.8)' : 'rgba(118,108,62,0.75)';
      ctx.beginPath(); ctx.ellipse(px, Y(y + r * 0.35), Math.max(0.8, r * ppm * 1.25), Math.max(0.5, r * ppm * 0.6), 0, 0, 6.283); ctx.fill();
      if (r * ppm > 3) { ctx.strokeStyle = 'rgba(70,70,40,0.7)'; ctx.lineWidth = 1; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(px + k * r * ppm * 0.4, Y(y)); ctx.lineTo(px + k * r * ppm * 0.6, Y(y + r * (1.1 + 0.2 * Math.abs(k)))); ctx.stroke(); } } }
    for (const s of stones) { const y = gy(s.d), px = X(s.x), r = s.r * scaleAt(s.d) * 0.05; if (px < -10 || px > w + 10) continue;
      ctx.fillStyle = 'rgba(140,126,108,0.9)'; ctx.beginPath(); ctx.ellipse(px, Y(y), Math.max(0.8, r * ppm), Math.max(0.5, r * ppm * 0.55), 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(60,46,30,0.35)'; ctx.beginPath(); ctx.ellipse(px + r * ppm * 0.5, Y(y) + 1, Math.max(0.8, r * ppm), Math.max(0.4, r * ppm * 0.3), 0, 0, 6.283); ctx.fill(); }
    // Left and right limit stakes on every row of every lane edge, red and white.
    for (let k = -3; k <= 3; k++) for (const sgn of [-1, 1]) {
      const x = k * LANE_W + sgn * L; const px0 = X(x); if (px0 < -30 || px0 > w + 30) continue;
      for (const m of D.distances_m) if (m >= 100) drawStake(ctx, X(x), Y(gy(m)), 0.55 * scaleAt(m) * ppm, k === 0 ? 1 : 0.85);
    }
    // Lane numbers painted on boards along the top of the backstop, one per lane.
    ctx.textAlign = 'center';
    for (let k = -3; k <= 3; k++) { const x = k * LANE_W, px = X(x), bw = 7 * ppm, bh2 = 4.6 * ppm, by = Y(BACK_TOP - 0.6);
      if (px < -bw || px > w + bw) continue;
      ctx.fillStyle = '#3a3626'; ctx.fillRect(px - 0.25 * ppm, by, 0.5 * ppm, 2.2 * ppm);
      ctx.fillStyle = '#ece4cc'; ctx.fillRect(px - bw / 2, by - bh2, bw, bh2); ctx.strokeStyle = '#2b2a1e'; ctx.lineWidth = Math.max(1, 0.3 * ppm); ctx.strokeRect(px - bw / 2, by - bh2, bw, bh2);
      ctx.fillStyle = '#1d2418'; ctx.font = `800 ${Math.max(6, bh2 * 0.82)}px "Barlow Condensed", sans-serif`; ctx.textBaseline = 'middle'; ctx.fillText(String(D.lane_number + k), px, by - bh2 / 2 + 1); }
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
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
  function drawSilhouette(ctx, X, Y, ppm, tg, xOff, st, opts) {
    const hw = tg.halfWidthMoa, hh = tg.halfHeightMoa, base = tg.yMoa - hh, sm = (tg.type || (tg.distanceM <= 100 ? 'small' : 'full')) === 'small';
    const shim = tg.distanceM >= 200 ? Math.sin(opts.t * 7.3 + tg.xMoa) * 0.12 * (tg.distanceM / 300) : 0;
    const x = tg.xMoa + xOff + shim + (st.twitch || 0) * Math.max(0.6, hw * 0.08);
    const rise = ease(Math.min(1, st.up01)), fall = st.fall01 || 0, ang = fall * Math.PI / 2;
    const k = rise * Math.cos(ang); if (k <= 0.01) return;
    const H = hh * 2 * k, top = base + H, px = X(x), pb = Y(base);
    const P = (fx, fy) => [px - fx * hw * ppm, Y(top - fy * H)];
    // Long golden-hour shadow, cast to the right and a little toward you.
    ctx.fillStyle = `rgba(40,26,12,${(0.32 * k).toFixed(3)})`; ctx.beginPath();
    ctx.moveTo(px - hw * ppm, pb); ctx.lineTo(px + hw * ppm, pb); ctx.lineTo(px + hw * ppm + H * ppm * 0.9, pb + H * ppm * 0.08); ctx.lineTo(px - hw * ppm + H * ppm * 0.9, pb + H * ppm * 0.08); ctx.closePath(); ctx.fill();
    // The silhouette: head and shoulders up close, a full torso further out. Olive drab, lit from the left.
    ctx.beginPath(); silhouettePath(ctx, P, sm);
    const shade = 1 - 0.45 * fall, lg = ctx.createLinearGradient(px + hw * ppm, 0, px - hw * ppm, 0);
    const c1 = st.flash > 0 ? [96, 112, 74] : [70, 84, 50], c2 = [44, 54, 32];
    lg.addColorStop(0, `rgb(${Math.round(c1[0] * shade + 30 * (st.flash || 0))},${Math.round(c1[1] * shade + 30 * (st.flash || 0))},${Math.round(c1[2] * shade)})`);
    lg.addColorStop(1, `rgb(${Math.round(c2[0] * shade)},${Math.round(c2[1] * shade)},${Math.round(c2[2] * shade)})`);
    ctx.fillStyle = lg; ctx.fill(); ctx.strokeStyle = 'rgba(20,26,14,0.9)'; ctx.lineWidth = Math.max(0.8, ppm * 0.12); ctx.stroke();
    // Bullet holes on it.
    if (st.holes) for (const hole of st.holes) { ctx.fillStyle = 'rgba(12,14,8,0.95)'; ctx.beginPath(); ctx.arc(X(x + hole.x), Y(tg.yMoa + hole.y * k), Math.max(1, 0.28 * ppm), 0, 6.283); ctx.fill(); }
    // The center zone: a faint lighter patch, full points inside it.
    if (opts.centerR && !fall && rise > 0.98) {
      ctx.strokeStyle = 'rgba(220,226,190,0.28)'; ctx.lineWidth = Math.max(0.8, ppm * 0.14);
      ctx.beginPath(); ctx.arc(px, Y(tg.yMoa), opts.centerR * ppm, 0, 6.283); ctx.stroke();
      ctx.fillStyle = 'rgba(220,226,190,0.09)'; ctx.fill();
    }
  }
  // The outline is the engine's (E.SILHOUETTES), so what you see is exactly what scores.
  function silhouettePath(ctx, P, small) {
    const poly = E.SILHOUETTES[small ? 'small' : 'full'];
    poly.forEach(([fx, fy], i) => { const [a, b] = P(fx, fy); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.closePath();
  }
  // The earth mound in front of an emplacement, covering the lifter.
  function drawMound(ctx, X, Y, ppm, e, xOff) {
    const hw = e.halfWidthMoa * 1.35, hh = Math.max(0.5, e.halfHeightMoa * 0.12), px = X(e.xMoa + xOff), py = Y(e.groundYMoa);
    const mg = ctx.createLinearGradient(0, py - hh * ppm, 0, py + hh * ppm * 0.6); mg.addColorStop(0, '#c7a06b'); mg.addColorStop(1, '#8a6a40');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.moveTo(px - hw * ppm, py + hh * ppm * 0.5); ctx.quadraticCurveTo(px - hw * ppm * 0.6, py - hh * ppm, px, py - hh * ppm * 0.9);
    ctx.quadraticCurveTo(px + hw * ppm * 0.6, py - hh * ppm, px + hw * ppm, py + hh * ppm * 0.5); ctx.closePath(); ctx.fill();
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
        drawSilhouette(ctx, X, Y, ppm, ev.e, it.k * LANE_W, { up01, fall01 }, { t: rt }); }
      else drawSilhouette(ctx, X, Y, ppm, it.o.tg, 0, it.o.st, { t: rt, centerR: it.o.centerR });
    }
    // Re-draw the mound fronts for your own targets so they cover the lifters.
    for (const o of own) { const e = EMPL.find((p) => p.id === o.tg.emplacement); if (e) drawMound(ctx, X, Y, ppm, e, 0); }
  }

  // ---------------------------------------------------------------- wind flags
  // Range flags on poles at 100, 200 and 300 m by each limit. They stream downwind: limp in no wind,
  // straight out from about 12 mph. windMph > 0 blows right to left, so the flag points left.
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
      const px = 18 + sx * 0.6, g = ctx.createLinearGradient(px - 40, 0, px + 40, 0); g.addColorStop(0, '#3a2c1a'); g.addColorStop(0.5, '#6b5232'); g.addColorStop(1, '#2e2314');
      ctx.fillStyle = g; ctx.fillRect(px - 40, h * 0.45, 80, h); ctx.strokeStyle = 'rgba(20,14,6,0.5)'; ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(px - 40 + i * 14, h * 0.45); ctx.lineTo(px - 38 + i * 14, h); ctx.stroke(); }
      ctx.fillStyle = '#7a6040'; ctx.fillRect(px - 44, h * 0.45 - 8, 88, 10);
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
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,6,2,0.42)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,170,90,0.05)'; ctx.fillRect(0, 0, w, h);
    // Dust motes drifting in the low sun.
    for (let i = 0; i < 18; i++) { const px = ((i * 97.3 + t * (6 + i % 5)) % (w + 40)) - 20, py = (i * 53.7 + Math.sin(t * 0.6 + i) * 12) % (h * 0.8);
      ctx.fillStyle = `rgba(255,232,190,${0.06 + 0.06 * Math.sin(t + i)})`; ctx.beginPath(); ctx.arc(px, py, 0.9 + (i % 3) * 0.4, 0, 6.283); ctx.fill(); }
  }

  // ---------------------------------------------------------------- cache
  // The static world changes only with the view size, so it is drawn once into an offscreen canvas
  // wide enough to cover every way the view can turn.
  let cache = null, cacheKey = '';
  function blitWorld(ctx, v, maxPanPx, dpr) {
    const key = `${v.w}x${v.h}@${v.ppm.toFixed(3)}:${dpr}`;
    if (key !== cacheKey) {
      const cw = Math.ceil(v.w + maxPanPx * 2), c = cache || document.createElement('canvas');
      c.width = Math.ceil(cw * dpr); c.height = Math.ceil(v.h * dpr); const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawWorld(g, { w: cw, h: v.h, cx: cw / 2, cy: v.cy, ppm: v.ppm });
      cache = c; cacheKey = key;
    }
    const cw = cache.width / dpr, ox = v.cx - cw / 2;
    ctx.drawImage(cache, ox, 0, cw, v.h);
  }

  return { drawWorld, blitWorld, drawTargets, drawForeground, drawFlags, drawGrade, neighbourTick, resetNeighbours, horizonMoa: HZ, laneWidth: LANE_W, emplacements: EMPL };
}
