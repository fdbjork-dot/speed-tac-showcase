// Speed-Tac Simulation Engine — the shot tape.
// One shot, reviewed the way a coach with an electronic trainer reviews it: the hold before the
// press, the press itself, and the follow-through. Returns a 0-100 score, the five parts behind
// it, one coaching line, and the trace split into phases for the UI to draw.
import { TAPE } from './catalog.js';
import { clamp } from './util.js';

const score = (v, [good, bad]) => Math.round(clamp((bad - v) / (bad - good), 0, 1) * 100);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function pathStats(pts) {
  if (pts.length < 2) return { cx: pts[0]?.x ?? 0, cy: pts[0]?.y ?? 0, radius: 0, speed: 0 };
  const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  const radius = Math.sqrt(pts.reduce((a, p) => a + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0) / pts.length);
  let len = 0; for (let i = 1; i < pts.length; i++) len += dist(pts[i], pts[i - 1]);
  return { cx, cy, radius, speed: len / Math.max(1e-3, pts[pts.length - 1].t - pts[0].t) };
}

// samples: [{ t, x, y }] sight position in MOA relative to the target center (+x left, +y up),
//   recorded without the recoil kick, covering about a second before the break to half a second after.
// breakT: when the shot broke. releaseT: when the trigger was let go (null = still held).
// pressPushMoa: { x, y } how far the press moved the muzzle (shot.parts.pressX / pressY).
// inPause: did it break in the natural pause. ringMoa: the target's radius.
export function analyzeTape({ samples, breakT, releaseT = null, pressPushMoa = { x: 0, y: 0 }, inPause = true, ringMoa = 4 }) {
  const T = TAPE, out = { label: T.label, ok: false };
  if (!samples || samples.length < 4) return out;
  // The press shows up in the trace the way it does on a real barrel: the muzzle walks off the hold
  // over the last instant, and stays off until the shooter recovers.
  const trace = samples.map((s) => {
    const k = s.t <= breakT - T.press_s ? 0 : s.t <= breakT ? (s.t - (breakT - T.press_s)) / T.press_s : Math.max(0, 1 - (s.t - breakT) / T.follow_s);
    const phase = s.t < breakT - T.press_s ? 'hold' : s.t <= breakT ? 'press' : 'follow';
    return { t: s.t, x: s.x + pressPushMoa.x * k, y: s.y + pressPushMoa.y * k, phase };
  });
  const hold = trace.filter((p) => p.phase === 'hold' && p.t >= breakT - T.hold_from_s);
  const press = trace.filter((p) => p.phase === 'press');
  const follow = trace.filter((p) => p.phase === 'follow' && p.t <= breakT + T.follow_s);
  if (hold.length < 2 || !press.length) return out;
  const h = pathStats(hold), at = press[press.length - 1], center = { x: h.cx, y: h.cy };
  // The press and the follow-through are judged against the shooter's own wobble: a loose hold is
  // a hold problem, not a trigger problem.
  const slack = h.radius * 1.5;
  const aimOff = Math.hypot(h.cx, h.cy), pressShift = Math.max(0, dist(at, center) - slack);
  // Follow-through is how much the sights wander after the break, apart from recovering from the press.
  const rawAt = samples.filter((p) => p.t <= breakT).pop(), rawFollow = samples.filter((p) => p.t > breakT && p.t <= breakT + T.follow_s);
  const followShift = rawFollow.length ? Math.max(0, Math.max(...rawFollow.map((p) => dist(p, rawAt))) - slack) : 0;
  const heldS = (releaseT ?? breakT + T.follow_s) - breakT;
  const inRing = hold.filter((p) => Math.hypot(p.x, p.y) <= ringMoa).length / hold.length;
  const parts = {
    hold: Math.round((score(h.radius, T.hold_radius_moa) + score(h.speed, T.hold_speed_moa_s)) / 2),
    aim: score(aimOff / Math.max(0.1, ringMoa), T.aim_off_ring_share),
    press: score(pressShift, T.press_shift_moa),
    breath: inPause ? 100 : 35,
    follow: Math.round(score(followShift, T.follow_shift_moa) * clamp(heldS / T.follow_s, 0.25, 1)),
  };
  const total = Math.round(Object.entries(T.weights).reduce((a, [k, w]) => a + parts[k] * w, 0));
  const weakest = Object.entries(parts).sort((a, b) => a[1] - b[1])[0];
  // A shaky hold comes first: nothing after it can be read until the sights settle.
  const call = parts.hold < T.weak_below ? 'hold' : weakest[1] < T.weak_below ? weakest[0] : 'good';
  const lines = {
    hold: 'Your sights never settled. Build the position, then press.',
    aim: 'Steady, but parked off the middle. Move the whole hold onto the target.',
    press: 'The hold was good. The press pulled it off at the end.',
    breath: 'It broke mid-breath. Let it out, pause, then press.',
    follow: 'You left the shot early. Stay on the sights and the trigger.',
  };
  return {
    label: T.label, ok: true, total, parts,
    call, line: call !== 'good' ? lines[call] : (total >= 90 ? 'That is how it is done.' : 'Solid shot. Do it again.'),
    holdCenter: { x: Number(h.cx.toFixed(2)), y: Number(h.cy.toFixed(2)) },
    holdRadiusMoa: Number(h.radius.toFixed(2)), holdSpeedMoaS: Number(h.speed.toFixed(2)), timeOnTargetPct: Math.round(inRing * 100),
    pressShiftMoa: Number(pressShift.toFixed(2)), brokeInsideHold: pressShift <= 0.3,
    followShiftMoa: Number(followShift.toFixed(2)), heldS: Number(heldS.toFixed(2)),
    trace,
  };
}

// One shot, one lesson: what to show the shooter right after the round lands. A miss leads with
// where it went and what carried it there (explainShot); a hit leads with what the tape saw.
// why: explainShot(shot, press). tape: analyzeTape(...). Returns { score, focus, line, parts, hit }.
export function shotLesson({ why = null, tape = null, hit = false } = {}) {
  const ok = !!(tape && tape.ok), score = ok ? tape.total : null, parts = ok ? tape.parts : null;
  if (hit) return { hit: true, score, parts, focus: ok ? tape.call : 'good', line: ok ? tape.line : 'Hit.' };
  if (!why || !why.line) return { hit: false, score, parts, focus: ok ? tape.call : 'unknown', line: ok ? tape.line : 'Miss.' };
  // "The sights were off" is true but not a lesson when the tape can say why they were off.
  if (why.cause === 'aim' && ok && tape.call !== 'good' && tape.call !== 'aim')
    return { hit: false, score, parts, focus: tape.call, line: `${why.line.split('. ')[0]}. ${tape.line}` };
  return { hit: false, score, parts, focus: why.cause, line: why.line };
}

// A string of shots: averages, the part that keeps costing points, and whether it is getting better.
export function sessionTape(tapes) {
  const ok = (tapes || []).filter((t) => t && t.ok);
  if (!ok.length) return { label: TAPE.label, shots: 0, line: 'No shots yet.' };
  const avg = (f) => Math.round(ok.reduce((a, t) => a + f(t), 0) / ok.length);
  const parts = Object.fromEntries(Object.keys(TAPE.weights).map((k) => [k, avg((t) => t.parts[k])]));
  const weakest = Object.entries(parts).sort((a, b) => a[1] - b[1])[0];
  const half = Math.floor(ok.length / 2);
  const first = half ? ok.slice(0, half).reduce((a, t) => a + t.total, 0) / half : ok[0].total;
  const last = half ? ok.slice(-half).reduce((a, t) => a + t.total, 0) / half : ok[0].total;
  const trend = ok.length < 4 ? 'early' : last - first > 4 ? 'improving' : first - last > 4 ? 'slipping' : 'steady';
  const names = { hold: 'your hold', aim: 'where you park the sights', press: 'your trigger press', breath: 'your breathing', follow: 'your follow-through' };
  const trendLine = { early: '', improving: ' You are getting better as you go.', slipping: ' You are fading. Take a breath and reset.', steady: '' }[trend];
  return {
    label: TAPE.label, shots: ok.length, total: avg((t) => t.total), best: Math.max(...ok.map((t) => t.total)), parts,
    weakest: weakest[0], trend,
    line: (weakest[1] < TAPE.weak_below ? `Work on ${names[weakest[0]]}. It is costing you the most.` : 'No weak spot in that string.') + trendLine,
  };
}
