// Speed-Tac Simulation Engine — build stats and goal scores.
// One function, evaluateBuildStats(build), is the single source of truth that the
// Build Bench, Live Range, results card and cycle graph all read from.
import {
  BASE_RIFLE,
  PARTS_BY_ID,
  CARRIER_FINISHES,
  TRIGGER_SHOES,
  BARREL_LININGS,
  BUFFERS,
  BASE_BUFFER_ID,
  BUFFER_POSITION_IN,
  GAS_SYSTEMS,
  GAS_PORTS,
  RANGE,
  DEFAULT_BUILD,
  MILSPEC_BASELINE_BUILD,
} from './catalog.js';
import { clamp, hashString } from './util.js';
import { evaluateMagSeatingSummary } from './seating.js';
import { evaluateCycle } from './cycle.js';

export const GOAL_PROFILES = {
  home_defense: {
    id: 'home_defense',
    name: 'Home Defense',
    shortName: 'Home Def',
    icon: '🛡️',
    tagline: 'Rewards reliability, fast 1x pickup, light handling & closed-bolt readiness.',
    weights: { handling: 0.25, reliability: 0.35, speed: 0.25, accuracy300: 0.05, durability: 0.10 },
  },
  competition: {
    id: 'competition',
    name: 'Competition',
    shortName: '3-Gun Comp',
    icon: '⏱️',
    tagline: 'Rewards split speed, flat recoil, crisp trigger resets & quick transitions.',
    weights: { handling: 0.25, reliability: 0.20, speed: 0.35, accuracy300: 0.15, durability: 0.05 },
  },
  precision: {
    id: 'precision',
    name: 'Precision (300 yd)',
    shortName: 'Precision',
    icon: '🎯',
    tagline: 'Heavily rewards 300-yd hit probability, magnified glass, two-stage break & thermal stability.',
    weights: { handling: 0.10, reliability: 0.15, speed: 0.05, accuracy300: 0.60, durability: 0.10 },
  },
  duty: {
    id: 'duty',
    name: 'Duty / Patrol',
    shortName: 'Duty',
    icon: '⭐',
    tagline: 'Balanced patrol standard: high reliability, long service life & closed-bolt 30-rd reloads.',
    weights: { handling: 0.15, reliability: 0.30, speed: 0.15, accuracy300: 0.15, durability: 0.25 },
  },
};

export function normalizeBuild(raw = {}) {
  const pick = (table, id, fallback) => (table[id] ? id : fallback);
  const part = (id, slot, fallback) => (PARTS_BY_ID.get(id)?.slot === slot ? id : fallback);
  return {
    carrier: part(raw.carrier, 'carrier', DEFAULT_BUILD.carrier),
    carrierFinish: pick(CARRIER_FINISHES, raw.carrierFinish, DEFAULT_BUILD.carrierFinish),
    gasTuned: raw.gasTuned !== undefined ? Boolean(raw.gasTuned) : DEFAULT_BUILD.gasTuned,
    trigger: part(raw.trigger, 'trigger', DEFAULT_BUILD.trigger),
    triggerShoe: pick(TRIGGER_SHOES, raw.triggerShoe, DEFAULT_BUILD.triggerShoe),
    optic: part(raw.optic, 'optic', DEFAULT_BUILD.optic),
    lpvoZoom: Number.isFinite(Number(raw.lpvoZoom)) ? clamp(Number(raw.lpvoZoom), 1.0, 8.0) : DEFAULT_BUILD.lpvoZoom,
    barrel: part(raw.barrel, 'barrel', DEFAULT_BUILD.barrel),
    barrelLining: pick(BARREL_LININGS, raw.barrelLining, DEFAULT_BUILD.barrelLining),
    magazine: part(raw.magazine, 'magazine', DEFAULT_BUILD.magazine),
    buffer: pick(BUFFERS, raw.buffer, DEFAULT_BUILD.buffer),
    gasSystem: pick(GAS_SYSTEMS, raw.gasSystem, DEFAULT_BUILD.gasSystem),
    gasPort: pick(GAS_PORTS, raw.gasPort, DEFAULT_BUILD.gasPort),
    goal: GOAL_PROFILES[raw.goal] ? raw.goal : DEFAULT_BUILD.goal,
  };
}

export function hashBuildSeed(build, extraSalt = 'v0') {
  const b = normalizeBuild(build);
  return hashString([
    b.carrier, b.carrierFinish, b.gasTuned ? '1' : '0', b.trigger, b.triggerShoe, b.optic,
    Math.round((b.lpvoZoom || 4) * 10), b.barrel, b.barrelLining, b.magazine,
    b.buffer, b.gasSystem, b.gasPort, extraSalt,
  ].join('|'));
}

export function evaluateBuildStats(rawBuild, skill = RANGE.default_skill) {
  const b = normalizeBuild(rawBuild);
  const carrier = PARTS_BY_ID.get(b.carrier);
  const finish = CARRIER_FINISHES[b.carrierFinish];
  const trigger = PARTS_BY_ID.get(b.trigger);
  const shoe = TRIGGER_SHOES[b.triggerShoe];
  const optic = PARTS_BY_ID.get(b.optic);
  const barrel = PARTS_BY_ID.get(b.barrel);
  const lining = BARREL_LININGS[b.barrelLining];
  const mag = PARTS_BY_ID.get(b.magazine);
  const buffer = BUFFERS[b.buffer];
  const gasSystem = GAS_SYSTEMS[b.gasSystem];
  const gasPort = GAS_PORTS[b.gasPort];

  // 1. Weight and balance point (inches forward of the pistol grip).
  let totalWeightOz = BASE_RIFLE.weight_oz;
  let momentInOz = BASE_RIFLE.weight_oz * BASE_RIFLE.position_in;
  for (const p of [carrier, trigger, optic, barrel, mag]) {
    totalWeightOz += p.weight || 0;
    momentInOz += (p.weight || 0) * (p.position ?? 2.0);
  }
  const bufferDeltaOz = buffer.weight_oz - BUFFERS[BASE_BUFFER_ID].weight_oz;
  totalWeightOz += bufferDeltaOz;
  momentInOz += bufferDeltaOz * BUFFER_POSITION_IN;
  const balanceIn = momentInOz / Math.max(1.0, totalWeightOz);
  const handlingScore = clamp(
    100 - 9.2 * Math.abs(balanceIn - BASE_RIFLE.x_ideal_in) - 0.92 * Math.max(0, totalWeightOz - BASE_RIFLE.w_ref_oz),
    8, 99
  );

  // 2. Closed-bolt magazine seating. This is the only stat the carrier's relief geometry touches.
  const seating = evaluateMagSeatingSummary(carrier, mag);

  // 3. Internal cycle twin: gas, mass, buffer and barrel decide unlock, impact and ejection.
  const cycle = evaluateCycle({ carrier, buffer, gasSystem, gasPort, barrel, gasTuned: b.gasTuned });
  const isUntunedLw = Boolean(carrier.supports_gas_tune && !b.gasTuned);

  // 4. Reliability of the firing cycle: P_stop = 1 - prod(1 - p_i), MRBS = 1 / P_stop.
  //    Seating is NOT folded in here. A stalled reload is a reload result, not a stoppage.
  const carrierStopPer1k = carrier.stoppage_rate * finish.stoppage_mult * cycle.stoppageMult;
  const pList = [
    BASE_RIFLE.stoppage_rate,
    carrierStopPer1k,
    trigger.stoppage_rate || 0,
    optic.stoppage_rate || 0,
    barrel.stoppage_rate || 0,
    mag.stoppage_rate || 0,
  ].map((per1k) => clamp(per1k / 1000, 0, 0.5));
  let prodSurvive = 1.0;
  for (const pi of pList) prodSurvive *= (1.0 - pi);
  const pStop = Math.max(1e-5, 1.0 - prodSurvive);
  const mrbs = Math.round(1.0 / pStop);
  const reliabilityScore = clamp(((mrbs - 180) / (1220 - 180)) * 92 + 6, 5, 99);

  // 5. Durability: weakest link among wear parts. Magazines are consumables and do not count.
  const lifeCandidates = [
    { part: 'Chassis', rounds: BASE_RIFLE.service_life },
    { part: carrier.shortName, rounds: Math.round(carrier.service_life * finish.life_mult * cycle.lifeMult) },
    { part: trigger.shortName, rounds: trigger.service_life },
    { part: optic.shortName, rounds: optic.service_life },
    { part: barrel.shortName, rounds: Math.round(barrel.service_life * lining.life_mult) },
  ].sort((a, c) => a.rounds - c.rounds);
  const weakestLink = lifeCandidates[0];
  const serviceLifeRds = weakestLink.rounds;
  const cleaningIntervalRds = Math.round(600 * finish.cleaning_mult);
  const durabilityScore = clamp(((serviceLifeRds - 7000) / (21500 - 7000)) * 90 + 8, 5, 99);

  // 6. Recoil feel: buffer impact (from the twin) x barrel x rifle weight.
  const recoilIndex = cycle.recoilFactor * (barrel.recoil_mod || 1.0) * (BASE_RIFLE.w_ref_oz / totalWeightOz);
  const recoilScore = clamp(100 - (recoilIndex - 0.72) * 86, 12, 98);

  // 7. Trigger disturbance at the break.
  const distRel = ((trigger.pull_rel * trigger.travel_rel) / Math.max(1, trigger.stages)) * shoe.disturbance_mult;
  const triggerMoa = RANGE.trigger_j_moa * distRel * (1.0 - clamp(skill, 0, 0.95));
  const triggerScore = clamp(100 - distRel * 56, 25, 98);

  // 8. Optic, time to first shot, split time and the speed score.
  const isVariable = optic.max_mag > optic.min_mag;
  const activeMag = isVariable ? clamp(b.lpvoZoom, optic.min_mag, optic.max_mag) : optic.magnification;
  const activeFovDeg = isVariable ? (optic.fov_deg / activeMag) : optic.fov_deg;
  const aimFinenessFactor = isVariable ? (1.0 / activeMag) : optic.aim_fineness;
  const aimHoldMoa = 1.15 * aimFinenessFactor;
  const pickupFactor = isVariable
    ? (optic.pickup_close + ((activeMag - optic.min_mag) / (optic.max_mag - optic.min_mag)) * 0.62)
    : optic.pickup_close;
  const firstShotSec = Number((0.52 * pickupFactor + (balanceIn - 4.0) * 0.045).toFixed(2));
  const splitTimeSec = Number((0.235 * recoilIndex * trigger.split_mult).toFixed(2));
  const closedBoltReloadPenaltySec = seating.latched ? 0.0 : 0.35;
  const compositeTimeMetric = firstShotSec + splitTimeSec * 3.2 + closedBoltReloadPenaltySec;
  const speedScore = clamp(100 - (compositeTimeMetric - 1.08) * 58, 12, 98);

  // 9. Mechanical precision, heat growth and hit probability at 300 yd.
  const coldMoa = Number((BASE_RIFLE.base_moa * barrel.precision_mult * lining.precision_mult).toFixed(2));
  const effMoa300 = Math.hypot(coldMoa * 0.62, aimHoldMoa * 0.92, triggerMoa * 0.68);
  const sigmaInches300 = 300.0 * (1.047 / 100.0) * effMoa300;
  const r300 = RANGE.plate_300_radius_in;
  const hitProb300 = 1.0 - Math.exp(-(r300 * r300) / (2.0 * sigmaInches300 * sigmaInches300));
  const heatPenalty = (barrel.heat_profile - 0.60) * 6.5;
  const accuracy300Score = clamp(hitProb300 * 100 - heatPenalty, 8, 99);

  // 10. Goal scores.
  const planeScores = {
    handling: Math.round(handlingScore),
    reliability: Math.round(reliabilityScore),
    speed: Math.round(speedScore),
    accuracy300: Math.round(accuracy300Score),
    durability: Math.round(durabilityScore),
    recoil: Math.round(recoilScore),
    trigger: Math.round(triggerScore),
  };
  const goalScores = {};
  for (const [gid, gdef] of Object.entries(GOAL_PROFILES)) {
    const w = gdef.weights;
    goalScores[gid] = Math.round(clamp(
      w.handling * handlingScore + w.reliability * reliabilityScore + w.speed * speedScore +
      w.accuracy300 * accuracy300Score + w.durability * durabilityScore,
      0, 100
    ));
  }

  // Credibility label per stat. Everything is MODELED until a manufacturer submits data.
  // The carrier's own label applies only to the stat its geometry touches: seating.
  const labels = {
    weight: 'MODELED', balance: 'MODELED', recoil: 'MODELED', reliability: 'MODELED',
    durability: 'MODELED', trigger: 'MODELED', precision: 'MODELED', cycle: 'MODELED',
    seating: carrier.label || 'MODELED',
  };

  return {
    build: b,
    parts: { carrier, finish, trigger, shoe, optic, barrel, lining, mag, buffer, gasSystem, gasPort },
    weightOz: Number(totalWeightOz.toFixed(1)),
    weightLb: Number((totalWeightOz / 16.0).toFixed(2)),
    balanceIn: Number(balanceIn.toFixed(2)),
    mrbs,
    pStopPct: Number((pStop * 100).toFixed(2)),
    serviceLifeRds,
    weakestLinkPart: weakestLink.part,
    cleaningIntervalRds,
    recoilIndex: Number(recoilIndex.toFixed(2)),
    pullWeightLb: trigger.pull_weight,
    triggerDisturbanceMoa: Number(triggerMoa.toFixed(2)),
    activeMag: Number(activeMag.toFixed(1)),
    activeFovDeg: Number(activeFovDeg.toFixed(1)),
    aimHoldMoa: Number(aimHoldMoa.toFixed(2)),
    firstShotSec,
    splitTimeSec,
    coldMoa,
    effMoa300: Number(effMoa300.toFixed(2)),
    hitProb300Pct: Math.round(hitProb300 * 100),
    heatProfile: barrel.heat_profile,
    muzzleVelFps: barrel.muzzle_vel_fps || 2970,
    seating,
    cycle,
    labels,
    planeScores,
    goalScores,
    activeGoalScore: goalScores[b.goal] ?? goalScores.duty,
    hasVerifiedReserved: carrier.label === 'VERIFIED_RESERVED',
    isUntunedLw,
  };
}

// Which equipped parts help (+) or hurt (-) the goal, each measured against the mil-spec part.
export function evaluatePartGoalImpacts(rawBuild, goalId = null) {
  const b = normalizeBuild(rawBuild);
  const gid = goalId || b.goal || 'duty';
  const full = evaluateBuildStats(b);
  const fullScore = full.goalScores[gid];
  const M = MILSPEC_BASELINE_BUILD;
  const slots = [
    { slot: 'carrier', partName: `${full.parts.carrier.shortName} (${full.parts.finish.shortName})`, label: full.parts.carrier.label,
      revertPatch: { carrier: M.carrier, carrierFinish: M.carrierFinish, gasTuned: false } },
    { slot: 'trigger', partName: full.parts.trigger.shortName, label: full.parts.trigger.label,
      revertPatch: { trigger: M.trigger, triggerShoe: M.triggerShoe } },
    { slot: 'optic', partName: full.parts.optic.max_mag > full.parts.optic.min_mag
        ? `${full.parts.optic.shortName} @ ${full.activeMag}x` : full.parts.optic.shortName,
      label: full.parts.optic.label, revertPatch: { optic: M.optic, lpvoZoom: 1.0 } },
    { slot: 'barrel', partName: `${full.parts.barrel.shortName} (${full.parts.lining.name})`, label: full.parts.barrel.label,
      revertPatch: { barrel: M.barrel, barrelLining: M.barrelLining } },
    { slot: 'magazine', partName: full.parts.mag.shortName, label: full.parts.mag.label,
      revertPatch: { magazine: M.magazine } },
  ];
  return slots.map((entry) => {
    const without = evaluateBuildStats({ ...b, ...entry.revertPatch });
    return { slot: entry.slot, partName: entry.partName, label: entry.label, delta: fullScore - without.goalScores[gid] };
  });
}
