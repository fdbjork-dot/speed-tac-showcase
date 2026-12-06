// The why cam: right after a round lands, replay the sight trace into the target and say, in one
// sentence, why it went where it went. Draws only. The trace, the score and the sentence are the
// engine's (analyzeTape, explainShot, shotLesson); nothing here decides a hit or a score.
const PHASE = { hold: 'rgba(236,232,220,.55)', press: '#f2c14b', follow: '#7fb8ff' };
const PART = [['hold', 'HOLD'], ['aim', 'AIM'], ['press', 'PRESS'], ['breath', 'BREATH'], ['follow', 'FOLLOW']];

export function createWhyCam(root, E) {
  const cv = root.querySelector('canvas'), g = cv.getContext('2d'), nEl = root.querySelector('.n'), lEl = root.querySelector('.l'), bars = root.querySelector('.bars');
  let cur = null, raf = 0, hideT = 0;
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function draw(u) {
    const c = cur; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth || 92, H = cv.clientHeight || 92;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const k = (Math.min(W, H) / 2 - 5) / c.ext, X = (x) => W / 2 - x * k, Y = (y) => H / 2 - y * k;   // +x is left, +y is up
    // The target, on the engine's own outline.
    const poly = E.SILHOUETTES[c.type] || E.SILHOUETTES.full;
    g.beginPath(); poly.forEach(([fx, fy], i) => { const px = X(fx * c.halfW), py = Y(c.halfH - fy * 2 * c.halfH); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath();
    g.fillStyle = 'rgba(96,112,80,.55)'; g.fill(); g.strokeStyle = 'rgba(236,232,220,.35)'; g.lineWidth = 1; g.stroke();
    // The sight trace, drawn up to the replay clock.
    const tr = c.trace, t0 = tr[0].t, t1 = tr[tr.length - 1].t, tNow = t0 + (t1 - t0) * Math.min(1, u / 0.8);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 1.6;
    for (let i = 1; i < tr.length && tr[i].t <= tNow; i++) { g.strokeStyle = PHASE[tr[i].phase] || PHASE.hold; g.beginPath(); g.moveTo(X(tr[i - 1].x), Y(tr[i - 1].y)); g.lineTo(X(tr[i].x), Y(tr[i].y)); g.stroke(); }
    // Where the sights were when it broke.
    if (tNow >= c.breakT && c.at) { g.strokeStyle = '#f2c14b'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(c.at.x), Y(c.at.y), 4, 0, 6.283); g.stroke(); }
    // Where the round went.
    if (u >= 0.8) { const a = Math.min(1, (u - 0.8) / 0.2), ix = X(c.impact.x), iy = Y(c.impact.y), inView = Math.abs(c.impact.x) <= c.ext && Math.abs(c.impact.y) <= c.ext;
      g.globalAlpha = a; const col = c.hit ? '#8fe39a' : '#ff6b55';
      if (inView) { g.fillStyle = '#0b0d0a'; g.beginPath(); g.arc(ix, iy, 3, 0, 6.283); g.fill(); g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(ix, iy, 3 + 4 * (1 - a) + 2.5, 0, 6.283); g.stroke();
        if (c.at) { g.setLineDash([2, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(X(c.at.x), Y(c.at.y)); g.lineTo(ix, iy); g.stroke(); g.setLineDash([]); } }
      else { const an = Math.atan2(-c.impact.y, -c.impact.x), r = Math.min(W, H) / 2 - 7, ex = W / 2 + Math.cos(an) * r, ey = H / 2 + Math.sin(an) * r;   // off the card: a dot at the edge, on that side
        g.fillStyle = col; g.beginPath(); g.arc(ex, ey, 3.5, 0, 6.283); g.fill(); }
      g.globalAlpha = 1; }
  }
  function tick(now) { if (!cur) return; const u = (now - cur.start) / 1000; draw(still ? 1 : u); if (u < 1.05 && !still) raf = requestAnimationFrame(tick); }

  // o: { tape, lesson, target: { type, halfWMoa, halfHMoa, distanceM }, impact: { x, y }, hit }
  function show(o) {
    const tp = o.tape, tr = tp && tp.ok ? tp.trace : null; if (!tr || tr.length < 4) { hide(); return; }
    const tg = o.target, pressPts = tr.filter((p) => p.phase === 'press'), at = pressPts.length ? pressPts[pressPts.length - 1] : null;
    let ext = Math.max(tg.halfHMoa, tg.halfWMoa) * 1.12;
    for (const p of tr) ext = Math.max(ext, Math.abs(p.x) + 0.5, Math.abs(p.y) + 0.5);
    ext = Math.min(Math.max(ext, Math.hypot(o.impact.x, o.impact.y) + 1), Math.max(tg.halfHMoa, tg.halfWMoa) * 2.6);
    cur = { trace: tr, breakT: at ? at.t : tr[tr.length - 1].t, at, type: tg.type, halfW: tg.halfWMoa, halfH: tg.halfHMoa, impact: o.impact, hit: !!o.hit, ext, start: performance.now() };
    const L = o.lesson; nEl.textContent = L.score == null ? '' : L.score; nEl.className = 'n ' + (L.score == null ? '' : L.score >= 80 ? 'good' : L.score >= 55 ? 'mid' : 'bad');
    lEl.textContent = L.line;
    bars.innerHTML = L.parts ? PART.map(([key, label]) => { const v = L.parts[key]; return `<i class="${L.focus === key ? 'f' : ''}"><u style="height:${Math.max(8, v)}%;background:${v >= 80 ? '#8fe39a' : v >= 55 ? '#f2c14b' : '#ff6b55'}"></u><s>${label}</s></i>`; }).join('') : '';
    root.classList.toggle('mini', !!o.mini);
    root.hidden = false; root.classList.add('on'); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
    clearTimeout(hideT); hideT = setTimeout(hide, 4200);
  }
  function hide() { clearTimeout(hideT); cancelAnimationFrame(raf); cur = null; root.classList.remove('on'); root.hidden = true; }
  return { show, hide, get showing() { return !!cur; } };
}
