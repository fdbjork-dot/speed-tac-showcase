// The load-and-snap start button. Hold it and the collar loads down against its spring; let go and the core
// drops and lights green. A quick tap does the whole thing in about a third of a second, and sliding off before
// you let go eases it back up and starts nothing. The browser's own click decides, so keys and screen readers work.
export const LOAD_S = 0.30, FRAMES = 12;
// Pure: how far the collar is down (0 to 1), then the snap. step() returns the events that happened in that slice.
export function createLoad() {
  const s = { phase: 'rest', load: 0, t: 0 };
  return { s,
    hold() { if (s.phase === 'rest' || s.phase === 'back') s.phase = 'load'; },
    ease() { if (s.phase === 'load') s.phase = 'back'; },
    fire() { if (s.phase === 'snap' || s.phase === 'gone') return false; s.phase = 'finish'; return true; },
    reset() { s.phase = 'rest'; s.load = s.t = 0; },
    step(dt) {
      const ev = [], was = s.load;
      if (s.phase === 'load') s.load = Math.min(1, s.load + dt / LOAD_S * (1.35 - 0.8 * s.load));   // stiffer the further it goes
      else if (s.phase === 'back') { s.load = Math.max(0, s.load - dt / 0.12); if (!s.load) s.phase = 'rest'; }
      else if (s.phase === 'finish') { s.load = Math.min(1, s.load + dt / 0.09); if (s.load === 1) { s.phase = 'snap'; s.t = 0; ev.push('snap'); } }
      else if (s.phase === 'snap') { s.t += dt; if (s.t >= 0.24) { s.phase = 'gone'; ev.push('go'); } }
      for (const k of [0.34, 0.67]) if (was < k && s.load >= k) ev.push('tick');
      return ev; },
    frame() { return s.phase === 'gone' ? 11 : s.phase === 'snap' ? (s.t < 0.04 ? 9 : s.t < 0.11 ? 10 : 11) : Math.min(8, Math.round(s.load * 8)); },
    get busy() { return s.phase !== 'rest' && s.phase !== 'gone' && !(s.phase === 'load' && s.load === 1); } };
}
export function mountSnap(btn, { sheet, onGo, onTick, onSnap }) {
  const m = createLoad(), cv = document.createElement('canvas'), im = new Image(); cv.width = cv.height = 160; cv.className = 'snapArt'; cv.setAttribute('aria-hidden', 'true');
  btn.classList.add('snap'); btn.prepend(cv);
  let raf = 0, last = 0, drawn = -1;
  function draw() { const f = m.frame(); btn.style.setProperty('--load', m.s.load.toFixed(3)); btn.classList.toggle('set', f >= 9); if (f === drawn || !im.naturalWidth) return; drawn = f;
    const c = cv.getContext('2d'); c.clearRect(0, 0, 160, 160); c.drawImage(im, (f % 4) * 192, Math.floor(f / 4) * 192, 192, 192, 0, 0, 160, 160); }
  function frame(now) { raf = 0; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!btn.offsetParent || btn.disabled) { m.reset(); draw(); return; }   // left the page mid-press: nothing starts
    for (const e of m.step(dt)) { if (e === 'tick') onTick(); else if (e === 'snap') onSnap(); else { draw(); onGo(); return; } }
    draw(); if (m.busy) wake(false); }
  function wake(fresh = true) { if (raf) return; if (fresh) last = performance.now(); raf = requestAnimationFrame(frame); }
  btn.addEventListener('pointerdown', (e) => { if (e.button || btn.disabled) return; m.hold(); wake(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(t, () => { m.ease(); wake(); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('click', () => { if (btn.disabled) return; if (matchMedia('(prefers-reduced-motion:reduce)').matches) { onSnap(); onGo(); return; } if (m.fire()) wake(); });
  im.onload = () => { drawn = -1; draw(); };
  return { reset() { m.reset(); if (!im.src) im.src = sheet; draw(); }, state: m.s };
}
