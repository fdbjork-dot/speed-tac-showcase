// Zero turrets: two knurled dials the shooter turns with a thumb. This file owns the feel (the detent,
// the lean before it lets go, the drawing). It never decides where a group goes: js/engine/zero.js does.
// The dial moves the way the group moves on paper: elevation up and down, windage left and right.
export const PITCH = 16;        // px of thumb per click
export const LET_GO = 0.64;     // how far past a detent the thumb must push before it gives (more than half, so a resting thumb never chatters)
export const LIMIT = 60;        // clicks either way before the dial stops

// One dial's detent. Pure: no DOM, no clock. push(px) returns the clicks it just made (0, 1, -2...).
export function createDetent({ pitch = PITCH, limit = LIMIT } = {}) {
  let pos = 0, n = 0;
  return {
    get n() { return n; },
    push(px) {
      if (!Number.isFinite(px)) return 0;
      pos = Math.max(-limit - 0.4, Math.min(limit + 0.4, pos + px / pitch));
      const from = n;
      while (pos - n > LET_GO && n < limit) n++;
      while (n - pos > LET_GO && n > -limit) n--;
      return n - from;
    },
    step(d) { const from = n; n = Math.max(-limit, Math.min(limit, n + Math.sign(d))); pos = n; return n - from; },
    // Lifting the thumb: the ball drops back into the detent it was in.
    release() { pos = n; },
    set(v) { n = pos = Math.max(-limit, Math.min(limit, Math.round(v) || 0)); },
    // What the eye sees: the drum leans a little against the detent, then jumps.
    get lean() { return n + (pos - n) * 0.42; },
  };
}

const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

// onClick(dir) one click made. onChange({ x, y }) the dials, in engine clicks (+x = left, +y = up).
export function createTurrets({ root, onClick, onChange }) {
  const dials = {};
  let raf = 0, last = 0, turning = 0, token = 0;
  const value = () => ({ x: -dials.x.det.n || 0, y: dials.y.det.n });
  function words(d) { const n = d.det.n, w = d.axis === 'y' ? ['up', 'down'] : ['right', 'left']; return n ? `${Math.abs(n)} ${n > 0 ? w[0] : w[1]}` : '0'; }
  function label(d) {
    const need = d.need - d.det.n, w = d.axis === 'y' ? ['up', 'down'] : ['right', 'left'];
    d.read.textContent = words(d);
    d.want.textContent = d.show ? (need ? `${Math.abs(need)} ${need > 0 ? w[0] : w[1]} to go` : 'set') : '';
    d.box.classList.toggle('set', d.show && !need);
    d.el.setAttribute('aria-valuenow', d.det.n); d.el.setAttribute('aria-valuetext', words(d) + (d.show && need ? `, ${d.want.textContent}` : ''));
  }
  function clicked(d, count) {
    for (let i = 0; i < Math.abs(count); i++) onClick(Math.sign(count));
    label(d); onChange(value()); wake();
  }
  for (const axis of ['x', 'y']) {
    const box = root.querySelector(`[data-axis=${axis}]`), el = box.querySelector('canvas');
    const d = dials[axis] = { axis, box, el, read: box.querySelector('b'), want: box.querySelector('small'), det: createDetent(), shown: 0, vel: 0, need: 0, show: false, id: null, at: 0 };
    const along = (e) => (axis === 'y' ? -e.clientY : e.clientX);
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      if (turning || d.id !== null || e.button) return;
      d.id = e.pointerId; d.at = along(e); try { el.setPointerCapture(e.pointerId); } catch { /* tracked by the element */ }
      box.classList.add('held');
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId !== d.id) return; const p = along(e), c = d.det.push(p - d.at); d.at = p; if (c) clicked(d, c); else wake(); });
    const end = (e) => { if (e.pointerId !== d.id) return; d.id = null; d.det.release(); box.classList.remove('held'); wake(); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end);
    el.addEventListener('keydown', (e) => { const k = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!k || turning) return; e.preventDefault(); e.stopPropagation(); const c = d.det.step(k); if (c) clicked(d, c); });
  }
  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    const dt = Math.min(0.032, (now - last) / 1000); last = now; raf = 0; let moving = false;
    for (const d of Object.values(dials)) {
      const to = d.det.lean;
      // A stiff, slightly underdamped spring: the snap overshoots a hair and settles.
      if (calm()) { d.shown = to; d.vel = 0; }
      else for (let i = 0; i < 4; i++) { const h = dt / 4; d.vel += ((to - d.shown) * 5200 - d.vel * 95) * h; d.shown += d.vel * h; }
      if (Math.abs(to - d.shown) > 0.002 || Math.abs(d.vel) > 0.02) moving = true; else { d.shown = to; d.vel = 0; }
      draw(d);
    }
    if (moving || Object.values(dials).some((d) => d.id !== null)) { last = now; raf = requestAnimationFrame(frame); }
  }
  // A knurled drum seen side on. Its surface turns toward or away from the thumb; every fifth line is numbered.
  function draw(d) {
    const w = d.el.clientWidth, h = d.el.clientHeight; if (!w || !h) return;
    const k = Math.min(3, devicePixelRatio || 1); if (d.el.width !== Math.round(w * k)) { d.el.width = Math.round(w * k); d.el.height = Math.round(h * k); }
    const c = d.el.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h);
    const up = d.axis === 'y', L = up ? h : w, W = up ? w : h, R = L / 2, STEP = PITCH / R;   // the surface moves exactly as far as the thumb
    c.save(); if (up) { c.translate(0, h); c.rotate(-Math.PI / 2); }     // from here: x runs along the turn, y across the drum
    c.beginPath(); c.roundRect(0, 0, L, W, 7); c.clip();
    let g = c.createLinearGradient(0, 0, L, 0); for (const [s, v] of [[0, '#0b0c0b'], [0.2, '#2b2e2b'], [0.42, '#5d625c'], [0.55, '#474b46'], [0.8, '#20231f'], [1, '#080908']]) g.addColorStop(s, v);
    c.fillStyle = g; c.fillRect(0, 0, L, W);
    const base = Math.round(d.shown);
    for (let q = -32; q <= 32; q++) {                                    // knurl: four grooves a click, on the grip half
      const th = (d.shown - base - q / 4) * STEP; if (Math.abs(th) > 1.5) continue;
      const x = R + Math.sin(th) * R, z = Math.cos(th);
      c.strokeStyle = `rgba(0,0,0,${0.55 * z})`; c.lineWidth = 2.2 * z; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, W * 0.46); c.stroke();
      c.strokeStyle = `rgba(255,250,230,${0.16 * z})`; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x + 1.6 * z, 0); c.lineTo(x + 1.6 * z, W * 0.46); c.stroke();
    }
    c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, W * 0.46, L, 2);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = base - 8; i <= base + 8; i++) {                         // the numbered band
      const th = (d.shown - i) * STEP; if (Math.abs(th) > 1.45) continue;
      const x = R + Math.sin(th) * R, z = Math.cos(th), five = i % 5 === 0;
      c.strokeStyle = `rgba(244,238,218,${(five ? 0.95 : 0.6) * z})`; c.lineWidth = (five ? 2 : 1.2) * z; c.beginPath(); c.moveTo(x, W * 0.5); c.lineTo(x, W * (five ? 0.68 : 0.6)); c.stroke();
      if (five) { c.save(); c.translate(x, W * 0.83); if (up) c.rotate(Math.PI / 2); c.scale(up ? 1 : z, up ? z : 1); c.fillStyle = `rgba(244,238,218,${z})`; c.font = '700 13px "Barlow Condensed",sans-serif'; c.fillText(Math.abs(i), 0, 0); c.restore(); }
    }
    g = c.createLinearGradient(0, 0, L, 0); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(0.25, 'rgba(0,0,0,0)'); g.addColorStop(0.75, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); c.fillStyle = g; c.fillRect(0, 0, L, W);
    c.fillStyle = '#ffb347'; c.fillRect(R - 1, W * 0.46, 2, W * 0.2);     // the fixed index line
    c.restore();
  }
  return {
    get value() { return value(); },
    get turned() { return !!(dials.x.det.n || dials.y.det.n); },
    get busy() { return !!turning; },
    // need: { x, y } in engine clicks. show: print how far there is to go.
    open(need, show) { turning = 0; for (const d of Object.values(dials)) { d.det.set(0); d.shown = d.vel = 0; d.id = null; d.box.classList.remove('held'); d.need = d.axis === 'x' ? -need.x || 0 : need.y; d.show = show; label(d); } wake(); },
    // Turn both dials to a setting by themselves, one real click at a time, then call done.
    async turnTo(to, done, totalMs = 420) {
      const goal = { x: -to.x || 0, y: to.y }, mine = turning = ++token, steps = Math.abs(goal.x - dials.x.det.n) + Math.abs(goal.y - dials.y.det.n), wait = Math.min(70, totalMs / Math.max(1, steps));
      for (const a of ['x', 'y']) while (dials[a].det.n !== goal[a]) { const c = dials[a].det.step(goal[a] - dials[a].det.n); if (!c) break; clicked(dials[a], c); await new Promise((r) => setTimeout(r, wait)); if (turning !== mine) return; }
      turning = 0; done?.();
    },
    cancel() { turning = 0; },
  };
}
