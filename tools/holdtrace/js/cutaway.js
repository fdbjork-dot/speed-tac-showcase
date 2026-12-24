// A look inside while you learn to press: what your finger is doing to the trigger, the hammer and the catch.
// A teaching drawing, not a plan: no sizes, single shots only. It moves only by the engine's triggerFeel and the
// thumb (y, 0 to 1), and by the shots the page reports. It never decides a break, a reset or a pass.
export const SWING_S = 0.20, BACK_S = 0.24, FIRED = -80, CAUGHT = 6, CLEAR = 11;   // degrees; the swing is slowed down so you can see it
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, u) => a + (b - a) * u, ease = (u) => u * u * (3 - 2 * u);
// Pure. step() takes this frame's y, the feel, whether a round just went, and whether the trigger has come back to its reset.
export function createSear() {
  let phase = 'ready', t = 0, hammer = 0, from = 0;
  return {
    step(dt, { y = 0, feel, fired = false, reset = false }) {
      if (fired) { phase = 'swing'; t = 0; from = hammer; }
      t += dt;
      if (phase === 'swing') { hammer = mix(from, FIRED, clamp(t / SWING_S) ** 2); if (t >= SWING_S) { phase = 'back'; t = 0; } }
      else if (phase === 'back') { hammer = mix(FIRED, CAUGHT, ease(clamp(t / BACK_S))); if (t >= BACK_S) { phase = 'caught'; t = 0; } }
      else if (phase === 'caught') { hammer = CAUGHT; if (reset || y <= feel.resetAt) { phase = 'drop'; t = 0; } }
      else if (phase === 'drop') { hammer = mix(CAUGHT, 0, clamp(t / 0.06)); if (t >= 0.06) { phase = 'ready'; hammer = 0; t = 0; } }
      const trigger = CLEAR * Math.min(1.25, y / feel.breakAt), word = phase === 'swing' || phase === 'back' ? 'break' : phase === 'caught' ? 'caught' : phase === 'drop' ? 'reset' : y < 0.02 ? (t < 0.7 && from ? 'reset' : 'rest') : y < feel.wallAt - 0.01 ? 'slack' : y < feel.wallAt + 0.03 ? 'wall' : 'press';
      return { trigger, hammer, phase, word };
    },
    get phase() { return phase; }, clear() { phase = 'ready'; t = 0; hammer = 0; from = 0; } };
}
export const SAY = { rest: ['Ready', 'The edge holds the hammer.'], slack: ['Slack', 'Nothing holds it yet.'], wall: ['The wall', 'Now you feel the edge.'], press: ['Press', 'The edge is sliding off.'], break: ['Break', 'Hammer falls. Slowed down.'], caught: ['Hold it back', 'The catch has the hammer.'], reset: ['Reset', 'Click. Ready again.'] };
export function createCutaway({ host, store }) {
  const el = document.createElement('div'); el.id = 'cut'; el.hidden = true; el.innerHTML = '<button aria-expanded="true" aria-label="Look inside the trigger"><canvas aria-hidden="true"></canvas><span><b></b><small></small></span></button>'; host.appendChild(el);
  const cv = el.querySelector('canvas'), btn = el.querySelector('button'), sear = createSear(); let open = store.get('ht_cut', true) !== false, word = '', shots = null;
  const fold = () => { el.classList.toggle('shut', !open); btn.setAttribute('aria-expanded', open); if (!open) { el.querySelector('b').textContent = 'Look inside'; el.querySelector('small').textContent = ''; } word = ''; };
  btn.addEventListener('pointerdown', (e) => e.stopPropagation()); btn.onclick = () => { open = !open; store.set('ht_cut', open); fold(); }; fold();
  function part(g, x, y, deg, col, dark, path, lit) { g.save(); g.translate(x, y); g.rotate(deg * Math.PI / 180); g.beginPath(); path(g); g.closePath(); const q = g.createLinearGradient(-20, -40, 20, 40); q.addColorStop(0, col); q.addColorStop(1, dark); g.fillStyle = q; g.fill(); g.lineJoin = 'round'; g.lineWidth = lit ? 2.2 : 1.2; g.strokeStyle = lit ? '#fff3cf' : 'rgba(8,12,10,.7)'; g.stroke(); g.restore(); }
  function draw(s) {
    const W = cv.clientWidth, H = cv.clientHeight; if (!W) return; const k = Math.min(3, devicePixelRatio || 1); if (cv.width !== Math.round(W * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); } const g = cv.getContext('2d'); g.setTransform(k * W / 170, 0, 0, k * W / 170, 0, 0); g.clearRect(0, 0, 170, 140);
    // The wall of the receiver, cut open.
    g.fillStyle = '#26302b'; g.beginPath(); g.roundRect(4, 26, 162, 74, 7); g.fill(); g.fillStyle = '#121916'; g.beginPath(); g.roundRect(11, 32, 148, 62, 5); g.fill(); g.fillStyle = '#26302b'; g.fillRect(88, 92, 44, 8); g.fillStyle = '#121916'; g.fillRect(96, 91, 30, 10);
    const hp = [64, 60], tp = [108, 84], cat = s.word === 'caught', edge = s.word === 'wall' || s.word === 'press';
    // The hammer's push, the spring it comes from.
    g.strokeStyle = 'rgba(190,204,196,.45)'; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 5 + s.hammer * Math.PI / 180, r = 5 + i * 0.35; g.lineTo(hp[0] + Math.cos(a) * r, hp[1] + Math.sin(a) * r); } g.lineTo(26, 88); g.stroke();
    // The hammer: a head that swings, a tooth for the catch, and a hook underneath that the edge holds.
    part(g, ...hp, s.hammer, '#f3c869', '#97691d', (q) => { q.moveTo(-9, -4); q.lineTo(6, -11); q.lineTo(40, -31); q.lineTo(52, -14); q.lineTo(31, 0); q.lineTo(33, 8); q.lineTo(24, 8); q.lineTo(19, 3); q.lineTo(9, 9); q.lineTo(12, 27); q.lineTo(2, 28); q.lineTo(-6, 10); }, s.word === 'break');
    // The catch rides on the trigger and reaches over the hammer.
    part(g, ...tp, -s.trigger * 0.9 + (cat ? 0 : 3), '#ff8d5c', '#a63d1d', (q) => { q.moveTo(-5, 4); q.lineTo(-6, -26); q.lineTo(-17, -29); q.lineTo(-17, -36); q.lineTo(2, -37); q.lineTo(6, 4); }, cat);
    // The trigger: the blade under your finger, and its nose up front.
    part(g, ...tp, -s.trigger, '#eef1ea', '#87908a', (q) => { q.moveTo(8, -5); q.lineTo(-22, -5); q.lineTo(-24, -8); q.lineTo(-32, -8); q.lineTo(-32, 4); q.lineTo(-7, 7); q.quadraticCurveTo(-17, 28, -6, 50); q.lineTo(3, 48); q.quadraticCurveTo(-5, 28, 8, 7); }, false);
    for (const p of [hp, tp]) { g.fillStyle = '#0d120f'; g.beginPath(); g.arc(...p, 5, 0, 7); g.fill(); g.strokeStyle = '#a9b3ac'; g.lineWidth = 1.8; g.stroke(); }
    if (edge || cat) { const [x, y] = edge ? [76, 80 + s.trigger * 0.5] : [102, 60]; g.strokeStyle = '#fff3cf'; g.lineWidth = 1.8; g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); }
    if (s.trigger > 0.4) { g.fillStyle = '#ffb347'; const x = 72 + s.trigger * 0.9; g.beginPath(); g.moveTo(x + 11, 118); g.lineTo(x, 112); g.lineTo(x, 124); g.fill(); }
  }
  return {
    // o: { on, y, feel, shots, reset }. shots is the page's own count, so one round is one swing.
    frame(dt, o) { if (el.hidden === o.on) { el.hidden = !o.on; sear.clear(); shots = o.shots; } if (!o.on) return; const s = sear.step(dt, { y: o.y, feel: o.feel, fired: o.shots > shots, reset: o.reset }); shots = o.shots; if (!open) return; draw(s); if (s.word !== word) { word = s.word; el.dataset.word = word; el.querySelector('b').textContent = SAY[word][0]; el.querySelector('small').textContent = SAY[word][1]; } },
    get word() { return word; } };
}
