// Speed-Tac Build Bench & Live Range — Simulation Math Engine (sim_math.js)
// Direct implementation of "Build Bench and Range: Simulation Math v0" (Pages 1–10).
// Every stat stores real physical units underneath (oz, inches, rounds, lbf, seconds, MOA)
// and maps cleanly to 0–100 Goal Scores and live Range feel.

import {
  BASE_RIFLE,
  PARTS_BY_ID,
  CARRIER_FINISHES,
  TRIGGER_SHOES,
  BARREL_LININGS,
  DEFAULT_BUILD,
  MILSPEC_BASELINE_BUILD,
} from './parts_catalog.js';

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

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Deterministic FNV-1a + Mulberry32 PRNG ("Same build, same seed, same result")
export function hashBuildSeed(build, extraSalt = 'v0') {
  const key = [
    build.carrier,
    build.carrierFinish,
    build.gasTuned ? '1' : '0',
    build.trigger,
    build.triggerShoe,
    build.optic,
    Math.round((build.lpvoZoom || 4) * 10),
    build.barrel,
    build.barrelLining,
    build.magazine,
    extraSalt,
  ].join('|');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createSeededRng(seedUint32) {
  let a = (seedUint32 >>> 0) || 1;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Box-Muller Gaussian sample using deterministic RNG
export function sampleGaussianPair(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const mag = Math.sqrt(-2.0 * Math.log(u1));
  const ang = 2.0 * Math.PI * u2;
  return [mag * Math.cos(ang), mag * Math.sin(ang)];
}

export function normalizeBuild(raw = {}) {
  return {
    carrier: PARTS_BY_ID.has(raw.carrier) ? raw.carrier : DEFAULT_BUILD.carrier,
    carrierFinish: CARRIER_FINISHES[raw.carrierFinish] ? raw.carrierFinish : DEFAULT_BUILD.carrierFinish,
    gasTuned: raw.gasTuned !== undefined ? Boolean(raw.gasTuned) : DEFAULT_BUILD.gasTuned,
    trigger: PARTS_BY_ID.has(raw.trigger) ? raw.trigger : DEFAULT_BUILD.trigger,
    triggerShoe: TRIGGER_SHOES[raw.triggerShoe] ? raw.triggerShoe : DEFAULT_BUILD.triggerShoe,
    optic: PARTS_BY_ID.has(raw.optic) ? raw.optic : DEFAULT_BUILD.optic,
    lpvoZoom: Number.isFinite(Number(raw.lpvoZoom)) ? clamp(Number(raw.lpvoZoom), 1.0, 8.0) : DEFAULT_BUILD.lpvoZoom,
    barrel: PARTS_BY_ID.has(raw.barrel) ? raw.barrel : DEFAULT_BUILD.barrel,
    barrelLining: BARREL_LININGS[raw.barrelLining] ? raw.barrelLining : DEFAULT_BUILD.barrelLining,
    magazine: PARTS_BY_ID.has(raw.magazine) ? raw.magazine : DEFAULT_BUILD.magazine,
    goal: GOAL_PROFILES[raw.goal] ? raw.goal : DEFAULT_BUILD.goal,
  };
}

// =============================================================================
// MAGAZINE SEATING TEST: F_req(n, x) = F_spring(n) + F_interference(n, x) + F_tol
// (Simulation Math v0 Page 5 — reproduces flat carrier stalling at ~85%!)
// =============================================================================
export function evaluateMagSeatingForceAt(carrierPart, magPart, insertion01) {
  const x = clamp(insertion01, 0, 1);
  const n = magPart.capacity || 30;

  // Follower spring rises progressively with round count n and insertion lift x
  const fSpring = 6.5 + 12.2 * Math.pow(n / 30, 1.65) * smoothstep(0.0, 0.92, x);

  // Top-round stack interference on a closed bolt: nonzero only near a full 30-rd mag (n > 28) & x >= 0.83!
  let fInterference = 0.0;
  if (n > 28) {
    const fullFactor = clamp((n - 28) / 2.0, 0, 1);
    // Tuned so standard flat carrier (seating_interference = 0.90) crosses 26.0 lbf right at x = 0.85!
    fInterference = 31.0 * (carrierPart.seating_interference ?? 0.90) * fullFactor * smoothstep(0.81, 0.90, x);
  }

  // Out-of-spec magazine body / feed-lip tolerance drag
  const fTol = (magPart.tolerance_drag || 0.0) * smoothstep(0.35, 0.78, x);

  return {
    x,
    fSpring,
    fInterference,
    fTol,
    fReq: fSpring + fInterference + fTol,
  };
}

export function evaluateMagSeatingSummary(carrierPart, magPart, maxPushLbf = BASE_RIFLE.player_max_push_lbf) {
  let stopX = 1.0;
  let peakForceLbf = 0.0;
  for (let i = 0; i <= 200; i++) {
    const x = i / 200;
    const step = evaluateMagSeatingForceAt(carrierPart, magPart, x);
    if (step.fReq > maxPushLbf) {
      stopX = x;
      peakForceLbf = step.fReq;
      break;
    }
    peakForceLbf = Math.max(peakForceLbf, step.fReq);
  }
  const latched = stopX >= 0.985;
  const stopPct = Math.round(stopX * 100);
  return {
    latched,
    stopPct,
    roundsSeated: magPart.capacity || 30,
    peakForceLbf: Number(peakForceLbf.toFixed(1)),
    maxPushLbf,
    statusText: latched
      ? `CLICK! ${magPart.capacity}/${magPart.capacity} LATCHED (${peakForceLbf.toFixed(1)} lbf)`
      : (magPart.tolerance_drag > 5
          ? `OUT-OF-SPEC DRAG — STOPS AT ${stopPct}%`
          : `FLAT-CARRIER BIND — STOPS AT ${stopPct}%`),
  };
}

// =============================================================================
// FULL BUILD STATS & 4-GOAL SCORING ENGINE (Simulation Math v0 Pages 2–9)
// =============================================================================
export function evaluateBuildStats(rawBuild, skill = 0.35) {
  const b = normalizeBuild(rawBuild);
  const carrier = PARTS_BY_ID.get(b.carrier);
  const finish = CARRIER_FINISHES[b.carrierFinish];
  const trigger = PARTS_BY_ID.get(b.trigger);
  const shoe = TRIGGER_SHOES[b.triggerShoe];
  const optic = PARTS_BY_ID.get(b.optic);
  const barrel = PARTS_BY_ID.get(b.barrel);
  const lining = BARREL_LININGS[b.barrelLining];
  const mag = PARTS_BY_ID.get(b.magazine);

  const parts = [carrier, trigger, optic, barrel, mag];

  // 1. Weight (oz & lbs) & Balance Point x_cg (inches forward of pistol grip)
  let totalWeightOz = BASE_RIFLE.weight_oz;
  let momentInOz = BASE_RIFLE.weight_oz * BASE_RIFLE.position_in;
  for (const p of parts) {
    totalWeightOz += p.weight || 0;
    momentInOz += (p.weight || 0) * (p.position ?? 2.0);
  }
  const totalWeightLb = totalWeightOz / 16.0;
  const balanceIn = momentInOz / Math.max(1.0, totalWeightOz);

  // Handling Score (0..100): drops as rifle exceeds W_ref or balance drifts from x_ideal
  const kBal = 9.2;
  const mWt = 0.92;
  const handlingScore = clamp(
    100 - kBal * Math.abs(balanceIn - BASE_RIFLE.x_ideal_in) - mWt * Math.max(0, totalWeightOz - BASE_RIFLE.w_ref_oz),
    8,
    99
  );

  // 2. Closed-Bolt Magazine Seating Result
  const seating = evaluateMagSeatingSummary(carrier, mag);

  // 3. Reliability: P_stop = 1 - prod_i(1 - p_i), MRBS = 1 / P_stop
  const isUntunedLw = Boolean(carrier.supports_gas_tune && !b.gasTuned);
  const carrierStopPer1k = carrier.stoppage_rate * (isUntunedLw ? carrier.stoppage_untuned_mult : 1.0) * finish.stoppage_mult;
  // Unlatched closed-bolt tactical reload risk when running a 30-rd mag against a high-interference carrier
  const reloadFumblePer1k = (!seating.latched && mag.capacity >= 30 && mag.tolerance_drag < 5) ? 0.52 : 0.0;

  const pList = [
    BASE_RIFLE.stoppage_rate / 1000,
    carrierStopPer1k / 1000,
    (trigger.stoppage_rate || 0) / 1000,
    (optic.stoppage_rate || 0) / 1000,
    (barrel.stoppage_rate || 0) / 1000,
    (mag.stoppage_rate || 0) / 1000,
    reloadFumblePer1k / 1000,
  ];
  let prodSurvive = 1.0;
  for (const pi of pList) prodSurvive *= (1.0 - clamp(pi, 0, 0.5));
  const pStop = Math.max(1e-5, 1.0 - prodSurvive);
  const mrbs = Math.round(1.0 / pStop);
  // Map MRBS (200 .. 1,350+ rounds) cleanly onto 0..100 score
  const reliabilityScore = clamp(((mrbs - 180) / (1220 - 180)) * 92 + 6, 5, 99);

  // 4. Durability: L_build = min_i(L_i * f_finish,i) ("Weakest link wins")
  const lifeCandidates = [
    { part: 'Chassis', rounds: BASE_RIFLE.service_life },
    { part: carrier.shortName, rounds: Math.round(carrier.service_life * finish.life_mult) },
    { part: trigger.shortName, rounds: trigger.service_life },
    { part: optic.shortName, rounds: optic.service_life },
    { part: barrel.shortName, rounds: Math.round(barrel.service_life * lining.life_mult) },
    { part: mag.shortName, rounds: mag.service_life },
  ];
  lifeCandidates.sort((a, b2) => a.rounds - b2.rounds);
  const weakestLink = lifeCandidates[0];
  const serviceLifeRds = weakestLink.rounds;
  const cleaningIntervalRds = Math.round(600 * finish.cleaning_mult);
  const durabilityScore = clamp(((serviceLifeRds - 7000) / (21500 - 7000)) * 90 + 8, 5, 99);

  // 5. Recoil Feel: R = R_base * prod(r_i) * (W_ref / W)
  const carrierRecoilMod = isUntunedLw ? carrier.recoil_untuned_mod : carrier.recoil_mod;
  const recoilIndex = 1.0 * carrierRecoilMod * (barrel.recoil_mod || 1.0) * (BASE_RIFLE.w_ref_oz / totalWeightOz);
  // Lower recoilIndex = softer shooting = higher 0..100 Comfort/Control score
  const recoilScore = clamp(100 - (recoilIndex - 0.72) * 86, 12, 98);

  // 6. Trigger Disturbance: theta_trigger = j * (pull * travel / stages) * shoe * (1 - skill)
  const jTrig = 2.15; // MOA scale constant
  const distRel = ((trigger.pull_rel * trigger.travel_rel) / Math.max(1, trigger.stages)) * shoe.disturbance_mult;
  const triggerMoa = jTrig * distRel * (1.0 - clamp(skill, 0, 0.95));
  const triggerScore = clamp(100 - distRel * 56, 25, 98);

  // 7. Optics, Magnification, Time-to-First-Shot, Split Time & Speed Score
  const activeMag = optic.id === 'optic_lpvo' ? clamp(b.lpvoZoom, optic.min_mag, optic.max_mag) : optic.magnification;
  const activeFovDeg = optic.id === 'optic_lpvo' ? (54.0 / activeMag) : optic.fov_deg;
  const aimFinenessFactor = optic.id === 'optic_lpvo' ? (1.0 / activeMag) : optic.aim_fineness;
  const aimHoldMoa = 1.15 * aimFinenessFactor;

  // Acquisition time t_acq = t_0 + a*M + b*(offset / FOV)
  const lpvoPickupFactor = optic.id === 'optic_lpvo'
    ? (1.05 + ((activeMag - 1.0) / 7.0) * 0.62)
    : optic.pickup_close;
  const firstShotSec = Number((0.52 * lpvoPickupFactor + (balanceIn - 4.0) * 0.045).toFixed(2));
  const splitTimeSec = Number((0.235 * recoilIndex * trigger.split_mult).toFixed(2));
  // Tactical closed-bolt reload penalty factors into practical stage speed!
  const closedBoltReloadPenaltySec = seating.latched ? 0.0 : 0.35;
  const compositeTimeMetric = firstShotSec + splitTimeSec * 3.2 + closedBoltReloadPenaltySec;
  const speedScore = clamp(100 - (compositeTimeMetric - 1.08) * 58, 12, 98);

  // 8. Mechanical Precision (Cold MOA), Heat Growth & 300-yd Hit Probability (Accuracy at Distance)
  const coldMoa = Number((BASE_RIFLE.base_moa * barrel.precision_mult * lining.precision_mult).toFixed(2));
  // Combined effective dispersion at 300 yd (rifle MOA + optic fine-hold + trigger break nudge)
  const effMoa300 = Math.hypot(coldMoa * 0.62, aimHoldMoa * 0.92, triggerMoa * 0.68);
  const sigmaInches300 = 300.0 * (1.047 / 100.0) * effMoa300;
  const plateRadius300In = 6.5; // 13" steel IPSC plate at 300 yd
  const hitProb300 = 1.0 - Math.exp(-(plateRadius300In * plateRadius300In) / (2.0 * sigmaInches300 * sigmaInches300));
  // Thermal resistance bonus on sustained strings
  const heatPenalty = (barrel.heat_profile - 0.60) * 6.5;
  const accuracy300Score = clamp(hitProb300 * 100 - heatPenalty, 8, 99);

  // 9. Goal Scores (0..100) for all 4 Goal Profiles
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
    const rawScore =
      w.handling * handlingScore +
      w.reliability * reliabilityScore +
      w.speed * speedScore +
      w.accuracy300 * accuracy300Score +
      w.durability * durabilityScore;
    goalScores[gid] = Math.round(clamp(rawScore, 0, 100));
  }

  const hasVerifiedReserved = carrier.label === 'VERIFIED_RESERVED';

  return {
    build: b,
    parts: { carrier, finish, trigger, shoe, optic, barrel, lining, mag },
    weightOz: Number(totalWeightOz.toFixed(1)),
    weightLb: Number(totalWeightLb.toFixed(2)),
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
    planeScores,
    goalScores,
    activeGoalScore: goalScores[b.goal] ?? goalScores.duty,
    hasVerifiedReserved,
    isUntunedLw,
  };
}

// Computes which equipped parts help (+) or hurt (-) the active Goal vs. Mil-Spec Baseline!
export function evaluatePartGoalImpacts(rawBuild, goalId = null) {
  const b = normalizeBuild(rawBuild);
  const gid = goalId || b.goal || 'duty';
  const fullStats = evaluateBuildStats(b);
  const fullScore = fullStats.goalScores[gid];

  const slotsToCheck = [
    {
      slot: 'carrier',
      partName: `${fullStats.parts.carrier.shortName} (${fullStats.parts.finish.shortName})`,
      label: fullStats.parts.carrier.label,
      revertPatch: {
        carrier: MILSPEC_BASELINE_BUILD.carrier,
        carrierFinish: MILSPEC_BASELINE_BUILD.carrierFinish,
        gasTuned: false,
      },
    },
    {
      slot: 'trigger',
      partName: fullStats.parts.trigger.shortName,
      label: fullStats.parts.trigger.label,
      revertPatch: {
        trigger: MILSPEC_BASELINE_BUILD.trigger,
        triggerShoe: MILSPEC_BASELINE_BUILD.triggerShoe,
      },
    },
    {
      slot: 'optic',
      partName: fullStats.parts.optic.id === 'optic_lpvo'
        ? `${fullStats.parts.optic.shortName} @ ${fullStats.activeMag}x`
        : fullStats.parts.optic.shortName,
      label: fullStats.parts.optic.label,
      revertPatch: {
        optic: MILSPEC_BASELINE_BUILD.optic,
        lpvoZoom: 1.0,
      },
    },
    {
      slot: 'barrel',
      partName: `${fullStats.parts.barrel.shortName} (${fullStats.parts.lining.name})`,
      label: fullStats.parts.barrel.label,
      revertPatch: {
        barrel: MILSPEC_BASELINE_BUILD.barrel,
        barrelLining: MILSPEC_BASELINE_BUILD.barrelLining,
      },
    },
    {
      slot: 'magazine',
      partName: fullStats.parts.mag.shortName,
      label: fullStats.parts.mag.label,
      revertPatch: {
        magazine: MILSPEC_BASELINE_BUILD.magazine,
      },
    },
  ];

  return slotsToCheck.map((entry) => {
    const withoutThisUpgrade = evaluateBuildStats({ ...b, ...entry.revertPatch });
    const delta = fullScore - withoutThisUpgrade.goalScores[gid];
    return {
      slot: entry.slot,
      partName: entry.partName,
      label: entry.label,
      delta,
    };
  });
}

// =============================================================================
// LIVE RANGE SWAY, BREATH, BARREL HEAT & EXTERNAL BALLISTICS (Pages 4 & 7)
// =============================================================================
export function computeSwayAndBreathMoa(tSec, stats, breathInfo) {
  // breathInfo: { holding: bool, holdElapsed: sec, exhausted: sec, fatigueAccum: 0..1 }
  const wRatio = (stats.weightOz - BASE_RIFLE.w_ref_oz) / BASE_RIFLE.w_ref_oz;
  // Heavier builds have slightly calmer instant sway (-0.18 * wRatio) BEFORE fatigue,
  // BUT tire faster so fatigueMultiplier climbs faster on heavy front-heavy rifles!
  const cgNoseFactor = Math.max(0, stats.balanceIn - BASE_RIFLE.x_ideal_in) * 0.12;
  const fatigueMult = 1.0 + (breathInfo.fatigueAccum || 0) * (1.15 + Math.max(0, wRatio) * 1.8 + cgNoseFactor);
  const weightInstantScale = clamp(1.0 - 0.16 * wRatio, 0.78, 1.18);

  // Breath factor k_breath(t) & oxygen-debt shake
  let kBreath = 1.0;
  let breathVerticalMoa = 0.0;
  let shakeMoa = 0.0;

  if (breathInfo.holding && breathInfo.exhausted <= 0.01) {
    // Hold Shift: sway drops ~62% for ~3.0 seconds, then tremor builds!
    if (breathInfo.holdElapsed <= 3.0) {
      const rampIn = smoothstep(0.0, 0.25, breathInfo.holdElapsed);
      kBreath = 1.0 - 0.62 * rampIn;
    } else {
      const over = breathInfo.holdElapsed - 3.0;
      kBreath = 0.38 + over * 0.85;
      shakeMoa = Math.min(4.8, over * 1.65);
    }
  } else {
    // Natural 4.6-second respiratory cycle with ~1.6s bottom-of-exhale shot window!
    const cyc = (tSec % 4.6) / 4.6; // 0..1
    let respWave = 0.0;
    if (cyc < 0.64) {
      // Smooth inhale + exhale arc
      respWave = Math.sin((cyc / 0.64) * Math.PI);
    } else {
      // Natural respiratory pause at bottom of exhale (~1.65s window!)
      respWave = 0.04 * Math.sin(((cyc - 0.64) / 0.36) * Math.PI);
    }
    breathVerticalMoa = respWave * 2.35;
    if (breathInfo.exhausted > 0.01) {
      // Gasping recovery after holding breath too long
      kBreath = 1.35 + breathInfo.exhausted * 0.45;
      shakeMoa = breathInfo.exhausted * 1.15;
    }
  }

  const baseAmpMoa = 1.55 * weightInstantScale * fatigueMult * kBreath;

  // Smooth multi-sine figure-8 wander
  const swayX =
    baseAmpMoa * (0.58 * Math.sin(tSec * 1.17 + 0.4) + 0.31 * Math.sin(tSec * 2.43 + 1.7) + 0.14 * Math.cos(tSec * 4.11)) +
    shakeMoa * Math.sin(tSec * 23.0 + 0.8);

  const swayY =
    breathVerticalMoa * fatigueMult +
    baseAmpMoa * (0.52 * Math.cos(tSec * 0.93 + 1.1) + 0.28 * Math.sin(tSec * 2.09 + 2.6)) +
    shakeMoa * Math.cos(tSec * 27.5);

  return { swayXMoa: swayX, swayYMoa: swayY, kBreath, shakeMoa };
}

// H_{n+1} = H_n * exp(-dt / tau) + h_shot;  sigma(H) = sigma_0 * (1 + h_profile * H)
export function decayBarrelHeat(heatVal, dtSec, tauSec = 14.0) {
  return Math.max(0, heatVal * Math.exp(-Math.max(0, dtSec) / tauSec));
}

export function currentBarrelSpreadMoa(stats, heatVal) {
  return stats.coldMoa * (1.0 + stats.heatProfile * heatVal);
}

// 5.56 NATO 50/200-yd Zero External Ballistics Drop & Time-of-Flight Lookup
export function evaluateExternalBallistics(distanceYd, muzzleVelFps = 2970) {
  const velScale = Math.pow(2970 / Math.max(2200, muzzleVelFps), 2);
  if (distanceYd <= 35) {
    // 25 yd: ~1.2" low due to 2.6" optic height-over-bore (-4.6 MOA mechanical offset)
    return { dropInches: -1.15, dropMoa: -4.4, tofSec: 0.026 };
  }
  if (distanceYd <= 150) {
    // 100 yd: +1.4" high on a 50/200 yd combat zero (+1.34 MOA)
    return { dropInches: +1.35 * (1 / velScale), dropMoa: +1.29, tofSec: 0.108 };
  }
  // 300 yd: -7.8" drop (-2.48 MOA) at 2970 fps
  const dropIn300 = -7.85 * velScale;
  const dropMoa300 = dropIn300 / (300 * 0.01047);
  return { dropInches: dropIn300, dropMoa: dropMoa300, tofSec: 0.345 * Math.sqrt(velScale) };
}
