// The optic dial: one heavy wheel that brings a sight round to you. It leans against your thumb, lets go and
// clunks home, and the small lens beside it shows what you will see through that sight. The buttons under it
// stay: tap one and the wheel turns to it. Picture and feel only; the page keeps the choice.
import { createDetent } from './turret.js';
export const PITCH = 92;        // px of thumb from one sight to the next: a heavy wheel, not a slider
const ART = { red_dot: 'sight_red_dot', chevron_bdc: 'sight_4x', irons: 'sight_irons' };
const files = {}, pic = (url) => (files[url] ||= (() => { const im = new Image(); im.ready = new Promise((ok) => { im.onload = ok; im.onerror = ok; }); im.src = url; return im; })());
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

export function createOpticDial({ row, base, photo, onPick, onClunk }) {
  const ids = [...row.children].map((b) => b.dataset.optic), names = [...row.children].map((b) => b.textContent), mid = (ids.length - 1) / 2, det = createDetent({ pitch: PITCH, limit: mid });
  const cv = document.createElement('canvas'); cv.className = 'odial'; cv.tabIndex = 0; cv.setAttribute('role', 'slider'); cv.setAttribute('aria-label', 'Optic'); cv.setAttribute('aria-valuemin', 0); cv.setAttribute('aria-valuemax', ids.length - 1); row.before(cv);
  let at = 0, shown = 0, vel = 0, raf = 0, last = 0, id = null, x0 = 0, seen = false, grip = 0, knurl = null;
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  function label() { cv.setAttribute('aria-valuenow', at); cv.setAttribute('aria-valuetext', names[at]); }
  // Load the pictures the first time the dial is on screen, not when the page opens.
  function arm() { if (seen) return; seen = true; const all = [...ids.map((k) => pic(`${base}${ART[k]}.webp`)), pic(`${base}metal_knurled_aluminum.webp`), pic(photo)]; for (const im of all) im.ready.then(() => { knurl = null; wake(); }); }
  new IntersectionObserver((e) => { if (e.some((q) => q.isIntersecting)) { arm(); wake(); } }).observe(cv);
  new ResizeObserver(wake).observe(cv);
  function settle(n, quiet) { if (n === at) return; at = n; label(); if (!quiet) onClunk(); onPick(ids[n]); }
  cv.addEventListener('pointerdown', (e) => { if (id !== null || e.button) return; id = e.pointerId; x0 = e.clientX; try { cv.setPointerCapture(id); } catch { /* fine */ } cv.classList.add('held'); wake(); });
  cv.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const c = det.push(-(e.clientX - x0)); x0 = e.clientX; if (c) settle(Math.round(det.n + mid)); wake(); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(t, (e) => { if (e.pointerId !== id) return; id = null; det.release(); cv.classList.remove('held'); wake(); });
  cv.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); if (det.step(d)) settle(Math.round(det.n + mid)); wake(); });
  function frame(now) {
    raf = 0; const dt = Math.min(0.032, (now - last) / 1000), to = det.lean + mid; last = now;
    if (calm()) { shown = to; vel = 0; } else for (let i = 0; i < 4; i++) { const h = dt / 4; vel += ((to - shown) * 900 - vel * 38) * h; shown += vel * h; }   // a wheel with weight: it overshoots a little and drops in
    grip += ((id !== null ? 1 : 0) - grip) * 0.25; draw();
    if (Math.abs(to - shown) > 0.0015 || Math.abs(vel) > 0.01 || id !== null || Math.abs(grip - (id !== null ? 1 : 0)) > 0.02) raf = requestAnimationFrame(frame); else { shown = to; vel = 0; }
  }
  function draw() {
    const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return; const k = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); knurl = null; }
    const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
    const DH = 40, top = H - DH, LR = Math.min(54, (top - 18) / 2), lx = W - LR - 16, ly = top / 2, sw = lx - LR - 10, cx = sw / 2 + 2;
    let g = c.createLinearGradient(0, 0, 0, top); g.addColorStop(0, '#0a1210'); g.addColorStop(0.65, '#182824'); g.addColorStop(1, '#0d1714'); c.fillStyle = g; c.fillRect(0, 0, W, top);
    g = c.createRadialGradient(cx, top * 0.62, 4, cx, top * 0.62, sw * 0.5); g.addColorStop(0, 'rgba(255,214,140,.17)'); g.addColorStop(1, 'rgba(255,214,140,0)'); c.fillStyle = g; c.fillRect(0, 0, sw + 10, top);
    // The sights ride round on the wheel: the near one full size, the others turned away into the dark.
    c.save(); c.beginPath(); c.rect(0, 0, sw + 6, top); c.clip();
    ids.map((q, i) => [q, i - shown]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).forEach(([q, d]) => { const im = pic(`${base}${ART[q]}.webp`); if (!im.naturalWidth || Math.abs(d) > 1.6) return; const a = d * 0.95, s = Math.min(top * 1.12, sw * 0.86) * (0.52 + 0.48 * Math.cos(a)); c.globalAlpha = Math.max(0, 1 - Math.abs(d) * 0.72); c.drawImage(im, cx + Math.sin(a) * sw * 0.52 - s / 2, top * 0.5 - s * 0.5 - Math.abs(d) * 9, s, s); });
    c.restore(); c.globalAlpha = 1; lens(c, lx, ly, LR);
    // The wheel itself, wrapped from the knurled metal, moving exactly with the thumb.
    const src = pic(`${base}metal_knurled_aluminum.webp`), R = W / 2; if (src.naturalWidth && !knurl) { knurl = document.createElement('canvas'); knurl.width = 256; knurl.height = DH * 2; const q = knurl.getContext('2d'); q.drawImage(src, 0, 0, 512, 512 * (DH * 2 / 256), 0, 0, 256, DH * 2); q.globalCompositeOperation = 'screen'; q.fillStyle = 'rgba(120,128,120,.30)'; q.fillRect(0, 0, 256, DH * 2); }
    c.fillStyle = '#20241f'; c.fillRect(0, top, W, DH);
    if (knurl) for (let x = 0; x < W; x += 2) { const u = (x + 1 - R) / R, th = Math.asin(Math.max(-1, Math.min(1, u))) * R; let s = ((th + shown * PITCH) * 2) % 256; if (s < 0) s += 256; c.drawImage(knurl, Math.min(253, s), 0, 3, DH * 2, x, top, 2, DH); }
    g = c.createLinearGradient(0, 0, W, 0); for (const [s, v] of [[0, 'rgba(0,0,0,.92)'], [0.22, 'rgba(0,0,0,.25)'], [0.42, 'rgba(255,244,214,.20)'], [0.56, 'rgba(255,244,214,.05)'], [0.8, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,.94)']]) g.addColorStop(s, v); c.fillStyle = g; c.fillRect(0, top, W, DH);
    ids.forEach((_, i) => { const a = (i - shown) * PITCH / R; if (Math.abs(a) > 1.4) return; const x = R + Math.sin(a) * R; c.fillStyle = `rgba(247,240,220,${0.9 * Math.cos(a)})`; c.fillRect(x - 1.5 * Math.cos(a), top + 6, 3 * Math.cos(a), DH - 12); });
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, top, W, 2); c.fillStyle = 'rgba(255,240,205,.16)'; c.fillRect(0, top + 2, W, 1);
    c.fillStyle = '#ffb347'; c.beginPath(); c.moveTo(R - 7, top - 1); c.lineTo(R + 7, top - 1); c.lineTo(R, top + 8); c.fill(); if (grip > 0.02) { c.fillStyle = `rgba(255,179,71,${0.10 * grip})`; c.fillRect(0, top, W, DH); }
  }
  // What you will see: the same photo, the same three sight pictures the range draws. It blacks out between detents.
  function lens(c, x, y, r) {
    const n = Math.max(0, Math.min(ids.length - 1, Math.round(shown))), q = ids[n], open = Math.max(0, 1 - Math.abs(shown - n) * 2.6), im = pic(photo);
    c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.fillStyle = '#070a08'; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.globalAlpha = open;
    if (im.naturalWidth) { const z = q === 'chevron_bdc' ? 0.055 : 0.17, w = im.naturalWidth * z; c.drawImage(im, im.naturalWidth * 0.46, im.naturalHeight * 0.50 - w / 2, w, w, x - r, y - r, 2 * r, 2 * r); }
    const t = q === 'chevron_bdc' ? 1 : 0.30; c.fillStyle = '#46552f'; c.beginPath(); c.roundRect(x - 13 * t, y - 2 * t, 26 * t, 60 * t, 8 * t); c.fill(); c.beginPath(); c.ellipse(x, y - 9 * t, 6.5 * t, 9 * t, 0, 0, 7); c.fill();
    if (q === 'red_dot') { const g = c.createRadialGradient(x, y, 0, x, y, 9); g.addColorStop(0, 'rgba(255,60,40,.9)'); g.addColorStop(1, 'rgba(255,60,40,0)'); c.fillStyle = g; c.fillRect(x - 9, y - 9, 18, 18); c.fillStyle = '#ff3a28'; c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill(); }
    else if (q === 'chevron_bdc') { c.strokeStyle = '#ff3a28'; c.lineWidth = 3.4; c.lineJoin = 'miter'; c.beginPath(); c.moveTo(x - 9, y + 14); c.lineTo(x, y); c.lineTo(x + 9, y + 14); c.stroke(); c.strokeStyle = '#0b0d0b'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y + 19); c.lineTo(x, y + r); for (const [d, w] of [[25, 7], [33, 5], [41, 3.5]]) { c.moveTo(x - w, y + d); c.lineTo(x + w, y + d); } c.stroke(); }
    else { c.fillStyle = '#0d0f0d'; c.fillRect(x - 1.9, y, 3.8, r); c.fillRect(x - 11, y + 17, 22, r); for (const s of [-1, 1]) c.fillRect(x + s * 9.5 - 1.6, y + 1, 3.2, 20); const g = c.createRadialGradient(x, y, r * 0.55, x, y, r); g.addColorStop(0, 'rgba(8,10,8,0)'); g.addColorStop(0.55, 'rgba(8,10,8,.8)'); g.addColorStop(1, 'rgba(8,10,8,.95)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
    c.globalAlpha = 1; let g = c.createRadialGradient(x, y, r * 0.7, x, y, r); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); g = c.createLinearGradient(x - r, y - r, x, y); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.restore();
    c.lineWidth = 5; g = c.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, '#6f756d'); g.addColorStop(0.5, '#1c211d'); g.addColorStop(1, '#4a504a'); c.strokeStyle = g; c.beginPath(); c.arc(x, y, r + 2, 0, 7); c.stroke();
  }
  return {
    // The page's choice changed (saved setting, a button, a test): turn to it without calling back.
    set(optic) { const n = ids.indexOf(optic); if (n < 0) return; if (n !== at || det.n + mid !== n) { const first = !seen; at = n; det.set(n - mid); if (first) { shown = n; vel = 0; } } label(); wake(); },
    get at() { return ids[at]; },
  };
}
