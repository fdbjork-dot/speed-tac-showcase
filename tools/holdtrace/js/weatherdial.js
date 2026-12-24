// Two more things to turn before you shoot: the weather dial (the ring goes round, the window it stops at wakes
// up) and the difficulty lever (three stops, with a heart beating at the rate you will shoot at). Picture and
// feel only. The buttons under each stay and are the real controls; the page keeps the choice.
import { createDetent } from './turret.js';
const pics = {}, pic = (url) => (pics[url] ||= (() => { const im = new Image(); im.src = url; return im; })());
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, TAU = Math.PI * 2;
// Pure: the short way round from one thumb angle to the next, in quarter turns.
export const quarter = (a, b) => { let d = (b - a) / TAU * 4; while (d > 2) d -= 4; while (d < -2) d += 4; return d; };
export const wrap4 = (n) => ((n % 4) + 4) % 4;
// Pure: seconds into a beat to how lit the lamp is. Two thumps, then rest.
export const thump = (t, bpm) => { const u = (t * bpm / 60) % 1; return Math.max(Math.exp(-(((u - 0.06) / 0.05) ** 2)), 0.55 * Math.exp(-(((u - 0.26) / 0.06) ** 2))); };

// A canvas over a row of buttons that draws only while it is on screen, and stops when nothing moves.
function stage(row, cls, label, max, draw) {
  const cv = document.createElement('canvas'); cv.className = cls; cv.tabIndex = 0; cv.setAttribute('role', 'slider'); cv.setAttribute('aria-label', label); cv.setAttribute('aria-valuemin', 0); cv.setAttribute('aria-valuemax', max); row.before(cv);
  let raf = 0, on = false, last = 0, t = 0;
  const kick = () => { if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  function loop(now) { raf = 0; const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; t += dt; const W = cv.clientWidth, H = cv.clientHeight, k = Math.min(2, devicePixelRatio || 1); let more = false;
    if (W && H) { if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); } const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H); more = draw(c, W, H, dt, t); } if (on && more) raf = requestAnimationFrame(loop); }
  new IntersectionObserver((e) => { on = e[e.length - 1].isIntersecting; kick(); }).observe(cv); new ResizeObserver(kick).observe(cv);
  return { cv, kick };
}

export function createWeatherDial({ row, base, says, say, onPick, onClunk }) {
  const ids = [...row.children].map((b) => b.dataset.cond), names = [...row.children].map((b) => b.textContent), det = createDetent({ pitch: 1, limit: 4000 }); let at = 0, shown = 0, vel = 0, id = null, a0 = 0, from = null, grip = 0; const lit = [1, 0, 0, 0];
  const art = pic(`${base}weather_dial_v2.webp`), geo = (W, H) => { const R = Math.min(H / 2 - 6, W * 0.31); return { R, x: R + 12, y: H / 2 }; };
  const drops = Array.from({ length: 26 }, (_, i) => [(i * 0.75488) % 1, (i * 0.56984) % 1, 0.7 + ((i * 7) % 5) / 8]);
  const { cv, kick } = stage(row, 'wdial', 'Conditions', 3, (c, W, H, dt, t) => {
    const { R, x, y } = geo(W, H), to = det.lean, still = calm(); if (still) { shown = to; vel = 0; } else for (let i = 0; i < 4; i++) { const h = dt / 4; vel += ((to - shown) * 700 - vel * 32) * h; shown += vel * h; }
    grip += ((id !== null ? 1 : 0) - grip) * 0.25; for (let i = 0; i < 4; i++) lit[i] += ((i === at ? 1 : 0) - lit[i]) * (still ? 1 : Math.min(1, dt * 7));
    if (!art.naturalWidth) { art.onload = kick; return false; }
    // The picture stands still so every window stays upright; only the knurled ring goes round.
    const ring = (r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); }; c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 14; c.shadowOffsetY = 5; ring(R * 0.985); c.fillStyle = '#151a17'; c.fill(); c.restore(); const s = R * 2 * 512 / 476;
    c.save(); ring(R * 0.865); c.clip(); c.drawImage(art, x - s / 2, y - s / 2, s, s);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 - Math.PI / 2, off = 1 - lit[i]; c.save(); c.beginPath(); c.arc(x, y, R * 0.725, a - 0.66, a + 0.66); c.arc(x, y, R * 0.34, a + 0.52, a - 0.52, true); c.closePath(); if (off > 0.01) { c.fillStyle = `rgba(6,10,8,${0.66 * off})`; c.fill(); }
      if (lit[i] > 0.3 && !still) { c.clip(); c.globalAlpha = lit[i]; const px = x + Math.cos(a) * R * 0.54, py = y + Math.sin(a) * R * 0.54, w = R * 0.62; weather(c, ids[i], px, py, w, t); } c.restore(); }
    c.restore();
    c.save(); c.beginPath(); c.arc(x, y, R, 0, TAU); c.arc(x, y, R * 0.862, 0, TAU, true); c.clip(); c.translate(x, y); c.rotate(shown * Math.PI / 2); c.drawImage(art, -s / 2, -s / 2, s, s); c.restore();
    // Light falls from the top left whatever way the ring is turned, and the brass pointer shows where it stopped.
    c.save(); c.beginPath(); c.arc(x, y, R, 0, TAU); c.arc(x, y, R * 0.862, 0, TAU, true); c.clip(); const g = c.createLinearGradient(x - R, y - R, x + R, y + R); g.addColorStop(0, 'rgba(255,246,220,.34)'); g.addColorStop(0.45, 'rgba(255,246,220,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); c.fillStyle = g; c.fillRect(x - R, y - R, 2 * R, 2 * R); if (grip > 0.02) { c.fillStyle = `rgba(255,179,71,${0.16 * grip})`; c.fillRect(x - R, y - R, 2 * R, 2 * R); } c.restore();
    c.save(); c.translate(x, y); c.rotate(shown * Math.PI / 2); c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 5; c.fillStyle = '#ffb347'; c.beginPath(); c.moveTo(-R * 0.055, -R * 0.99); c.lineTo(R * 0.055, -R * 0.99); c.lineTo(0, -R * 0.83); c.closePath(); c.fill(); c.restore();
    return id !== null || Math.abs(to - shown) > 0.001 || Math.abs(vel) > 0.01 || grip > 0.02 || lit[at] < 0.995 || !still;
  });
  function weather(c, k, px, py, w, t) {
    if (k === 'rain') { c.strokeStyle = 'rgba(205,220,240,.55)'; c.lineWidth = 1; c.beginPath(); for (const [u, v, q] of drops) { const yy = ((v + t * 1.9 * q) % 1 - 0.5) * w * 1.5, xx = (u - 0.5) * w * 1.3 - yy * 0.16; c.moveTo(px + xx, py + yy); c.lineTo(px + xx - 1.6, py + yy + 8 * q); } c.stroke(); const f = (t * 0.23) % 1; if (f < 0.04) { c.fillStyle = 'rgba(220,225,255,.35)'; c.fillRect(px - w, py - w, 2 * w, 2 * w); } }
    else if (k === 'night') for (const [u, v, q] of drops) { c.fillStyle = `rgba(240,245,255,${0.35 + 0.55 * Math.sin(t * 2 * q + u * 40)})`; c.fillRect(px + (u - 0.5) * w * 1.1, py + (v - 0.85) * w * 0.8, 1.3, 1.3); }
    else if (k === 'dust') for (let i = 0; i < 7; i++) { const [u, v, q] = drops[i], xx = ((u + t * 0.16 * q) % 1 - 0.5) * w * 2.6, r = w * 0.34 * q, g = c.createRadialGradient(px + xx, py + (v - 0.4) * w * 0.7, 0, px + xx, py + (v - 0.4) * w * 0.7, r); g.addColorStop(0, 'rgba(236,176,110,.34)'); g.addColorStop(1, 'rgba(236,176,110,0)'); c.fillStyle = g; c.fillRect(px + xx - r, py - w, 2 * r, 2 * w); }
    else { const r = w * (0.5 + 0.05 * Math.sin(t * 1.4)), g = c.createRadialGradient(px + w * 0.19, py - w * 0.17, 0, px + w * 0.19, py - w * 0.17, r); g.addColorStop(0, 'rgba(255,240,190,.55)'); g.addColorStop(1, 'rgba(255,220,140,0)'); c.fillStyle = g; c.fillRect(px - w, py - w, 2 * w, 2 * w); }
  }
  function label() { cv.setAttribute('aria-valuenow', at); cv.setAttribute('aria-valuetext', names[at]); say.innerHTML = `<b>${names[at]}</b><span>${says[ids[at]] || ''}</span>`; }
  function settle(quiet) { const n = wrap4(det.n); if (n === at) return; at = n; label(); if (!quiet) onClunk(); onPick(ids[n]); }
  const angle = (e) => { const b = cv.getBoundingClientRect(), { R, x, y } = geo(b.width, b.height), dx = e.clientX - b.left - x, dy = e.clientY - b.top - y; return { a: Math.atan2(dy, dx), r: Math.hypot(dx, dy) / R }; };
  // On the ring the thumb turns it, so the page must not scroll. Anywhere else on the canvas a swipe scrolls as usual.
  cv.addEventListener('touchstart', (e) => { const q = angle(e.touches[0]); if (q.r > 0.3 && q.r < 1.12 && e.cancelable) e.preventDefault(); }, { passive: false });
  cv.addEventListener('pointerdown', (e) => { if (id !== null || e.button) return; const q = angle(e); if (q.r > 1.12) return; id = e.pointerId; a0 = q.a; from = { ...q, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(id); } catch { /* fine */ } cv.classList.add('held'); kick(); });
  cv.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const q = angle(e); if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 7) from.moved = true; if (q.r > 0.2 && from.moved) { if (det.push(quarter(a0, q.a))) settle(); } a0 = q.a; kick(); });
  const drop = (e, tap) => { if (e.pointerId !== id) return; id = null; det.release(); cv.classList.remove('held'); if (tap && !from.moved && from.r > 0.3) turnTo(wrap4(Math.round((from.a + Math.PI / 2) / (Math.PI / 2)))); kick(); };
  cv.addEventListener('pointerup', (e) => drop(e, true)); cv.addEventListener('pointercancel', (e) => drop(e)); cv.addEventListener('lostpointercapture', (e) => drop(e));
  function turnTo(n, quiet) { const d = wrap4(n - det.n), go = d === 3 ? -1 : d; if (!go) return; det.set(det.n + go); settle(quiet); kick(); }   // a tap on a window turns the ring there, the short way
  cv.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); det.step(d); settle(); kick(); });
  label();
  return { set(k) { const n = ids.indexOf(k); if (n < 0 || n === at) { label(); return; } const d = wrap4(n - det.n), go = d === 3 ? -1 : d; det.set(det.n + go); at = n; label(); kick(); }, get at() { return ids[at]; } };
}

export function createLever({ row, base, bpm, onPick, onClunk }) {
  const ids = [...row.children].map((b) => b.dataset.diff), names = [...row.children].map((b) => b.textContent.replace('♥', '')), mid = (ids.length - 1) / 2, det = createDetent({ pitch: 84, limit: mid }); let at = 1, shown = 0, vel = 0, id = null, x0 = 0, beat = 0;
  const plate = pic(`${base}metal_dark_painted.webp`), knurl = pic(`${base}metal_knurled_aluminum.webp`);
  const { cv, kick } = stage(row, 'lever', 'Difficulty', ids.length - 1, (c, W, H, dt, t) => {
    const to = det.lean, still = calm(); if (still) { shown = to; vel = 0; } else for (let i = 0; i < 4; i++) { const h = dt / 4; vel += ((to - shown) * 800 - vel * 34) * h; shown += vel * h; }
    if (!plate.naturalWidth) { plate.onload = kick; return false; } if (!knurl.naturalWidth) knurl.onload = kick;
    c.drawImage(plate, 0, 0, Math.min(512, W * 1.3), Math.min(512, H * 1.3), 0, 0, W, H); let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,248,226,.10)'); g.addColorStop(1, 'rgba(0,0,0,.42)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // Your heart, drawn as it beats: the trace runs faster and the lamp thumps quicker as the lever goes over.
    const rate = bpm[ids[at]]; beat += dt * rate / 60; const lamp = still ? 0.6 : thump(beat, 60), y0 = 24, spk = (u) => { const q = ((u % 1) + 1) % 1; return -13 * Math.exp(-(((q - 0.10) / 0.022) ** 2)) + 5 * Math.exp(-(((q - 0.15) / 0.022) ** 2)) - 3 * Math.exp(-(((q - 0.34) / 0.05) ** 2)); };
    g = c.createLinearGradient(0, 0, W * 0.35, 0); g.addColorStop(0, 'rgba(255,120,92,0)'); g.addColorStop(1, 'rgba(255,120,92,.9)'); c.strokeStyle = g; c.lineWidth = 1.6; c.lineJoin = 'round'; c.beginPath(); for (let x = 0; x <= W; x += 1.5) c.lineTo(x, y0 + spk(beat + (x - W) / W * 3.4 * rate / 70)); c.stroke();
    // The gate: a slot worn bright at three stops, and the lever standing in it.
    const cx = W / 2, sy = H - 24, step = Math.min(W * 0.31, 150), px = cx + shown * step; c.fillStyle = '#070a08'; c.beginPath(); c.roundRect(cx - step - 15, sy - 7, step * 2 + 30, 14, 7); c.fill(); c.strokeStyle = 'rgba(255,240,205,.20)'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - step - 8, sy + 7.5); c.lineTo(cx + step + 8, sy + 7.5); c.stroke();
    for (let i = 0; i < ids.length; i++) { const x = cx + (i - mid) * step; c.fillStyle = i === at ? '#ffb347' : 'rgba(247,240,220,.45)'; c.fillRect(x - 1.5, sy + 11, 3, 7); }
    const lean = (to - shown) * 0.5 + (id !== null ? (det.lean - det.n) * 0.4 : 0), kx = px + lean * 16, ky = sy - 26; c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 8; c.shadowOffsetY = 5; g = c.createLinearGradient(px - 5, 0, px + 5, 0); g.addColorStop(0, '#50574f'); g.addColorStop(0.4, '#d9ddd3'); g.addColorStop(1, '#30352f'); c.strokeStyle = g; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(px, sy); c.lineTo(kx, ky); c.stroke(); c.restore();
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 9; c.shadowOffsetY = 4; c.beginPath(); c.arc(kx, ky, 19, 0, TAU); c.fillStyle = '#20251f'; c.fill(); c.restore(); c.save(); c.beginPath(); c.arc(kx, ky, 19, 0, TAU); c.clip(); if (knurl.naturalWidth) c.drawImage(knurl, 40, 40, 200, 200, kx - 19, ky - 19, 38, 38); g = c.createRadialGradient(kx - 7, ky - 8, 2, kx, ky, 20); g.addColorStop(0, 'rgba(255,250,232,.55)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.65)'); c.fillStyle = g; c.fillRect(kx - 20, ky - 20, 40, 40); c.restore();
    c.fillStyle = '#2a0d08'; c.beginPath(); c.arc(kx, ky, 7.5, 0, TAU); c.fill(); g = c.createRadialGradient(kx, ky, 0, kx, ky, 7 + 9 * lamp); g.addColorStop(0, `rgba(255,150,110,${0.35 + 0.65 * lamp})`); g.addColorStop(0.45, `rgba(255,80,48,${0.25 + 0.5 * lamp})`); g.addColorStop(1, 'rgba(255,70,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(kx, ky, 7 + 9 * lamp, 0, TAU); c.fill();
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, W, 2); return !still || id !== null; });
  function label() { cv.setAttribute('aria-valuenow', at); cv.setAttribute('aria-valuetext', names[at]); }
  function settle() { const n = Math.round(det.n + mid); if (n === at) return; at = n; label(); onClunk(); onPick(ids[n]); }
  cv.addEventListener('pointerdown', (e) => { if (id !== null || e.button) return; id = e.pointerId; x0 = e.clientX; try { cv.setPointerCapture(id); } catch { /* fine */ } cv.classList.add('held'); kick(); });
  cv.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const c = det.push(e.clientX - x0); x0 = e.clientX; if (c) settle(); kick(); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(t, (e) => { if (e.pointerId !== id) return; id = null; det.release(); cv.classList.remove('held'); kick(); });
  cv.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); if (det.step(d)) settle(); kick(); });
  label();
  return { set(k) { const n = ids.indexOf(k); if (n < 0) return; if (n !== at) { at = n; det.set(n - mid); } label(); kick(); }, get at() { return ids[at]; } };
}
