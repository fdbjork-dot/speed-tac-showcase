// Range day, after: sweep up your brass, then the bus home with the sun going down and what the day taught you
// in three beats: your hits, the reason, the lesson. Practice only and picture only. Every word and number comes
// in from the page's result and the engine's coach; nothing here counts, scores or decides.
import { CASE } from './brasspile.js';
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, u) => a + (b - a) * u;
export const REACH = 46;      // px around the thumb that a sweep gathers
// Pure: where the cases lie (an arc out to the right of where you lay), and which ones a sweep from a to b gathers.
export function scatter(n, w, h, seed = 5) { let s = seed * 7919 + 13; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; rnd(); return Array.from({ length: n }, () => { const u = Math.pow(rnd(), 0.8), v = rnd(); return { x: w * (0.10 + 0.80 * u), y: h * (0.20 + 0.42 * v) + Math.sin(u * 3) * h * 0.05, a: rnd() * TAU, t: -1 }; }); }
export function swept(cases, x0, y0, x1, y1, r = REACH) { const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy; return cases.filter((c) => { if (c.t >= 0) return false; const u = L ? clamp(((c.x - x0) * dx + (c.y - y0) * dy) / L) : 0; return Math.hypot(c.x - x0 - dx * u, c.y - y0 - dy * u) < r; }); }

export function createRideOut({ host, base, plates, art, audio, buzz }) {
  const el = document.createElement('div'); el.id = 'rideout'; el.hidden = true;
  el.innerHTML = `<canvas></canvas><div id="roTop"><div><span id="roKick"></span><b id="roSay" aria-live="polite"></b></div><button id="roSkip">Skip to results</button></div>
    <div id="roBeat" aria-live="polite" hidden><span></span><b></b><p></p><i aria-hidden="true"></i></div><button id="roGo"></button>`;
  host.appendChild(el);
  const $ = (q) => el.querySelector(q), cv = $('canvas'), calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, pics = {}, pic = (n) => (pics[n] ||= Object.assign(new Image(), { src: `${base}${n}.webp` }));
  let raf = 0, last = 0, t = 0, run = 0, W = 0, H = 0, mode = '', cases = [], inPail = [], got = 0, finger = null, dirt = null, dirtIm = null, wet = false, beat = 0, sun = 0, road = 0, allIn = null, shade = 1, shadeTo = 0;
  const pail = () => { const w = Math.min(150, W * 0.36, H * 0.34); return { x: W / 2, y: W > H ? H * 0.70 : H * 0.735, w, h: w * 354 / 300 }; };
  function shell(c, x, y, a, len, im = art.sooty, dark = 0) { const z = len / art.len; c.save(); c.translate(x, y); c.rotate(a - art.neck); if (im.naturalWidth) c.drawImage(im, 5 * 128, 2 * 128, 128, 128, -art.cx * z, -art.cy * z, 128 * z, 128 * z); c.restore(); }
  function ground(c) {
    if (!dirt || dirt.width !== Math.round(W) || dirt.height !== Math.round(H)) { dirt = Object.assign(document.createElement('canvas'), { width: Math.round(W), height: Math.round(H) }); const g = dirt.getContext('2d'); g.fillStyle = '#a88a60'; g.fillRect(0, 0, W, H);
      if (dirtIm && dirtIm.naturalWidth) { const iw = dirtIm.naturalWidth, ih = dirtIm.naturalHeight, S = Math.max(W, H) * 1.1; g.drawImage(dirtIm, iw * 0.30, ih * 0.87, iw * 0.16, ih * 0.13, 0, 0, S, S); }
      let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < W * H / 260; i++) { const r = 0.5 + rnd() * rnd() * 3.4, x = rnd() * W, y = rnd() * H; g.fillStyle = 'rgba(30,20,10,.35)'; g.beginPath(); g.ellipse(x + r * 0.5, y + r * 0.6, r, r * 0.7, 0, 0, TAU); g.fill(); g.fillStyle = `rgba(${rnd() < 0.5 ? '214,190,150' : '120,96,66'},.8)`; g.beginPath(); g.ellipse(x, y, r, r * 0.75, rnd() * 3, 0, TAU); g.fill(); }
      // Where you lay: the mat's edge and two elbow marks.
      g.save(); g.translate(W / 2, H * 1.04); g.fillStyle = 'rgba(30,36,24,.94)'; g.beginPath(); g.roundRect(-W * 0.46, -H * 0.17, W * 0.92, H * 0.4, 8); g.fill(); g.strokeStyle = 'rgba(210,214,180,.16)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.roundRect(-W * 0.46 + 7, -H * 0.17 + 7, W * 0.92 - 14, H * 0.4, 6); g.stroke(); g.restore();
      const v = g.createRadialGradient(W * 0.5, H * 0.42, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.75); v.addColorStop(0, 'rgba(255,214,140,.10)'); v.addColorStop(1, 'rgba(14,10,6,.62)'); g.fillStyle = v; g.fillRect(0, 0, W, H); }
    c.drawImage(dirt, 0, 0, W, H);
  }
  function drawBrass(c, dt) {
    ground(c); const L = CASE.len * 1.18, P = pail(), z = P.w / 300;
    for (const q of cases) if (q.t < 0) { c.save(); c.translate(q.x + 2, q.y + 4); c.rotate(q.a); c.fillStyle = 'rgba(20,12,4,.5)'; c.beginPath(); c.ellipse(0, 0, L * 0.5, 6, 0, 0, TAU); c.fill(); c.restore(); shell(c, q.x, q.y, q.a, L); }
    // The pail, the brass already in it, then the cases still in the air.
    c.fillStyle = 'rgba(20,12,4,.45)'; c.beginPath(); c.ellipse(P.x + P.w * 0.14, P.y + P.h * 0.82, P.w * 0.44, P.h * 0.15, 0, 0, TAU); c.fill(); const im = pic('ride_bucket'); if (im.naturalWidth) c.drawImage(im, P.x - P.w / 2, P.y, P.w, P.h);
    c.save(); c.beginPath(); c.ellipse(P.x, P.y + 85 * z, 126 * z, 79 * z, 0, 0, TAU); c.clip(); c.fillStyle = 'rgba(12,10,6,.38)'; c.fillRect(P.x - P.w, P.y, P.w * 2, P.h); const lift = Math.min(26, inPail.length * 0.8) * z; for (const q of inPail) shell(c, P.x + q.x * 86 * z, P.y + (122 + q.y * 36) * z - lift, q.a, L * 0.92); c.restore();
    for (const q of cases) if (q.t >= 0 && q.t < 1) { q.t = Math.min(1, q.t + dt / 0.42); const u = q.t, x = mix(q.x, P.x + q.dx, u), y = mix(q.y, P.y + 90 * z, u) - Math.sin(u * Math.PI) * 60; shell(c, x, y, q.a + u * 7, L * (1 + 0.25 * Math.sin(u * Math.PI))); if (q.t >= 1) landed(); }
    if (!got && !calm() && cases.length) { const u = (t * 0.45) % 1, x = W * (0.2 + 0.6 * u), y = H * (0.52 - 0.10 * Math.sin(u * Math.PI)); c.strokeStyle = `rgba(255,226,160,${0.75 * Math.sin(u * Math.PI)})`; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 17, 0, TAU); c.stroke(); }
    return cases.some((q) => q.t >= 0 && q.t < 1) || !got;
  }
  function landed() { got++; let k = got * 0.6180; inPail.push({ x: ((k * 2.3) % 1 - 0.5) * 1.7, y: ((k * 5.1) % 1 - 0.5) * 1.7, a: k * 9 }); audio.brass?.(Math.random(), 0.8); buzz(6); say(); if (got >= cases.length) allIn?.(); }
  function take(list) { list.forEach((q) => { q.t = 0; q.dx = (Math.random() - 0.5) * 40; }); }
  function say() { $('#roSay').textContent = got >= cases.length ? 'Not one left behind.' : got ? `${got} of ${cases.length}` : 'Police your brass. Sweep it up.'; }
  function gather(all) { const left = cases.filter((q) => q.t < 0); if (!left.length) return; if (all) { const mine = run; left.forEach((q, i) => setTimeout(() => { if (mine === run && q.t < 0) { take([q]); wake(); } }, i * 32)); } else if (left.length <= Math.max(1, cases.length * 0.08)) take(left); }

  // ---------------------------------------------------------------- the bus
  const cactus = (c, x, y, s, k) => { c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = s * 0.13; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - s); if (k !== 2) { c.moveTo(x, y - s * 0.42); c.quadraticCurveTo(x - s * 0.27, y - s * 0.40, x - s * 0.27, y - s * 0.74); } if (k) { c.moveTo(x, y - s * 0.52); c.quadraticCurveTo(x + s * 0.25, y - s * 0.50, x + s * 0.25, y - s * 0.86); } c.stroke(); };
  function drawBus(c, dt) {
    const still = calm(), wide = W > H, bump = still ? 0 : Math.sin(t * 9.1) * 0.5 + Math.sin(t * 23) * 0.35 + Math.max(0, Math.sin(t * 0.83) - 0.985) * 180; if (!still) road += dt * 330; sun += ((beat - 1) / 2 - sun) * (1 - Math.exp(-dt * 0.9));
    let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3b4236'); g.addColorStop(1, '#171b16'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const m = wide ? { x: 18, y: 62, w: W * 0.56 - 18, h: H - 84 } : { x: 14, y: 92, w: W - 28, h: H * (H < 700 ? 0.27 : 0.42) }; m.y += bump * 0.6;
    c.save(); c.beginPath(); c.roundRect(m.x, m.y, m.w, m.h, 26); c.clip();
    // Far to near, each layer faster than the one behind it.
    const sky = pic('ride_sky'), S = m.h * 1.16, sw = S * 1.5, hy = m.y + m.h * 0.80, sy = hy - S * 0.80; if (sky.naturalWidth) { let x = -((road * 0.02) % sw); for (; x < m.w; x += sw - 1) c.drawImage(sky, m.x + x, sy, sw, S); }
    const dark = 0.62 * sun; c.fillStyle = `rgba(10,12,34,${dark.toFixed(3)})`; c.fillRect(m.x, m.y, m.w, m.h); if (sun > 0.35) for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(240,244,255,${(clamp((sun - 0.35) * 1.5) * (0.4 + 0.5 * Math.abs(Math.sin(t * 0.9 + i * 2.1)))).toFixed(3)})`; c.fillRect(m.x + ((i * 0.75488) % 1) * m.w, m.y + ((i * 0.56984) % 1) * m.h * 0.48, 1.4, 1.4); }
    c.fillStyle = '#1b1318'; c.fillRect(m.x, hy - 2 - bump, m.w, m.h); const lane = (k, gap, f) => { const o = road * k, i0 = Math.floor(o / gap) - 1; for (let i = i0; i * gap - o < m.w + gap; i++) { const q = Math.abs(Math.sin(i * 91.7) * 43758.5) % 1; f(m.x + i * gap - o + q * gap * 0.6, q, i); } };
    c.strokeStyle = '#171016'; lane(0.14, m.w * 0.27, (x, q, i) => cactus(c, x, hy + 5 - bump, m.h * (0.12 + 0.09 * q), ((i % 3) + 3) % 3)); c.fillStyle = '#150f14'; lane(0.14, 46, (x, q) => { c.beginPath(); c.ellipse(x, hy + 3 - bump, 10 + 18 * q, 4 + 6 * q, 0, 0, TAU); c.fill(); });
    c.strokeStyle = '#0f0b10'; lane(0.45, m.w * 0.95, (x, q, i) => cactus(c, x, hy + m.h * 0.10 - bump, m.h * (0.40 + 0.16 * q), ((i % 3) + 3) % 3)); c.fillStyle = '#0f0b10'; c.fillRect(m.x, hy + m.h * 0.09 - bump, m.w, m.h);
    // The range fence close by: posts whip past, the wires only rise and fall.
    c.fillStyle = 'rgba(8,6,9,.9)'; lane(1.5, 210, (x) => { c.fillRect(x, hy - m.h * 0.04 - bump * 1.5, 5, m.h * 0.3); }); c.strokeStyle = 'rgba(8,6,9,.8)'; c.lineWidth = 1.2; for (const k of [0, 0.05]) { c.beginPath(); for (let x = 0; x <= m.w; x += 14) c.lineTo(m.x + x, hy + m.h * (0.0 + k) - bump * 1.5 + 3 * Math.sin((x + road * 1.5) / 210 * TAU)); c.stroke(); }
    const pane = pic(wet ? 'ride_rain' : 'ride_dust'); if (pane.naturalWidth) { c.globalAlpha = wet ? 0.75 : 0.42 * (1 - 0.5 * sun); const s = Math.max(m.w / 768, m.h / 512); c.drawImage(pane, m.x + (m.w - 768 * s) / 2, m.y + (m.h - 512 * s) / 2, 768 * s, 512 * s); c.globalAlpha = 1; }
    g = c.createLinearGradient(m.x, m.y, m.x + m.w, m.y + m.h); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(0.32, 'rgba(255,255,255,.02)'); g.addColorStop(0.36, 'rgba(255,255,255,.07)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(m.x, m.y, m.w, m.h); c.restore();
    // The frame: rubber, a painted wall, the latch bar, and the last light lying across it.
    c.lineWidth = 11; c.strokeStyle = '#0c0e0b'; c.beginPath(); c.roundRect(m.x, m.y, m.w, m.h, 26); c.stroke(); c.lineWidth = 1.4; c.strokeStyle = 'rgba(255,236,200,.22)'; c.beginPath(); c.roundRect(m.x - 6, m.y - 6, m.w + 12, m.h + 12, 31); c.stroke();
    const by = m.y + m.h * 0.27; g = c.createLinearGradient(0, by - 5, 0, by + 5); g.addColorStop(0, '#c9c6b4'); g.addColorStop(0.5, '#77786b'); g.addColorStop(1, '#2e302a'); c.fillStyle = g; c.fillRect(m.x + 5, by - 5, m.w - 10, 10); c.fillStyle = '#23261f'; for (const s of [0.07, 0.93]) { c.beginPath(); c.roundRect(m.x + m.w * s - 11, by - 9, 22, 18, 3); c.fill(); }
    if (!wide) { const y = m.y + m.h + 14; g = c.createLinearGradient(0, y, 0, y + H * 0.24); g.addColorStop(0, 'rgba(255,150,80,0)'); g.addColorStop(0.25, `rgba(255,150,80,${0.17 * (1 - sun)})`); g.addColorStop(1, 'rgba(255,150,80,0)'); c.fillStyle = g; c.fillRect(0, y, W, H * 0.24); }
    c.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(wide ? m.x + m.w * (i + 0.5) / 7 : W * (i + 0.5) / 7, m.y - 20, 2.4, 0, TAU); c.fill(); }
    return !still || Math.abs((beat - 1) / 2 - sun) > 0.01;
  }
  function wake() { if (!raf && mode) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) { raf = 0; if (!mode) return; const dt = clamp((now - last) / 1000, 0, 0.05); last = now; t += dt; const w = el.clientWidth, h = el.clientHeight, k = Math.min(2, devicePixelRatio || 1); if (!w || !h) { raf = requestAnimationFrame(frame); return; } if (w !== W || h !== H || cv.width !== Math.round(w * k)) { const sx = W ? w / W : 1, sy = H ? h / H : 1; for (const q of cases) { q.x *= sx; q.y *= sy; } W = w; H = h; cv.width = Math.round(w * k); cv.height = Math.round(h * k); if (mode === 'brass' && !cases.laid) lay(); }
    const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H); let more = mode === 'brass' ? drawBrass(c, dt) : drawBus(c, dt); shade += (shadeTo - shade) * (1 - Math.exp(-dt * (calm() ? 60 : 9))); if (shade > 0.004) { c.fillStyle = `rgba(8,10,8,${shade.toFixed(3)})`; c.fillRect(0, 0, W, H); more = true; } if (more) raf = requestAnimationFrame(frame); }
  const lay = () => { const n = cases.n || 0; cases = scatter(n, W, H, n + 3); cases.laid = true; };
  addEventListener('resize', wake);
  cv.addEventListener('pointerdown', (e) => { if (mode !== 'brass' || finger) return; const b = cv.getBoundingClientRect(); finger = { id: e.pointerId, x: e.clientX - b.left, y: e.clientY - b.top }; try { cv.setPointerCapture(e.pointerId); } catch { /* fine */ } take(swept(cases, finger.x, finger.y, finger.x, finger.y)); gather(); wake(); });
  cv.addEventListener('pointermove', (e) => { if (!finger || e.pointerId !== finger.id) return; const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; take(swept(cases, finger.x, finger.y, x, y)); finger.x = x; finger.y = y; gather(); wake(); });
  for (const q of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(q, (e) => { if (finger && e.pointerId === finger.id) finger = null; });
  const tapOf = (b) => new Promise((ok) => { b.onclick = () => { b.onclick = null; ok(); }; }), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // rounds: cases on the ground. beats: [{ kick, head, line }], already worded. rain: wet glass. Resolves when it is over, however it ends.
  async function play({ rounds = 0, beats = [], light = 'midday', rain = false }) {
    const mine = ++run, go = $('#roGo'), box = $('#roBeat'); let quit; const skipped = new Promise((ok) => { quit = ok; }); $('#roSkip').onclick = () => quit('skip'); for (const n of ['ride_bucket', 'ride_sky', rain ? 'ride_rain' : 'ride_dust']) pic(n);
    dirt = null; dirtIm = new Image(); dirtIm.onload = () => { dirt = null; wake(); }; dirtIm.src = `${plates}plate_${light}.jpg`; wet = rain; cases = []; cases.n = Math.min(45, rounds); inPail = []; got = 0; finger = null; W = H = 0; shade = 1; shadeTo = 0; sun = 0; beat = 1; box.hidden = true; el.hidden = false; el.className = ''; mode = 'brass'; wake();
    const day = (async () => {
      if (cases.n) { $('#roKick').textContent = 'Lane 7 is cold'; const all = new Promise((ok) => { allIn = ok; }); say(); $('#roSay').textContent = 'Police your brass. Sweep it up.'; go.textContent = 'Pick it up for me'; go.className = 'soft'; go.onclick = () => { go.onclick = null; gather(true); }; await all; allIn = null; say(); await wait(700); }
      shadeTo = 1; wake(); await wait(calm() ? 60 : 420); if (mine !== run) return 'gone'; mode = 'bus'; shade = 1; shadeTo = 0; el.className = 'bus'; audio.busDoor?.(); audio.engine?.(true); $('#roKick').textContent = 'The ride home'; $('#roSay').textContent = ''; box.hidden = false; go.className = '';
      for (let i = 0; i < beats.length; i++) { beat = i + 1; const b = beats[i]; box.querySelector('span').textContent = b.kick; box.querySelector('b').textContent = b.head; box.querySelector('p').textContent = b.line || ''; box.querySelector('i').innerHTML = beats.map((_, j) => `<u class="${j === i ? 'on' : ''}"></u>`).join(''); box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); go.textContent = i < beats.length - 1 ? 'Next' : 'See the full card'; if (i) audio.tick?.(520, 0.05, 0.06); wake(); await tapOf(go); if (mine !== run) return 'gone'; }
      return 'home'; })();
    const out = await Promise.race([day, skipped]); if (mine === run) { run++; mode = ''; cancelAnimationFrame(raf); raf = 0; allIn = null; el.hidden = true; } audio.engine?.(false); return out;
  }
  return { play, stop() { if (el.hidden) return; $('#roSkip').click(); }, get active() { return !el.hidden; }, get state() { return { mode, got, of: cases.length, beat }; } };
}
