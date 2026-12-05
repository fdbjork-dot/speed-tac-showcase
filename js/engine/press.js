// Speed-Tac Simulation Engine — the trigger press as a motion, motion aiming, and "why did that miss".
// The UI records the thumb sliding down a track; the engine judges the squeeze. A smooth, straight
// slide breaks clean. A jerk, a slap or a sideways drift pushes the round, scaled by the trigger
// that is installed. Pure functions, no DOM.
import { PRESS, MOTION_AIM, SHOOTER } from './catalog.js';
import { clamp, lerp } from './util.js';
import { moaToInches } from './range.js';

// What the UI needs to draw the track for the installed trigger. rng picks the hidden break point.
export function triggerTrack(stats, rng = null) {
  const trig = stats.parts.trigger;
  const jitter = rng ? (rng() * 2 - 1) * PRESS.break_jitter : 0;
  return {
    label: PRESS.label,
    lengthPx: Math.round(PRESS.track_base_px * (0.55 + 0.45 * (trig.pull_rel ?? 1))),   // heavier pull, longer slide
    wallAt: trig.stages === 2 ? PRESS.wall_at : null,        // UI: resist or bump here
    breakAt: Number(clamp(PRESS.break_at + jitter, 0.6, 0.95).toFixed(3)),   // do not draw this
    minPressS: PRESS.min_press_s, goodPressS: PRESS.good_press_s,
  };
}

// What the trigger feels like under the finger, in the same 0..1 travel as the track.
//   slack (free travel) -> wallAt (resistance starts) -> creep -> breakAt (hidden) -> overtravelTo.
//   Let the trigger forward to resetAt and it resets: you can press again from there without
//   coming all the way off (riding the reset). judgeTrack: hand this to evaluatePress so the press
//   is judged from the wall on, where the real work is.
export function triggerFeel(stats, track) {
  const trig = stats.parts.trigger, rel = trig.pull_rel ?? 1, two = trig.stages === 2;
  const wallAt = two ? track.wallAt : PRESS.slack_to;
  const resetAt = Number(clamp(track.breakAt - PRESS.reset_travel * rel, wallAt + 0.04, track.breakAt - 0.08).toFixed(3));
  return { label: PRESS.label, stages: two ? 2 : 1, wallAt, breakAt: track.breakAt, breakFrom: clamp(PRESS.break_at - PRESS.break_jitter, 0.6, 0.95), breakTo: clamp(PRESS.break_at + PRESS.break_jitter, 0.6, 0.95),
    overtravelTo: Number(Math.min(1, track.breakAt + PRESS.overtravel).toFixed(3)), resetAt, grit: Number(clamp(rel - 0.35, 0.1, 1).toFixed(2)), creepTicks: Math.max(2, Math.round(PRESS.creep_ticks * rel)),
    judgeTrack: { ...track, wallAt } };
}

// samples: [{ t, y, x }] from first touch. t seconds; y 0..1 down the track; x sideways in track
// lengths, + = toward the shooter's left. Returns the press result to hand to resolveShot.
// opts.fromReset: the press started at the reset point, not from a relaxed finger. It is short by
// nature, so the slap clock is the reset one and evenness is judged from where it started.
export function evaluatePress(samples, track, opts = {}) {
  const out = { label: PRESS.label, broke: false, breakT: null, durationS: 0, quality: 0, magMult: 1, biasX: 0, biasY: -0.35,
                evenness: null, driftX: 0, call: 'no_break', line: 'The trigger never broke. Press through.' };
  if (!samples || samples.length < 2) return out;
  const bi = samples.findIndex((s) => s.y >= track.breakAt);
  if (bi < 0) return out;
  const used = samples.slice(0, bi + 1), t0 = used[0].t, tB = used[bi].t;
  out.broke = true; out.breakT = tB; out.durationS = Number((tB - t0).toFixed(3));
  // Evenness is judged over the whole press (from the wall on a two-stage: pausing there is correct).
  // Sideways drift is judged over the last stretch before the break.
  const evenFrom = opts.fromReset ? samples[0].y : track.wallAt != null ? track.wallAt + 0.02 : 0.08;
  const evenSeg = used.filter((s) => s.y >= evenFrom);
  const judged = evenSeg.length >= 3 ? evenSeg : used;
  const driftSeg = used.filter((s) => s.y >= track.breakAt - PRESS.judge_from);
  const dseg = driftSeg.length >= 2 ? driftSeg : used;
  // Speed in fixed time slices, so uneven touch-event timing does not read as a jerky press.
  const speeds = [];
  const tA = judged[0].t, tZ = judged[judged.length - 1].t;
  const slice = Math.max(PRESS.slice_s, (tZ - tA) / 24);
  const yAt = (t) => {
    let i = 1; while (i < judged.length - 1 && judged[i].t < t) i++;
    const a = judged[i - 1], b = judged[i], span = Math.max(1e-4, b.t - a.t);
    return a.y + (b.y - a.y) * clamp((t - a.t) / span, 0, 1);
  };
  for (let t = tA; t + slice <= tZ + 1e-6; t += slice) speeds.push((yAt(t + slice) - yAt(t)) / slice);
  if (speeds.length < 2) speeds.push((judged[judged.length - 1].y - judged[0].y) / Math.max(1e-4, tZ - tA));
  const mean = speeds.reduce((a, v) => a + v, 0) / Math.max(1, speeds.length);
  const sd = Math.sqrt(speeds.reduce((a, v) => a + (v - mean) ** 2, 0) / Math.max(1, speeds.length));
  const cv = mean > 1e-6 ? sd / mean : 3;
  const jerk = clamp((cv - PRESS.clean_cv) / (PRESS.rough_cv - PRESS.clean_cv), 0, 1);
  const goodS = opts.fromReset ? PRESS.reset_good_press_s : PRESS.good_press_s, minS = opts.fromReset ? PRESS.reset_min_press_s : PRESS.min_press_s;
  const slap = clamp((goodS - out.durationS) / (goodS - minS), 0, 1);
  const rough = Math.max(jerk, slap);
  const drift = dseg[dseg.length - 1].x - dseg[0].x;
  out.evenness = Number((1 - jerk).toFixed(2));
  out.driftX = Number(drift.toFixed(3));
  out.magMult = Number(lerp(PRESS.clean_mult, PRESS.rough_mult, rough).toFixed(3));
  out.biasX = Number(clamp(drift / PRESS.full_drift, -1, 1).toFixed(3));
  out.biasY = Number((-(0.15 + 0.7 * rough)).toFixed(3));      // a rough press dips the muzzle
  out.quality = Math.round(100 * (1 - clamp(0.7 * rough + 0.3 * Math.abs(out.biasX), 0, 1)));
  if (slap >= jerk && slap > 0.6) { out.call = 'slapped'; out.line = 'You slapped it. Take up the slack, then press.'; }
  else if (jerk > 0.55) { out.call = 'jerked'; out.line = 'Smooth, then a snatch at the end. Keep the same speed through the break.'; }
  else if (Math.abs(out.biasX) > 0.45) { out.call = out.biasX > 0 ? 'pushed_left' : 'pushed_right'; out.line = `Your press went ${out.biasX > 0 ? 'left' : 'right'}. Straight back.`; }
  else if (out.quality >= 80) { out.call = 'clean'; out.line = 'Clean press.'; }
  else { out.call = 'ok'; out.line = 'Decent press. A little steadier through the break.'; }
  return out;
}

// Follow-through: the trigger stays held to the rear after the shot breaks. Coming off it early
// does not move a round that has already left, but it is the habit that goes with flinching, and
// it makes the sights bounce harder so the next shot is slower.
export function evaluateFollowThrough(heldAfterS) {
  const held = Math.max(0, heldAfterS || 0), ok = held >= PRESS.follow_through_s;
  const short = clamp(1 - held / PRESS.follow_through_s, 0, 1);
  return {
    label: PRESS.label, ok, heldS: Number(held.toFixed(2)),
    recoveryMult: ok ? 1 : Number(lerp(1, PRESS.early_release_recovery_mult, short).toFixed(2)),
    qualityPenalty: Math.round(20 * short),
    line: ok ? 'Good follow-through. Now let it reset.' : 'You came off the trigger early. Hold it back until the sights settle.',
  };
}

// --- Motion aim: the phone is the rifle. Feed device tilt, get where the sights point (MOA). ---
// state: null on the first call. sample: { xDeg, yDeg } tilt already mapped by the UI so that
// +xDeg = muzzle toward the shooter's left and +yDeg = muzzle up (the UI handles portrait/landscape).
// opts: { position } steadier positions damp the motion like a real support does.
export function motionAimStep(state, sample, dtSec, opts = {}) {
  const st = state || { refX: sample.xDeg, refY: sample.yDeg, xMoa: 0, yMoa: 0 };
  const support = opts.position ? Math.sqrt((SHOOTER.positions[opts.position] || { sway_mult: 1 }).sway_mult) : 1;
  const k = MOTION_AIM.moa_per_deg * support;
  const tx = clamp((sample.xDeg - st.refX) * k, -MOTION_AIM.max_moa, MOTION_AIM.max_moa);
  const ty = clamp((sample.yDeg - st.refY) * k, -MOTION_AIM.max_moa, MOTION_AIM.max_moa);
  const a = 1 - Math.exp(-Math.max(0, dtSec) / MOTION_AIM.smoothing_tau_s);
  return { refX: st.refX, refY: st.refY, xMoa: st.xMoa + (tx - st.xMoa) * a, yMoa: st.yMoa + (ty - st.yMoa) * a };
}
// "Hold it where you want center to be, then tap": makes the current tilt the new straight-ahead.
export function motionAimRecenter(state, sample) {
  return { refX: sample.xDeg, refY: sample.yDeg, xMoa: 0, yMoa: 0 };
}

// --- Why did that round land there? One line, from the shot's own parts. ---
// shot: a resolveShot / resolveQualShot result. press: the evaluatePress result for it, if any.
export function explainShot(shot, press = null) {
  const p = shot.parts;
  const dir = (x, y) => {
    const ax = Math.abs(x), ay = Math.abs(y);
    const h = x > 0 ? 'left' : 'right', v = y > 0 ? 'high' : 'low';
    return ax > ay * 2 ? h : ay > ax * 2 ? v : `${v} and ${h}`;
  };
  const inches = (moa) => moaToInches(Math.abs(moa), shot.distanceYd).toFixed(1);
  if (shot.hit) {
    return { cause: 'hit', line: press && press.call !== 'clean' && press.call !== 'ok' ? `Hit, but ${press.line.charAt(0).toLowerCase()}${press.line.slice(1)}` : 'Hit.' };
  }
  const mx = shot.impactXMoa, my = shot.impactYMoa, m = Math.hypot(mx, my) || 1;
  const share = (x, y) => (x * mx + y * my) / m;        // how much of the miss this part caused
  const causes = [
    { cause: 'press', v: share(p.pressX, p.pressY), x: p.pressX, y: p.pressY },
    { cause: 'zero',  v: share(p.zeroX, p.zeroY),   x: p.zeroX,  y: p.zeroY },
    { cause: 'hold',  v: share(0, p.dropY),          x: 0,        y: p.dropY },
    { cause: 'aim',   v: share(p.aimX, p.aimY),     x: p.aimX,   y: p.aimY },
    { cause: 'rifle', v: share(p.rifleX, p.rifleY), x: p.rifleX, y: p.rifleY },
  ].sort((a, b) => b.v - a.v);
  const top = causes[0], where = dir(mx, my), size = inches(m);
  const lines = {
    press: `Missed ${size} in ${where}. Your press moved it ${inches(Math.hypot(top.x, top.y))} in ${dir(top.x, top.y)}.`,
    zero:  `Missed ${size} in ${where}. Your zero is carrying it ${inches(Math.hypot(top.x, top.y))} in ${dir(top.x, top.y)}. That one is the sights, not you.`,
    hold:  `Missed ${size} in ${where}. The round is ${inches(top.y)} in ${top.y > 0 ? 'high' : 'low'} at this range. Use the hold.`,
    aim:   `Missed ${size} in ${where}. The sights were ${inches(Math.hypot(top.x, top.y))} in off when it broke.`,
    rifle: `Missed ${size} in ${where}. That was inside the rifle's own spread. Same thing again.`,
  };
  return { cause: top.cause, line: lines[top.cause], missInches: Number(size), shares: causes.map((c) => ({ cause: c.cause, moa: Number(c.v.toFixed(2)) })) };
}
