// Transparent decoration for the menu photograph. This clock and seed are
// private to the artwork, independent of the course, its clock and its wind.
const TAU = Math.PI * 2;
const { sin, cos } = Math;
const LIGHT = {
  dawn:     ['255,183,111', .27, .10],
  midday:   ['255,228,167', .15, .21],
  dusk:     ['255,178,89',  .26, .16],
  overcast: ['239,240,239', .08, .09],
};

// A single transparent strip of cirrus, built once from stretched value noise.
// Each pass uses a finer grid and follows the same shallow arc in the wind.
function cirrus(random) {
  const strip = document.createElement('canvas');
  const w = strip.width = 384, h = strip.height = 56;
  const pen = strip.getContext('2d');
  const image = pen.createImageData(w, h);
  const noise = Float32Array.from({ length: 8192 }, random);
  const blend = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
  function sample(x, y) {
    const i = Math.floor(x), j = Math.floor(y);
    const p = (i + 83 * j) & 4095;
    return blend(blend(noise[p], noise[p + 1], x - i),
                 blend(noise[p + 83], noise[p + 84], x - i), y - j);
  }
  for (let x = 0; x < w; ++x) {
    const u = x / w, falloff = sin(Math.PI * u) ** 2;
    for (let y = 0; y < h; ++y) {
      const v = y / h;
      const a = u * 5 + v * .8;
      const b = v * 5 + sin(u * 3) + .5 * sample(a, 4.3);
      const n = sample(a, b) * .55 + sample(a * 3, b * 3) * .28 + sample(a * 9, b * 8) * .17;
      const i = (x + y * w) * 4;
      image.data[i] = 255;
      image.data[i + 1] = 204;
      image.data[i + 2] = 147;
      image.data[i + 3] = 480 * Math.max(0, n - .38) * falloff * sin(Math.PI * v) ** 2;
    }
  }
  pen.putImageData(image, 0, 0);
  return strip;
}

// Soar in a thermal. Heading foreshortens the wings on each turn. A brief
// pair of wingbeats interrupts the glide, with the tips lagging the wrist.
function soar(ctx, x, y, span, heading, time) {
  const phase = time % 11.8;
  const effort = phase < 1.25 ? sin(phase * Math.PI / 1.25) ** 2 : 0;
  const beat = phase * TAU * 1.6;
  const wrist = -.15 - effort * .42 * sin(beat);
  const tip = -.21 - effort * .77 * sin(beat - .58);
  const turn = sin(heading), facing = cos(heading);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(.42 * turn + .055 * sin(time * 1.8));
  ctx.scale(span / 2, span / 2);
  ctx.fillStyle = '#281F1A';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * (.38 + .62 * Math.abs(facing)), 1);
    ctx.beginPath();
    ctx.moveTo(0, -.05);
    ctx.bezierCurveTo(.23, -.06, .42, wrist - .08, .55, wrist - .06);
    ctx.quadraticCurveTo(.82, tip - .02, 1, tip - .07);
    ctx.lineTo(.91, tip + .01);
    ctx.lineTo(.98, tip);
    ctx.quadraticCurveTo(.85, tip + .11, .61, wrist + .09);
    ctx.lineTo(.27, .03);
    ctx.lineTo(0, .085);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.ellipse(-.04 * turn, .02, .10 + .18 * Math.abs(turn), .103, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(.39 * turn - .083, .176);
  ctx.lineTo(.39 * turn + .083, .137);
  ctx.fill();
  ctx.restore();
}

export function createSky(canvas) {
  canvas.style.pointerEvents = 'none';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)');
  let seed = 82741;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
  const dust = Array.from({ length: 16 }, () => ({
    x: random(), y: .44 + random() * .46, speed: .009 + random() * .02,
    phase: random() * TAU, radius: .42 + random() ** 2 * 1.1,
  }));
  let active = false, visible = true, w = 0, h = 0, frame = 0;
  let light = LIGHT.midday, t = 0, last = 0, strip, glow;

  function draw() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = light[2];
    ctx.drawImage(strip, w * (.04 + .06 * sin(t * .018)), h * .20, w * .65, h * .15);
    ctx.drawImage(strip, w * (-.23 + .08 * sin(t * .024)), h * .30, w * .86, h * .12);
    const size = Math.min(1.4, w / 360, h / 235);
    const a = t * .265 + .34, b = t * .23 + 2;
    ctx.globalAlpha = .78;
    soar(ctx, w * (.592 + .094 * cos(a)), h * (.40 + .031 * sin(a)), 17 * size, a, t + 8);
    ctx.globalAlpha = .60;
    soar(ctx, w * (.585 + .082 * cos(b)), h * (.344 + .022 * sin(b)), 10 * size, b, t + 4);

    ctx.fillStyle = '#FFE5B4';
    for (const d of dust) {
      const u = (t * d.speed + d.x) % 1;
      const v = d.y + .025 * sin(t * .66 + d.phase) + .02 * cos(t * .34 + 8 * u);
      ctx.globalAlpha = (.26 + light[1]) * sin(Math.PI * u) * (.55 + .45 * sin(t * 1.09 + d.phase));
      ctx.beginPath();
      ctx.arc(w * u, h * v, d.radius, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    if (now - last >= 1000 / 12) {
      t += Math.min(.16, (now - last) / 1000);
      last = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    if (!active || !visible || document.hidden) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(900000 / (w * h)));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    const [color, intensity] = light;
    const x = w * .07, y = h * .49;
    glow = ctx.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * .53);
    glow.addColorStop(0, `rgba(${color},${intensity})`);
    glow.addColorStop(.44, `rgba(${color},${intensity * .4})`);
    glow.addColorStop(1, `rgba(${color},0)`);
    strip ||= cirrus(random);
    draw();
    last = performance.now();
    if (!quiet.matches) frame = requestAnimationFrame(tick);
  }
  const resize = new ResizeObserver(refresh);
  const viewport = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting === visible) return;
    visible = entry.isIntersecting;
    refresh();
  });

  return {
    start(themeName) {
      const next = LIGHT[themeName] || LIGHT.midday;
      if (active && light === next) return;
      light = next;
      if (!active) {
        active = visible = true;
        resize.observe(canvas);
        viewport.observe(canvas);
        quiet.addEventListener('change', refresh);
        document.addEventListener('visibilitychange', refresh);
      }
      refresh();
    },
    stop() {
      if (!active) return;
      active = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      viewport.disconnect();
      quiet.removeEventListener('change', refresh);
      document.removeEventListener('visibilitychange', refresh);
      ctx.clearRect(0, 0, w, h);
    },
  };
}
