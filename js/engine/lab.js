// Speed-Tac Simulation Engine — the try-it lab.
// Fire the same short string twice with one thing changed and read the two groups side by side.
// Everything here is MODELED. The lab only offers changes the engine models as affecting where a
// round lands (optic, trigger, position). The carrier is not offered: its relief geometry changes
// magazine seating only, so it has nothing to show on a group.
import { PARTS_BY_ID, SHOOTER, RANGE, PRESS } from './catalog.js';
import { qualTarget, onSilhouette } from './qual.js';
import { hashString, createSeededRng, sampleGaussianPair } from './util.js';
import { TRAJ } from './trajectory.js';
import { sessionTape } from './tape.js';

export const LAB = {
  label: 'MODELED',
  rounds: 5,
  distances_m: [100, 200, 300],
  even_within: 0.15,             // groups within 15% of each other are called even
  part_gap: 10,                  // a tape part has to move this many points to be worth naming
  kinds: {
    optic: { name: 'Optic', options: ['optic_reddot', 'optic_prism4x', 'optic_irons'] },
    trigger: { name: 'Trigger', options: ['trig_milspec', 'trig_enhanced', 'trig_twostage', 'trig_cassette'] },
    position: { name: 'Position', options: ['prone_supported', 'prone_unsupported', 'kneeling_supported', 'standing_supported', 'standing_unsupported'] },
  },
};

// What the engine knows about one option, for the "what changed" line.
export function labOption(kind, id) {
  if (kind === 'position') { const p = SHOOTER.positions[id]; return p ? { kind, id, name: p.name, swayMult: p.sway_mult } : null; }
  const part = PARTS_BY_ID.get(id); if (!part) return null;
  if (kind === 'optic') return { kind, id, name: part.shortName || part.name, magnification: part.magnification || 1 };
  if (kind === 'trigger') return { kind, id, name: part.shortName || part.name, pullLb: part.pull_weight, stages: part.stages || 1 };
  return null;
}

// shots: [{ x, y, hit, tape }] impacts in MOA from the target center (+x left, +y up).
export function labGroup(shots, distanceM = 100) {
  const s = (shots || []).filter((q) => q && Number.isFinite(q.x) && Number.isFinite(q.y)), n = s.length;
  if (!n) return { n: 0, hits: 0, centerX: 0, centerY: 0, meanRadiusMoa: 0, extremeSpreadMoa: 0, meanRadiusIn: 0, tape: sessionTape([]) };
  const cx = s.reduce((a, q) => a + q.x, 0) / n, cy = s.reduce((a, q) => a + q.y, 0) / n;
  const mr = s.reduce((a, q) => a + Math.hypot(q.x - cx, q.y - cy), 0) / n;
  let es = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) es = Math.max(es, Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y));
  const inPerMoa = 1.047 * (distanceM * 1.0936) / 100, r2 = (v) => Number(v.toFixed(2));
  return { n, hits: s.filter((q) => q.hit).length, centerX: r2(cx), centerY: r2(cy), meanRadiusMoa: r2(mr), extremeSpreadMoa: r2(es),
    meanRadiusIn: Number((mr * inPerMoa).toFixed(1)), tape: sessionTape(s.map((q) => q.tape)) };
}

const PART_NAME = { hold: 'hold', aim: 'aim', press: 'trigger press', breath: 'breathing', follow: 'follow-through' };

// a, b: { option: labOption(...), group: labGroup(...) }. Returns the verdict and the lines to show.
export function compareLab({ kind, a, b, distanceM = 100 }) {
  const A = a.option, B = b.option, ga = a.group, gb = b.group, lines = [];
  const enough = ga.n >= 3 && gb.n >= 3, big = Math.max(ga.meanRadiusMoa, gb.meanRadiusMoa);
  const rel = enough && big > 0 ? (gb.meanRadiusMoa - ga.meanRadiusMoa) / big : 0;
  const winner = !enough ? 'none' : Math.abs(rel) < LAB.even_within ? 'even' : rel > 0 ? 'a' : 'b';
  if (!enough) lines.push('Not enough rounds landed to read a group. Fire all of them.');
  else if (winner === 'even') lines.push(`No real difference in group size: ${ga.meanRadiusMoa.toFixed(1)} against ${gb.meanRadiusMoa.toFixed(1)} MOA.`);
  else { const w = winner === 'a' ? a : b, l = winner === 'a' ? b : a;
    lines.push(`Tighter with ${w.option.name}: ${w.group.meanRadiusMoa.toFixed(1)} MOA against ${l.group.meanRadiusMoa.toFixed(1)}. That is ${w.group.meanRadiusIn.toFixed(1)} in against ${l.group.meanRadiusIn.toFixed(1)} in at ${distanceM} m.`); }
  if (ga.hits !== gb.hits) lines.push(`Hits: ${ga.hits} of ${ga.n} with ${A.name}, ${gb.hits} of ${gb.n} with ${B.name}.`);
  // What the engine models the change as doing. Facts about the setup, not a promise about the shooter.
  if (kind === 'optic') lines.push(A.magnification === B.magnification ? `Both are ${A.magnification}x. The difference is the sight picture.`
    : `${A.name} is ${A.magnification}x, ${B.name} is ${B.magnification}x. Magnification shows you your wobble. It does not take it away.`);
  if (kind === 'trigger') lines.push(`${A.name} breaks near ${A.pullLb} lb, ${B.name} near ${B.pullLb} lb. Less weight and travel moves the sights less at the break.`);
  if (kind === 'position') { const lo = A.swayMult <= B.swayMult ? A : B, hi = lo === A ? B : A;
    lines.push(lo.swayMult === hi.swayMult ? 'Both positions carry the same wobble.' : `${hi.name} carries ${(hi.swayMult / lo.swayMult).toFixed(1)} times the wobble of ${lo.name.toLowerCase()}.`); }
  // The part of the shot that moved the most between the strings.
  let focus = null;
  if (ga.tape.shots && gb.tape.shots) { const d = Object.keys(PART_NAME).map((k) => ({ k, va: ga.tape.parts[k], vb: gb.tape.parts[k] })).sort((p, q) => Math.abs(q.va - q.vb) - Math.abs(p.va - p.vb))[0];
    if (Math.abs(d.va - d.vb) >= LAB.part_gap) { focus = d.k; lines.push(`The biggest change was your ${PART_NAME[d.k]}: ${d.va} with ${A.name}, ${d.vb} with ${B.name}.`); } }
  const caveat = `${Math.max(ga.n, gb.n)} rounds each is a small sample. Run it again before you trust it.`;
  return { label: LAB.label, kind, winner, relDiff: Number(rel.toFixed(2)), focus, lines, caveat };
}

// ---------------------------------------------------------------- free play
// One true-size target, any distance out to the trajectory model's limit. Not scored.
export const FREE = {
  label: 'MODELED',
  distances_m: Array.from({ length: (TRAJ.max_m - 100) / 50 + 1 }, (_, i) => 100 + i * 50),
  mags: [10, 10, 10],
  wind_mph: 8,                   // the steady crosswind when wind is switched on
};
// A full silhouette at true angular size, at any distance.
export function freeTarget(distanceM) {
  const q = qualTarget(distanceM), k = 1 / RANGE.target_scale;
  return { type: 'full', distanceM, distanceYd: q.distanceYd, widthIn: q.widthIn, heightIn: q.heightIn,
    halfWidthMoa: Number((q.halfWidthMoa * k).toFixed(2)), halfHeightMoa: Number((q.halfHeightMoa * k).toFixed(2)) };
}
// What the shooter needs to know before pressing: where the round will be against their sights, how
// far the wind moves it, how long it flies. ballistics: longShotBallistics(...). zeroShiftY: zeroShiftMoa(...).y.
export function freeBrief({ ballistics, zeroShiftY = 0, distanceM, windMph = 0, air = null }) {
  const net = ballistics.dropMoa + zeroShiftY, inPerMoa = 1.047 * (distanceM * 1.0936) / 100, r1 = (v) => Number(v.toFixed(1));
  const holdMoa = r1(-net), windMoa = r1(Math.abs(ballistics.windXMoa || 0)), lines = [];
  lines.push(Math.abs(net) < 0.5 ? `At ${distanceM} m the round is on your sights.` : `At ${distanceM} m the round is ${Math.abs(net).toFixed(1)} MOA ${net < 0 ? 'low' : 'high'} (${(Math.abs(net) * inPerMoa).toFixed(0)} in). Hold ${net < 0 ? 'over' : 'under'}.`);
  if (windMoa >= 0.3) lines.push(`${Math.abs(windMph).toFixed(0)} mph of crosswind moves it ${windMoa.toFixed(1)} MOA (${(windMoa * inPerMoa).toFixed(0)} in) ${ballistics.windXMoa > 0 ? 'left' : 'right'}.`);
  lines.push(`${ballistics.tofSec.toFixed(2)} s in the air, arriving at ${ballistics.velFps} ft/s${ballistics.mach < 1 ? ', below the speed of sound' : ''}.`);
  if (air) lines.push(`Air: ${air.tempF} F at ${air.altitudeFt} ft, ${Math.round(air.ratio * 100)} percent of sea-level density.`);
  return { label: FREE.label, holdMoa, windMoa, tofSec: ballistics.tofSec, lines };
}

// ---------------------------------------------------------------- drills
// Five ways to use the long range. All MODELED, none scored against anyone else except cold bore,
// which is the same single shot for everyone on a given day.
export const DRILLS = {
  label: 'MODELED',
  kyl: { name: 'Know your limits', distance_m: 200, shrink: 0.8, floor_scale: 0.1 },     // each hit, the plate is 20 percent smaller
  ukd: { name: 'Unknown distance', targets: 5, rounds: 3, min_m: 150, max_m: 600, step_m: 25 },
  cold: { name: 'Cold bore', min_m: 300, max_m: 700, step_m: 50, wind_max_mph: 10 },
  ladder: { name: 'Distance ladder', distances_m: [100, 200, 300, 400, 500], rounds: 2, points: [2, 1] },  // first-round hit 2, second 1
  spot: { name: 'Spotter', rounds: 6, distances_m: [400, 500, 600], err_moa: 6, min_err_moa: 2.5, shooter_moa: 0.8, steps_moa: [0.5, 1, 2, 4] },
};
// Know your limits: the same silhouette at the same distance, smaller every level.
export function kylTarget(level = 0) {
  const K = DRILLS.kyl, t = freeTarget(K.distance_m), k = Math.max(K.floor_scale, Math.pow(K.shrink, Math.max(0, level)));
  return { ...t, level, scale: Number(k.toFixed(3)), widthIn: Number((t.widthIn * k).toFixed(1)), heightIn: Number((t.heightIn * k).toFixed(1)),
    halfWidthMoa: Number((t.halfWidthMoa * k).toFixed(2)), halfHeightMoa: Number((t.halfHeightMoa * k).toFixed(2)) };
}
// Unknown distance: a string of ranges nobody tells you. You read them off the target's width in the reticle.
export function ukdCourse(seed = 1) {
  const U = DRILLS.ukd, r = createSeededRng((hashString(`ukd:${seed}`) || 1) >>> 0), n = Math.round((U.max_m - U.min_m) / U.step_m) + 1, out = [];
  while (out.length < U.targets) { const d = U.min_m + Math.floor(r() * n) * U.step_m; if (!out.some((x) => Math.abs(x - d) < 50)) out.push(d); }
  return out;
}
// Cold bore: one round, one distance, one wind, the same for everyone that day. No sighters.
export function coldBore(key) {
  const C = DRILLS.cold, r = createSeededRng((hashString(`cold:${key}`) || 1) >>> 0), n = Math.round((C.max_m - C.min_m) / C.step_m) + 1;
  const distanceM = C.min_m + Math.floor(r() * n) * C.step_m, mph = Math.round(2 + r() * (C.wind_max_mph - 2));
  return { key, distanceM, windMph: (r() < 0.5 ? -1 : 1) * mph, target: freeTarget(distanceM) };
}
// Spotter: a shooter whose rounds are landing off by an error only the splash shows. You call the correction.
export function spotterSetup(seed = 1) {
  const P = DRILLS.spot, r = createSeededRng((hashString(`spot:${seed}`) || 1) >>> 0), distanceM = P.distances_m[Math.floor(r() * P.distances_m.length)];
  let ex = 0, ey = 0; while (Math.hypot(ex, ey) < P.min_err_moa) { ex = (r() * 2 - 1) * P.err_moa; ey = (r() * 2 - 1) * P.err_moa; }
  return { seed, distanceM, target: freeTarget(distanceM), errXMoa: Number(ex.toFixed(2)), errYMoa: Number(ey.toFixed(2)) };
}
// One of the shooter's rounds with your correction applied (+x left, +y up, in MOA).
export function spotterShot(setup, correction, rng) {
  const [gx, gy] = sampleGaussianPair(rng), s = DRILLS.spot.shooter_moa;
  const x = setup.errXMoa + (correction.x || 0) + gx * s, y = setup.errYMoa + (correction.y || 0) + gy * s;
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), hit: onSilhouette(setup.target, x, y) };
}
// The perfect call from one splash is the miss turned around.
export function spotterCall(shot) { return { x: Number((-shot.x).toFixed(1)), y: Number((-shot.y).toFixed(1)) }; }

// Distance ladder: one silhouette at each rung, 100 m to 500 m, two rounds a rung, no wind and no hold
// given. A first-round hit pays 2, a second-round hit 1, a rung missed twice pays 0 and you climb on.
export function ladderStart() {
  const L = DRILLS.ladder;
  return { idx: 0, used: 0, rungs: [], distanceM: L.distances_m[0], done: false };
}
// One round fired on the current rung. Returns the next state; `rungDone` says the rung just closed.
export function ladderStep(state, hit) {
  const L = DRILLS.ladder; if (state.done) return { ...state, rungDone: false };
  const used = state.used + 1;
  if (!hit && used < L.rounds) return { ...state, used, rungDone: false };
  const rungs = [...state.rungs, { distanceM: L.distances_m[state.idx], hit: !!hit, rounds: used, points: hit ? L.points[used - 1] : 0 }];
  const idx = state.idx + 1, done = idx >= L.distances_m.length;
  return { idx, used: 0, rungs, distanceM: done ? state.distanceM : L.distances_m[idx], done, rungDone: true };
}
export function scoreLadder(rungs) {
  const L = DRILLS.ladder, max = L.distances_m.length * L.points[0];
  const points = rungs.reduce((a, r) => a + (r.points || 0), 0), hits = rungs.filter((r) => r.hit).length;
  const first = rungs.filter((r) => r.hit && r.rounds === 1).length, missed = rungs.filter((r) => !r.hit).map((r) => r.distanceM);
  const top = rungs.filter((r) => r.hit).reduce((a, r) => Math.max(a, r.distanceM), 0);
  const grade = points === max ? 'Clean ladder' : points >= max * 0.7 ? 'Solid' : points >= max * 0.4 ? 'Getting there' : 'Back to the 100';
  const tip = missed.length === 0 && first === rungs.length ? 'Every rung on the first try means you know your holds.'
    : missed.length === 0 ? 'Every rung hit. Now make the first round count, it pays double.'
    : missed.some((d) => d >= 400) ? 'Past 300 m the drop grows fast. Use the reticle mark for the range, not a guess.'
    : 'A miss close in is the press or the hold, not the drop. Slow down on the near rungs.';
  return { label: DRILLS.label, points, max, hits, first, missed, top, grade, tip };
}

// ---------------------------------------------------------------- first shots
// The front door for a new shooter: four short steps, one new control at a time, learned by doing.
// Press (the sight sits on the target, only the trigger is live), breathe (the breath pad comes on),
// aim (the sight starts off the target), reach (250 m, hold a little high). Each step has a pass
// standard and a round budget; running out of rounds moves you on anyway, so nobody gets stuck.
// Practice only, MODELED, never scored against anyone and never touches the record run.
export const FIRST = {
  label: 'MODELED', id: 'first', name: 'First shots',
  optic: 'red_dot',
  steps: [
    { id: 'press', name: 'Press', distance_m: 100, controls: ['trigger'], need: 2, rounds: 6, rule: 'hit',
      say: 'Slide the trigger down slowly.', sub: 'Let the shot surprise you. The sight is already on the target.',
      tip: 'Slow the press down. The shot should break when you are not expecting it.' },
    { id: 'breath', name: 'Breathe', distance_m: 100, controls: ['trigger', 'breath'], need: 2, rounds: 8, rule: 'steady_hit',
      say: 'Watch the dot ride your breathing.', sub: 'Press in the still spot at the bottom of a breath, or hold the breath pad.',
      tip: 'Wait for the still spot at the bottom of a breath, or hold the breath pad, then press.' },
    { id: 'aim', name: 'Aim', distance_m: 150, controls: ['trigger', 'breath', 'aim'], need: 2, rounds: 8, rule: 'hit', start_off_moa: { x: 14, y: -9 },
      say: 'Drag to put the dot on the target.', sub: 'Then breathe, settle, press.',
      tip: 'Get the dot on, let it settle, then press. Do not chase it.' },
    { id: 'reach', name: 'Reach', distance_m: 250, controls: ['trigger', 'breath', 'aim'], need: 1, rounds: 6, rule: 'hit',
      say: '250 m. The round drops out here.', sub: 'Hold the dot a little high on the chest.',
      tip: 'Past 200 m the round drops. Hold a little high.' },
  ],
  heads: ['Ready for the range.', 'Nearly there.', 'Good start.'],
  passedNext: 'You have the basics. Try today\'s record run, or practice on easy first.',
};

// ---------------------------------------------------------------- the lesson ladder
// Short lessons, one skill each, on the same stepper as First shots: a pass standard per step and a
// round budget that always moves you on. Practice only, MODELED, never touches the record run.
// Ride the reset: after the shot, hold the trigger back, ease it forward only until it resets, and
// press again from there. The first round of a string opens it and can never count, so every step has
// rounds to spare for starting over.
const ALL_CONTROLS = ['trigger', 'breath', 'aim'];
export const RESET_LESSON = {
  label: 'MODELED', id: 'reset', name: 'Ride the reset',
  live: true,                    // judged the moment a round lands: the next shot is already coming
  optic: 'red_dot',
  steps: [
    { id: 'feel', name: 'Feel it', distance_m: 100, controls: ALL_CONTROLS, light: 'trigger', need: 2, rounds: 7, rule: 'reset_hit',
      say: 'Fire one and keep your thumb down.', sub: 'Ease up only to the green RESET mark. The trigger snaps as it catches. Press again from there.',
      tip: 'Keep your thumb on the trigger after the shot. Ease up to the green mark, no further.' },
    { id: 'clean', name: 'Clean', distance_m: 100, controls: ALL_CONTROLS, light: 'trigger', need: 2, rounds: 7, rule: 'reset_clean',
      say: 'Same again, smoother.', sub: 'Hold the trigger back until the dot settles. Then ease to the reset and press without a snatch.',
      tip: 'Hold the trigger back until the dot settles, then press from the reset at one steady speed.' },
    { id: 'pace', name: 'Pace', distance_m: 100, controls: ALL_CONTROLS, light: 'trigger', need: 2, rounds: 8, rule: 'reset_pace', max_split_s: 1.5,
      say: 'Now keep them coming.', sub: 'Each shot within 1.5 seconds of the last, from the reset, on target.',
      tip: 'Start easing forward as soon as the dot settles. The speed comes from the short press, not a hard one.' },
  ],
  heads: ['You can ride the reset.', 'Nearly there.', 'Good start.'],
  passedNext: 'Use it on pairs and triples, where the second shot is on the clock.',
};
export const LESSONS = { first: FIRST, reset: RESET_LESSON };
export const LESSON_ORDER = ['first', 'reset'];
export const lessonRounds = (lesson) => lesson.steps.reduce((a, s) => a + s.rounds, 0);

// Why this round did or did not count toward the step. `facts` are what happened: { hit, inPause, held,
// fromReset, pressCall, prevHeldS (how long the shot before was held back), splitS (time since it) }.
// reason: 'ok' | 'miss' | 'breath' | 'opener' | 'lifted' | 'early' | 'rough' | 'slow'.
export function lessonJudge(step, facts) {
  const f = facts || {};
  const no = (reason, head = '', sub = '') => ({ counted: false, reason, head, sub });
  if (step.rule.startsWith('reset')) {
    // The opener is not judged: it is only there to be ridden out of, hit or miss.
    if (!f.fromReset) return f.opener ? no('opener', 'Ease up to green, press again.', 'Stop at the RESET mark. Do not lift your thumb.')
      : no('lifted', 'You came all the way off.', 'Keep your thumb down. Ease up to the green mark and stop there.');
    if (!f.hit) return no('miss', 'Good reset, but a miss.', 'Get the dot back on the target before you press.');
    if (step.rule === 'reset_clean') {
      if (!((f.prevHeldS ?? 0) >= PRESS.follow_through_s)) return no('early', 'You let go too soon.', 'Hold the trigger back until the dot settles, then ease to the reset.');
      if (f.pressCall === 'slapped' || f.pressCall === 'jerked') return no('rough', 'From the reset, but rough.', 'It is a short press. Keep it one steady speed.');
    }
    if (step.rule === 'reset_pace' && !((f.splitS ?? Infinity) <= step.max_split_s)) return no('slow', `${Number.isFinite(f.splitS) ? (Math.ceil(f.splitS * 10) / 10).toFixed(1) + ' s. ' : ''}A little quicker.`, `Under ${step.max_split_s} seconds from the last shot.`);
    return { counted: true, reason: 'ok', head: '', sub: '' };
  }
  if (!f.hit) return no('miss');
  if (step.rule === 'steady_hit' && !(f.inPause || f.held)) return no('breath', 'Hit, but mid-breath.', 'Wait for the still spot at the bottom of the breath, or hold the pad.');
  return { counted: true, reason: 'ok', head: '', sub: '' };
}
export function lessonStart() { return { idx: 0, used: 0, good: 0, steps: [], done: false }; }
// One round fired. Returns the next state; `stepDone` says the step just closed, `counted` whether this
// round counted, `note` what to tell the shooter when it did not.
export function lessonStep(lesson, state, facts) {
  if (state.done) return { ...state, stepDone: false, counted: false, note: null };
  const step = lesson.steps[state.idx], j = lessonJudge(step, { ...facts, opener: state.used === 0 }), counted = j.counted, note = j.head ? { reason: j.reason, head: j.head, sub: j.sub } : null;
  const used = state.used + 1, good = state.good + (counted ? 1 : 0), passed = good >= step.need;
  if (!passed && used < step.rounds) return { ...state, used, good, stepDone: false, counted, note };
  const steps = [...state.steps, { id: step.id, name: step.name, distanceM: step.distance_m, passed, good, rounds: used }];
  const idx = state.idx + 1, done = idx >= lesson.steps.length;
  return { idx, used: 0, good: 0, steps, done, stepDone: true, counted, note };
}
// The card at the end: what you can do now, and the one step worth another look.
export function lessonSummary(lesson, steps) {
  const passed = steps.filter((s) => s.passed).length, of = lesson.steps.length, missed = steps.find((s) => !s.passed);
  const find = (id) => lesson.steps.find((f) => f.id === id);
  const lines = steps.map((s) => `${s.name}: ${s.passed ? 'passed' : 'not yet'} (${s.good} of ${find(s.id).need} in ${s.rounds} round${s.rounds === 1 ? '' : 's'}).`);
  const next = missed ? find(missed.id).tip : passed === of ? lesson.passedNext : 'Run it again and finish every step.';
  return { label: lesson.label, passed, of, complete: passed === of, head: lesson.heads[passed === of ? 0 : passed >= of - 1 ? 1 : 2], lines, next };
}
// First shots by its own names.
export const firstCounts = (step, facts) => lessonJudge(step, facts).counted;
export const firstStart = lessonStart;
export const firstStep = (state, facts) => lessonStep(FIRST, state, facts);
export const firstSummary = (steps) => lessonSummary(FIRST, steps);
