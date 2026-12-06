// Speed-Tac Simulation Engine — rifle qualification.
// 40 pop-up targets, four 10-round magazines, the shooter changes magazines and positions on
// their own while the course keeps running. Modeled on the publicly described Army course;
// the target sequence is representative. Not an official training product.
//
// Honest note: magazines are loaded with 10 rounds and run dry, so every reload is on an open
// bolt. Speed-Tac's closed-bolt seating does not change a qualification score.
import { QUAL, RANGE, SHOOTER } from './catalog.js';
import { clamp, createSeededRng, sampleGaussianPair } from './util.js';
import { resolveShot, computeSwayAndBreathMoa, inchesToMoa } from './range.js';
import { normalizeShooter, kitInfo } from './shooter.js';

// Silhouette outlines, normalized: fx -1..1 across the width, fy 0 at the top to 1 at the base.
// The UI draws exactly these points, and a round counts only inside them.
const ell = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + rx * Math.cos(a), cy - ry * Math.sin(a)]; });
const mirror = (half) => [...half, ...half.slice().reverse().map(([x, y]) => [-x, y])];
export const SILHOUETTES = {
  // Head and shoulders.
  small: mirror([[1, 1], [1, 0.78], [0.94, 0.62], [0.78, 0.54], [0.3, 0.47], [0.25, 0.42], ...ell(0, 0.21, 0.31, 0.21, -0.55, Math.PI / 2, 8)]),
  // Full torso.
  full: mirror([[1, 1], [1, 0.42], [0.92, 0.32], [0.7, 0.27], [0.3, 0.235], [0.23, 0.205], ...ell(0, 0.1, 0.32, 0.1, -0.6, Math.PI / 2, 8)]),
};
export function silhouetteContains(type, fx, fy) {
  const poly = SILHOUETTES[type] || SILHOUETTES.full; let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > fy) !== (yj > fy) && fx < ((xj - xi) * (fy - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// Is an impact (MOA from the target's center) on the target?
export function onSilhouette(target, impactXMoa, impactYMoa) {
  const fx = impactXMoa / target.halfWidthMoa, fy = 0.5 - impactYMoa / (2 * target.halfHeightMoa);
  if (Math.abs(fx) > 1 || fy < 0 || fy > 1) return false;
  return silhouetteContains(target.type, fx, fy);
}

export function qualTarget(distanceM) {
  const type = QUAL.target_type_by_m[distanceM] || 'full';
  const size = QUAL.targets[type];
  const distanceYd = distanceM * QUAL.yd_per_m;
  return {
    distanceM, distanceYd: Number(distanceYd.toFixed(1)), type,
    widthIn: size.width_in, heightIn: size.height_in,
    // Drawn and scored at the same scale as every other target in the app.
    halfWidthMoa: Number((inchesToMoa(size.width_in / 2, distanceYd) * RANGE.target_scale).toFixed(2)),
    halfHeightMoa: Number((inchesToMoa(size.height_in / 2, distanceYd) * RANGE.target_scale).toFixed(2)),
    exposureS: QUAL.exposure_s[distanceM] ?? 6.0,
  };
}

// The whole course on a clock. shooter (optional) only changes the transition time (full kit is slower).
export function qualCourse(shooter = null) {
  const transition = QUAL.transition_s + (shooter ? kitInfo(shooter).transition_add_s : 0);
  let t = 3.0;                       // "watch your lane" beat before the first target
  const phases = [], exposures = [];
  QUAL.phases.forEach((ph, pi) => {
    const phase = { index: pi, magazine: pi + 1, position: ph.position, startS: Number(t.toFixed(2)), exposureIds: [] };
    ph.exposures.forEach((dists, ei) => {
      const targets = dists.map(qualTarget);
      const up = Math.max(...targets.map((x) => x.exposureS)) + (targets.length > 1 ? QUAL.pair_add_s : 0);
      const exp = {
        id: `p${pi + 1}e${ei + 1}`, phase: pi, magazine: pi + 1,
        position: (ei === 0 && ph.first_shot_position) ? ph.first_shot_position : ph.position,
        upS: Number(t.toFixed(2)), downS: Number((t + up).toFixed(2)), targets,
      };
      exposures.push(exp); phase.exposureIds.push(exp.id);
      t += up + QUAL.gap_s;
    });
    phase.endS = Number((t - QUAL.gap_s).toFixed(2));
    phases.push(phase);
    if (pi < QUAL.phases.length - 1) t += transition - QUAL.gap_s;
  });
  const totalTargets = exposures.reduce((a, e) => a + e.targets.length, 0);
  return { label: QUAL.label, phases, exposures, totalTargets, totalRounds: QUAL.rounds_per_mag * phases.length,
           durationS: Number((t - QUAL.gap_s).toFixed(1)), transitionS: transition };
}

export function rateQual(hits) {
  return QUAL.ratings.find((r) => hits >= r.min);
}

// One round at a silhouette. aimOffset is where the sights sit relative to the target center.
export function resolveQualShot({ stats, target, aimOffsetXMoa, aimOffsetYMoa, barrelHeat = 0, rng, zeroShift = null, shooter = null, press = null, windMph = 0, ballistics = null }) {
  const lane = { id: `m${target.distanceM}`, distanceYd: target.distanceYd, plateRadiusIn: 1 };
  const shot = resolveShot({ stats, lane, aimOffsetXMoa, aimOffsetYMoa, barrelHeat, rng, zeroShift, shooter, press, windMph, ballistics });
  const hit = onSilhouette(target, shot.impactXMoa, shot.impactYMoa);
  return { ...shot, hit, distanceM: target.distanceM };
}

// --- A run in progress (the UI feeds it shots; it keeps the round count and the score honest) ---
export function createQualRun() {
  return { magazine: 1, roundsInMag: QUAL.rounds_per_mag, roundsFired: 0, hits: {}, shots: [], reloads: 0 };
}
// Returns { fired, hit, reason }. A target scores once, only while it is up, only with a round in the rifle.
export function qualRecordShot(run, course, { tSec, exposureId, targetIndex, hit }) {
  if (run.roundsInMag <= 0) return { fired: false, hit: false, reason: 'empty' };
  run.roundsInMag -= 1; run.roundsFired += 1;
  const exp = course.exposures.find((e) => e.id === exposureId);
  const key = `${exposureId}:${targetIndex}`;
  const up = !!exp && tSec >= exp.upS && tSec <= exp.downS && !!exp.targets[targetIndex];
  const scored = up && hit && !run.hits[key];
  if (scored) run.hits[key] = true;
  run.shots.push({ tSec, exposureId, targetIndex, hit: !!hit, scored });
  return { fired: true, hit: scored, reason: !up ? 'target_down' : (hit ? (scored ? 'hit' : 'already_down') : 'miss') };
}
// Change magazines. Returns the seconds it costs, or null when there are no magazines left.
export function qualReload(run, shooter = null) {
  if (run.magazine >= QUAL.phases.length) return null;
  run.magazine += 1; run.roundsInMag = QUAL.rounds_per_mag; run.reloads += 1;
  return QUAL.reload_s + (shooter ? kitInfo(shooter).reload_add_s : 0);
}

export function qualSummary(run, course) {
  const byDistance = {}, byPosition = {};
  for (const exp of course.exposures) exp.targets.forEach((tg, i) => {
    const hit = !!run.hits[`${exp.id}:${i}`];
    const d = (byDistance[tg.distanceM] ||= { distanceM: tg.distanceM, targets: 0, hits: 0 });
    const p = (byPosition[exp.position] ||= { position: exp.position, name: SHOOTER.positions[exp.position].name, targets: 0, hits: 0 });
    d.targets += 1; p.targets += 1; if (hit) { d.hits += 1; p.hits += 1; }
  });
  const hits = Object.keys(run.hits).length;
  const rating = rateQual(hits);
  const next = [...QUAL.ratings].reverse().find((r) => r.min > hits);
  // Where the points went: the bucket that cost the most targets.
  const far = [250, 300].reduce((a, m) => a + (byDistance[m] ? byDistance[m].targets - byDistance[m].hits : 0), 0);
  const near = [50, 100].reduce((a, m) => a + (byDistance[m] ? byDistance[m].targets - byDistance[m].hits : 0), 0);
  const worstPos = Object.values(byPosition).sort((a, b) => (b.targets - b.hits) / b.targets - (a.targets - a.hits) / a.targets)[0];
  let debrief;
  if (hits >= course.totalTargets) debrief = 'Clean. Forty for forty.';
  else if (far >= 4 && far > near) debrief = `You dropped ${far} at 250 and 300. That is zero or hold, not speed. Confirm your zero before you blame the lane.`;
  else if (near >= 3) debrief = `You dropped ${near} inside 100. Those are free points: slow down half a beat and press clean.`;
  else debrief = `Most of what you dropped was ${worstPos.name.toLowerCase()}. Build that position before the next run.`;
  return {
    label: QUAL.label, hits, of: course.totalTargets, rating, qualified: hits >= QUAL.ratings.find((r) => r.id === 'marksman').min,
    toNext: next ? { name: next.name, need: next.min - hits } : null,
    roundsFired: run.roundsFired, roundsLeft: course.totalRounds - run.roundsFired,
    byDistance: Object.values(byDistance).sort((a, b) => a.distanceM - b.distanceM), byPosition: Object.values(byPosition), debrief,
  };
}

// --- A modeled shooter running the course (squad mates, "what would a 0.5-skill shooter score", tests) ---
// skill 0..1. Same inputs and seed give the same score.
export function simulateQual({ stats, shooter = null, skill = 0.5, zeroShift = null, seed = 1 }) {
  const sh = shooter ? normalizeShooter(shooter) : null;
  const course = qualCourse(sh), run = createQualRun(), rng = createSeededRng(seed);
  const k = clamp(skill, 0, 1);
  const rest = { holding: false, holdElapsed: 0, exhausted: 0, fatigueAccum: 0 };
  let heat = 0;
  for (const exp of course.exposures) {
    if (run.magazine < exp.magazine) qualReload(run, sh);
    const amp = computeSwayAndBreathMoa(1, stats, { ...rest, shooter: sh, position: exp.position }).baseAmpMoa;
    // Settled wobble plus the error of breaking the shot before the sights have settled.
    const posMult = SHOOTER.positions[exp.position].sway_mult;
    const sigma = amp * (QUAL.sim_wobble_gain - 2.0 * k) + QUAL.sim_rush_moa * (1.05 - k) * Math.sqrt(posMult);
    const perTarget = (stats.firstShotSec || 1.2) * (QUAL.sim_pace_gain - 1.6 * k) * (exp.position === 'standing_unsupported' ? 0.85 : 1);
    let t = exp.upS;
    exp.targets.forEach((target, i) => {
      t += perTarget + target.distanceM / 300 * (1.6 - 0.8 * k);
      if (t > exp.downS || run.roundsInMag <= 0) return;      // too slow, or dry: the target goes down unshot
      const [gx, gy] = sampleGaussianPair(rng);
      const shot = resolveQualShot({ stats, target, aimOffsetXMoa: gx * sigma, aimOffsetYMoa: gy * sigma, barrelHeat: heat, rng, zeroShift, shooter: sh });
      heat = Math.min(1, heat * 0.9 + RANGE.heat_per_shot);
      qualRecordShot(run, course, { tSec: t, exposureId: exp.id, targetIndex: i, hit: shot.hit });
    });
  }
  return qualSummary(run, course);
}
